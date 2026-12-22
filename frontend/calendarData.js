import { formatUnitName } from "./displayUnitName.js";

const DAY_MS = 86400000;
const MONTH_TO_MONTH_SENTINEL = "9999-12-31";

const HOST_PORTFOLIO_SECTIONS = new Set(["Leases", "Payments"]);

const HOST_COMPLEX_SECTIONS = new Set(["Rent roll", "Leasing"]);

const RENTER_SECTIONS = new Set(["Leases", "Payments"]);

const TONE_RANK = { urgent: 0, normal: 1, positive: 2, muted: 3 };

const APP_STATUS_LABELS = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

function toCents(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

function parseIsoDate(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year >= 9999) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  if (iso === MONTH_TO_MONTH_SENTINEL) return null;
  return iso;
}

function toUtcMs(isoDate) {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  return Date.UTC(year, month - 1, day);
}

function daysBetween(fromIso, toIso) {
  if (!fromIso || !toIso) return null;
  return Math.round((toUtcMs(toIso) - toUtcMs(fromIso)) / DAY_MS);
}

function joinParts(...parts) {
  return parts
    .map((p) => (p == null ? "" : String(p).trim()))
    .filter(Boolean)
    .join(", ");
}

function makeEvent({
  id,
  date,
  kind,
  title,
  subtitle,
  amount,
  status,
  tone,
  action,
}) {
  const event = {
    id,
    date,
    kind,
    title,
    subtitle: subtitle || "",
  };
  if (typeof amount === "number" && Number.isFinite(amount)) {
    event.amount = amount;
  }
  if (status) {
    event.status = status;
  }
  if (tone === "urgent" || tone === "muted" || tone === "positive") {
    event.tone = tone;
  }
  if (action && action.title && action.item && typeof action.item === "object") {
    event.action = { title: action.title, item: action.item };
  }
  return event;
}

function formatAppStatus(status) {
  if (!status) return "";
  return APP_STATUS_LABELS[String(status).toUpperCase()] || String(status);
}

function isRentCharge(c) {
  return String(c?.payment_type || "").toLowerCase() === "rent";
}

function residentDueCentsOf(c) {
  if (!c) return 0;
  if (c.resident_due != null && Number.isFinite(Number(c.resident_due))) {
    return Math.max(0, toCents(c.resident_due));
  }
  return Math.max(
    0,
    toCents(c.amount) -
      toCents(c.assistance) -
      toCents(c.resident_paid) -
      toCents(c.prepaid),
  );
}

function agencyDueCentsOf(c) {
  if (!c) return 0;
  return Math.max(0, toCents(c.assistance) - toCents(c.agency_paid));
}

function leaseState(lease, businessToday) {
  const start = parseIsoDate(lease?.start_date);
  const end = parseIsoDate(lease?.final_day || lease?.end_date);
  if (businessToday && start && start > businessToday) return "Upcoming";
  if (businessToday && end && end < businessToday) return "Expired";
  return "Active";
}

function buildScope(ctx) {
  const isHost = Boolean(ctx?.host);
  const complex = isHost && ctx?.complex ? ctx.complex : null;
  const userId =
    ctx?.user ?? ctx?.me?.user_id ?? ctx?.data?.me?.[0]?.user_id ?? null;
  if (!userId) return null;
  const data = ctx?.data && typeof ctx.data === "object" ? ctx.data : {};

  const rawGroups = Array.isArray(data.groups) ? data.groups : [];
  const rawProps = Array.isArray(ctx?.props)
    ? ctx.props
    : isHost && Array.isArray(data.properties)
      ? data.properties
      : [];

  let scopedProps = [];
  if (isHost) {
    scopedProps = rawProps.filter(
      (p) => p && p.property_id && p.host_id === userId,
    );
    if (complex) {
      const hasComplexId = complex.id != null && complex.id !== "";
      const matchingGroups = hasComplexId
        ? rawGroups.filter(
            (g) => g && g.property_id && g.complex_id === complex.id,
          )
        : complex.building
          ? rawGroups.filter(
              (g) => g && g.property_id && g.building === complex.building,
            )
          : [];
      // Fail closed: if no groups match the requested complex, allow zero properties.
      const complexIds = new Set(matchingGroups.map((g) => g.property_id));
      scopedProps = scopedProps.filter((p) => complexIds.has(p.property_id));
    }
  }

  const allowedPropIds = new Set(scopedProps.map((p) => p.property_id));

  const propById = new Map();
  if (isHost) {
    for (const p of scopedProps) {
      propById.set(p.property_id, p);
    }
  } else {
    const allKnownProps = [
      ...(Array.isArray(data.properties) ? data.properties : []),
      ...(Array.isArray(ctx?.props) ? ctx.props : []),
    ];
    for (const p of allKnownProps) {
      if (p && p.property_id && !propById.has(p.property_id)) {
        propById.set(p.property_id, p);
      }
    }
  }

  const groupByProp = new Map();
  for (const g of rawGroups) {
    if (g && g.property_id) groupByProp.set(g.property_id, g);
  }

  const matchesHostOwner = (record) =>
    record?.host_id == null || record.host_id === userId;

  const matchesRenterOwner = (record) => record?.guest_id === userId;

  const inHostScope = (record, propIdOverride) => {
    if (!record || !matchesHostOwner(record)) return false;
    const pid = propIdOverride ?? record.property_id;
    return Boolean(pid && allowedPropIds.has(pid));
  };

  const rawLeases = Array.isArray(ctx?.leases)
    ? ctx.leases
    : Array.isArray(data.leases)
      ? data.leases
      : [];
  const leases = rawLeases.filter((l) =>
    isHost ? inHostScope(l) : Boolean(l && matchesRenterOwner(l)),
  );
  const leaseById = new Map();
  for (const l of leases) {
    if (l.lease_id) leaseById.set(l.lease_id, l);
  }

  const rawApplications = Array.isArray(ctx?.applications)
    ? ctx.applications
    : Array.isArray(data.applications)
      ? data.applications
      : [];
  const applications = isHost
    ? rawApplications.filter((a) => inHostScope(a))
    : [];

  const rawCharges = Array.isArray(ctx?.charges)
    ? ctx.charges
    : Array.isArray(data.payments)
      ? data.payments
      : [];
  const charges = rawCharges.filter((c) => {
    if (!c || String(c.payment_status || "").toUpperCase() === "CANCELLED") {
      return false;
    }
    if (isHost) {
      const pid = c.property_id || leaseById.get(c.lease_id)?.property_id;
      return inHostScope(c, pid);
    }
    return matchesRenterOwner(c);
  });
  function propertyName(record) {
    const pid =
      record?.property_id ||
      (record?.lease_id ? leaseById.get(record.lease_id)?.property_id : null);
    if (!pid) return "";
    const group = groupByProp.get(pid);
    const prop =
      propById.get(pid) || (typeof ctx?.prop === "function" ? ctx.prop(record) : null);
    if (complex && group?.unit) {
      return `Unit ${group.unit}`;
    }
    if (prop?.name) return formatUnitName(prop.name);
    if (group?.building && group?.unit) {
      return `${group.building}, Unit ${group.unit}`;
    }
    return group?.unit ? `Unit ${group.unit}` : "";
  }

  function tenantName(charge) {
    return leaseById.get(charge?.lease_id)?.tenant || "";
  }

  return {
    isHost,
    complex,
    userId,
    props: scopedProps,
    propById,
    leases,
    leaseById,
    applications,
    charges,
    propertyName,
    tenantName,
  };
}

function buildChargeDueEvents(scope, businessToday, { rentOnly = false } = {}) {
  const out = [];
  for (const c of scope.charges) {
    const isRent = isRentCharge(c);
    if (rentOnly && !isRent) continue;
    const dueDate = parseIsoDate(c.payment_date);
    if (!dueDate) continue;

    const place = scope.propertyName(c);
    const tenant = scope.isHost ? scope.tenantName(c) : "";
    const resCents = residentDueCentsOf(c);
    const agCents = scope.isHost ? agencyDueCentsOf(c) : 0;
    const chargeKey = c.payment_id || `${c.lease_id || place}:${dueDate}`;
    const isOverdue = Boolean(businessToday && dueDate < businessToday);
    const isDueToday = Boolean(businessToday && dueDate === businessToday);
    const kind = isRent ? "rent" : "payment";

    if (resCents > 0) {
      const hasPartialPaid = toCents(c.resident_paid) > 0 || toCents(c.prepaid) > 0;
      const hasAgencySplit = scope.isHost && toCents(c.assistance) > 0;
      const baseTitle = isRent
        ? c.carried
          ? hasAgencySplit
            ? "Prior resident rent due"
            : "Prior rent due"
          : hasAgencySplit
            ? "Resident rent due"
            : "Rent due"
        : `${c.payment_type || "Payment"} due`;
      const title = hasPartialPaid ? `${baseTitle} (balance)` : baseTitle;
      const status = isOverdue
        ? "Overdue"
        : hasPartialPaid
          ? "Partial"
          : isDueToday
            ? undefined
            : "Scheduled";

      out.push(
        makeEvent({
          id: `due-resident:${chargeKey}`,
          date: dueDate,
          kind,
          title,
          subtitle: joinParts(place, tenant),
          amount: fromCents(resCents),
          status,
          tone: isOverdue ? "urgent" : undefined,
          action: { title: "Payment details", item: c },
        }),
      );
    }

    if (scope.isHost && agCents > 0) {
      const pendingCheckCents = Math.min(agCents, Math.max(0, toCents(c.pending_check)));
      const uncoveredAgCents = Math.max(0, agCents - pendingCheckCents);
      const hasAgencyPaid = toCents(c.agency_paid) > 0;
      const agencySubtitle = joinParts(place, c.authority || "Housing agency");
      const agencyBaseTitle = isRent
        ? c.carried
          ? "Prior agency rent due"
          : "Agency rent due"
        : "Agency payment due";

      if (uncoveredAgCents > 0) {
        const isBalance = hasAgencyPaid || pendingCheckCents > 0;
        const status = isOverdue
          ? "Overdue"
          : hasAgencyPaid
            ? "Partial"
            : isDueToday
              ? undefined
              : "Scheduled";
        out.push(
          makeEvent({
            id: `due-agency:${chargeKey}`,
            date: dueDate,
            kind,
            title: isBalance ? `${agencyBaseTitle} (balance)` : agencyBaseTitle,
            subtitle: agencySubtitle,
            amount: fromCents(uncoveredAgCents),
            status,
            tone: isOverdue ? "urgent" : undefined,
            action: { title: "Payment details", item: c },
          }),
        );
      }

      if (pendingCheckCents > 0) {
        out.push(
          makeEvent({
            id: uncoveredAgCents > 0 ? `due-agency-check:${chargeKey}` : `due-agency:${chargeKey}`,
            date: dueDate,
            kind,
            title: hasAgencyPaid ? `${agencyBaseTitle} (balance)` : agencyBaseTitle,
            subtitle: agencySubtitle,
            amount: fromCents(pendingCheckCents),
            status: "Check pending",
            action: { title: "Payment details", item: c },
          }),
        );
      }
    }
  }
  return out;
}

function buildPaymentEvents(scope, businessToday, { rentOnly = false } = {}) {
  const out = [];
  for (const c of scope.charges) {
    const isRent = isRentCharge(c);
    if (rentOnly && !isRent) continue;

    const dueDate = parseIsoDate(c.payment_date);
    const place = scope.propertyName(c);
    const tenant = scope.isHost ? scope.tenantName(c) : "";
    const resCents = residentDueCentsOf(c);
    const agCents = scope.isHost ? agencyDueCentsOf(c) : 0;
    const chargeKey = c.payment_id || `${c.lease_id || place}:${dueDate || "nodate"}`;

    // 1. Dated actual receipts
    const rawReceipts = Array.isArray(c.receipts) ? c.receipts : [];
    const visibleReceipts = rawReceipts.filter(
      (r) => r && (scope.isHost || r.kind !== "Assistance"),
    );

    let emittedReceipt = false;
    for (let i = 0; i < visibleReceipts.length; i++) {
      const r = visibleReceipts[i];
      const postedDate = parseIsoDate(r.posted);
      if (!postedDate) continue;
      const amtCents = toCents(r.amount);
      if (amtCents === 0) continue;

      emittedReceipt = true;
      const isAssist = r.kind === "Assistance";
      const isReversal = amtCents < 0;
      const remainingCents = isAssist ? agCents : resCents;
      const isPartial = !isReversal && remainingCents > 0;

      let title;
      if (isReversal) {
        title = isAssist ? "Agency payment reversal" : "Payment reversal";
      } else if (isAssist) {
        title = "Agency payment received";
      } else {
        title = "Payment received";
      }

      const subtitle = isAssist
        ? joinParts(place, c.authority || "Housing agency")
        : joinParts(place, tenant);

      out.push(
        makeEvent({
          id: `payment-receipt:${chargeKey}:${r.id || `${postedDate}:${i}`}`,
          date: postedDate,
          kind: "payment",
          title,
          subtitle,
          amount: fromCents(amtCents),
          status: isReversal ? undefined : isPartial ? "Partial" : "Paid",
          tone: isReversal || r.reversed ? "muted" : "positive",
          action: { title: "Payment details", item: c },
        }),
      );
    }

    // Legacy fallback when no receipts array rows exist but paid_on is recorded
    if (!emittedReceipt) {
      const paidOn = parseIsoDate(c.paid_on);
      const paidCents = toCents(c.resident_paid);
      if (paidOn && paidCents > 0) {
        const isPartial = resCents > 0;
        out.push(
          makeEvent({
            id: `payment-receipt:${chargeKey}:paid-on`,
            date: paidOn,
            kind: "payment",
            title: "Payment received",
            subtitle: joinParts(place, tenant),
            amount: fromCents(paidCents),
            status: isPartial ? "Partial" : "Paid",
            tone: "positive",
            action: { title: "Payment details", item: c },
          }),
        );
      }
    }
  }

  // 2. Unpaid dues on payment_date (never double-counted with receipts)
  out.push(...buildChargeDueEvents(scope, businessToday, { rentOnly }));
  return out;
}

function buildLeaseEvents(scope, businessToday) {
  const out = [];
  for (const l of scope.leases) {
    const place = scope.propertyName(l);
    const subtitle = scope.isHost ? joinParts(place, l.tenant) : place;
    const state = leaseState(l, businessToday);
    const leaseKey = l.lease_id || `${l.property_id}:${l.start_date || ""}`;

    const startDate = parseIsoDate(l.start_date);
    if (startDate) {
      out.push(
        makeEvent({
          id: `lease-start:${leaseKey}`,
          date: startDate,
          kind: "lease",
          title: "Lease starts",
          subtitle,
          status: state,
          tone:
            state === "Expired"
              ? "muted"
              : state === "Active"
                ? "positive"
                : undefined,
          action: { title: "Lease details", item: l },
        }),
      );
    }

    const monthlyFrom = parseIsoDate(l.monthly_from);
    if (monthlyFrom && monthlyFrom !== startDate) {
      out.push(
        makeEvent({
          id: `lease-monthly:${leaseKey}`,
          date: monthlyFrom,
          kind: "lease",
          title: "Month-to-month begins",
          subtitle,
          status: state === "Expired" ? "Expired" : undefined,
          tone: state === "Expired" ? "muted" : undefined,
          action: { title: "Lease details", item: l },
        }),
      );
    }

    const endRaw = l.final_day || l.end_date;
    const endDate = parseIsoDate(endRaw);
    if (endDate) {
      const daysLeft = businessToday ? daysBetween(businessToday, endDate) : null;
      const isExpired = Boolean(businessToday && endDate < businessToday);
      const isExpiring = Boolean(!isExpired && daysLeft != null && daysLeft <= 30);
      const isMoveOut = Boolean(l.final_day);

      out.push(
        makeEvent({
          id: `lease-end:${leaseKey}`,
          date: endDate,
          kind: "lease",
          title: isMoveOut ? "Scheduled move-out" : "Lease ends",
          subtitle,
          status: isMoveOut
            ? isExpired
              ? "Ended"
              : isExpiring
                ? "Soon"
                : undefined
            : isExpired
              ? "Expired"
              : isExpiring
                ? "Expiring"
                : "Active",
          tone: isExpired ? "muted" : isExpiring ? "urgent" : undefined,
          action: { title: "Lease details", item: l },
        }),
      );
    }
  }
  return out;
}

function buildApplicationEvents(scope) {
  const out = [];
  for (const a of scope.applications) {
    const rawStatus = String(a.status || "").toUpperCase();
    const isInactive = rawStatus === "REJECTED" || rawStatus === "WITHDRAWN";

    const statusLabel = formatAppStatus(a.status);
    const place = scope.propertyName(a);
    const subtitle = scope.isHost ? joinParts(place, a.name) : place;
    const appKey = a.application_id || `${a.property_id}:${a.guest_id || ""}`;

    const submittedDate = parseIsoDate(a.submitted_at);
    if (submittedDate) {
      out.push(
        makeEvent({
          id: `app-submitted:${appKey}`,
          date: submittedDate,
          kind: "application",
          title: "Application submitted",
          subtitle,
          status: statusLabel,
          tone: isInactive
            ? "muted"
            : rawStatus === "APPROVED"
              ? "positive"
              : undefined,
          action: { title: "Application", item: a },
        }),
      );
    }

    if (!isInactive) {
      const moveDate = parseIsoDate(a.personal_info?.move);
      if (moveDate) {
        out.push(
          makeEvent({
            id: `app-move:${appKey}`,
            date: moveDate,
            kind: "application",
            title: "Requested move-in",
            subtitle,
            status: statusLabel,
            tone: rawStatus === "APPROVED" ? "positive" : undefined,
            action: { title: "Application", item: a },
          }),
        );
      }
    }
  }
  return out;
}

function eventRoleRank(e) {
  if (e.id.startsWith("due-resident:")) return 0;
  if (e.status === "Check pending" || e.id.startsWith("due-agency-check:")) return 2;
  if (e.id.startsWith("due-agency:")) return 1;
  return 3;
}

function sortEvents(events, scope) {
  const placeKey = (e) =>
    (scope && e.action?.item ? scope.propertyName(e.action.item) : "") || e.subtitle || "";
  return [...events].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    const toneA = TONE_RANK[a.tone || "normal"] ?? 1;
    const toneB = TONE_RANK[b.tone || "normal"] ?? 1;
    if (toneA !== toneB) return toneA - toneB;
    const byKind = a.kind.localeCompare(b.kind);
    if (byKind !== 0) return byKind;
    const byPlace = placeKey(a).localeCompare(placeKey(b), undefined, {
      numeric: true,
      sensitivity: "base",
    });
    if (byPlace !== 0) return byPlace;
    const byRole = eventRoleRank(a) - eventRoleRank(b);
    if (byRole !== 0) return byRole;
    const byTitle = a.title.localeCompare(b.title);
    if (byTitle !== 0) return byTitle;
    const bySubtitle = a.subtitle.localeCompare(b.subtitle, undefined, {
      numeric: true,
      sensitivity: "base",
    });
    if (bySubtitle !== 0) return bySubtitle;
    return a.id.localeCompare(b.id);
  });
}

export function buildCalendarEvents(ctx, section, today) {
  if (!ctx || typeof ctx !== "object" || typeof section !== "string") {
    return [];
  }

  const isHost = Boolean(ctx.host);
  const isComplex = isHost && Boolean(ctx.complex);

  if (!isHost) {
    if (ctx.complex || !RENTER_SECTIONS.has(section)) return [];
  } else if (isComplex) {
    if (!HOST_COMPLEX_SECTIONS.has(section)) return [];
  } else {
    if (!HOST_PORTFOLIO_SECTIONS.has(section)) return [];
  }

  const businessToday =
    parseIsoDate(today) || parseIsoDate(ctx.data?.me?.[0]?.today) || null;
  const scope = buildScope(ctx);
  if (!scope) return [];

  let events = [];
  if (isComplex) {
    switch (section) {
      case "Rent roll":
        events = buildPaymentEvents(scope, businessToday, { rentOnly: true });
        break;
      case "Leasing":
        events = [
          ...buildLeaseEvents(scope, businessToday),
          ...buildApplicationEvents(scope),
        ];
        break;
    }
  } else if (isHost) {
    switch (section) {
      case "Leases":
        events = buildLeaseEvents(scope, businessToday);
        break;
      case "Payments":
        events = buildPaymentEvents(scope, businessToday);
        break;
    }
  } else {
    switch (section) {
      case "Leases":
        events = buildLeaseEvents(scope, businessToday);
        break;
      case "Payments":
        events = buildPaymentEvents(scope, businessToday);
        break;
    }
  }

  return sortEvents(events, scope);
}
