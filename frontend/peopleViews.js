import { label as formatMonthLabel } from "./finance.js";

const DAY_MS = 86400000;
const STATUS_RANK = { Active: 0, Upcoming: 1, Expired: 2 };
const APP_RANK = { PENDING: 0, APPROVED: 1, REJECTED: 2, WITHDRAWN: 3 };
const AVATAR_TONES = ["clay", "sage", "ochre", "stone"];

export function naturalCompare(a, b) {
  return String(a || "").localeCompare(String(b || ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function avatarTone(name) {
  const s = String(name || "");
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function leaseState(lease, businessToday) {
  if (lease.start_date > businessToday) return "Upcoming";
  if (lease.end_date < businessToday) return "Expired";
  return "Active";
}

export function isExpiringSoon(lease, businessToday, windowDays = 30) {
  if (!lease?.end_date || lease.end_date === "9999-12-31") return false;
  if (lease.end_date < businessToday) return false;
  return Date.parse(lease.end_date) - Date.parse(businessToday) <= windowDays * DAY_MS;
}

export function daysUntil(dateStr, businessToday) {
  if (!dateStr || dateStr === "9999-12-31" || !businessToday) return null;
  const end = Date.parse(dateStr.slice(0, 10) + "T12:00:00Z");
  const start = Date.parse(businessToday.slice(0, 10) + "T12:00:00Z");
  if (Number.isNaN(end) || Number.isNaN(start)) return null;
  return Math.round((end - start) / DAY_MS);
}

export function makeLookupMaps(groups = [], complexes = []) {
  const groupsMap = new Map(groups.map((g) => [g.property_id, g]));
  const complexesMap = new Map(complexes.map((c) => [c.id, c]));
  return { groupsMap, complexesMap };
}

export function resolvePropertyContext(property, groupsMap, complexesMap) {
  const p = property || {};
  const g = groupsMap.get(p.property_id);
  const c = g ? complexesMap.get(g.complex_id) : null;
  if (g && (c?.building || g.building)) {
    const buildingName = c?.building || g.building;
    return {
      groupKey: g.complex_id || `building:${buildingName}`,
      buildingName,
      unitLabel: g.unit || "",
      address: c?.address || p.address_line1 || "",
      city: c?.city || p.city || "",
    };
  }
  return {
    groupKey: `property:${p.property_id || p.name || "unknown"}`,
    buildingName: p.name || "Unassigned property",
    unitLabel: "",
    address: p.address_line1 || "",
    city: p.city || "",
  };
}

function matchesSearch(query, values) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  return values.filter(Boolean).join(" ").toLowerCase().includes(q);
}
export function shouldShowLeaseTag(state) {
  return String(state || "").toLowerCase() !== "active";
}

export function matchedContactDetail({ lease, phone, ctx, p }, search) {
  const q = String(search || "").trim().toLowerCase();
  if (!q) return "";
  const primaryMatch = matchesSearch(q, [
    lease.tenant,
    ctx.buildingName,
    ctx.unitLabel,
    p.name,
    p.address_line1,
    p.city,
  ]);
  if (primaryMatch) return "";
  if (lease.email && String(lease.email).toLowerCase().includes(q)) {
    return lease.email;
  }
  if (phone && String(phone).toLowerCase().includes(q)) {
    return phone;
  }
  return "";
}

export function buildTenantGroups({
  leases = [],
  props = [],
  groups = [],
  complexes = [],
  applications = [],
  businessToday,
  search = "",
  filter = "All",
  propertyKey = "",
}) {
  const propMap = new Map(props.map((p) => [p.property_id, p]));
  const { groupsMap, complexesMap } = makeLookupMaps(groups, complexes);

  const phoneLookup = new Map();
  for (const a of applications) {
    if (a.guest_id && a.personal_info?.phone) {
      phoneLookup.set(`${a.guest_id}::${a.property_id}`, a.personal_info.phone);
    }
  }

  let items = leases.map((lease) => {
    const p = propMap.get(lease.property_id) || {};
    const state = leaseState(lease, businessToday);
    const ctx = resolvePropertyContext(p, groupsMap, complexesMap);
    const phone =
      lease.phone_number ||
      phoneLookup.get(`${lease.guest_id}::${lease.property_id}`) ||
      "";
    const expiringSoon = isExpiringSoon(lease, businessToday);
    const daysLeft = daysUntil(lease.end_date, businessToday);
    return { lease, p, state, ctx, phone, expiringSoon, daysLeft };
  });

  // Prevent double-counting the same resident in the same unit across renewals under "All".
  if (filter === "All") {
    const best = new Map();
    for (const item of items) {
      const personId =
        item.lease.guest_id ||
        item.lease.email ||
        item.lease.tenant ||
        item.lease.lease_id;
      const key = `${personId}::${item.lease.property_id}`;
      const existing = best.get(key);
      if (!existing) {
        best.set(key, item);
        continue;
      }
      const rankDiff = STATUS_RANK[item.state] - STATUS_RANK[existing.state];
      if (
        rankDiff < 0 ||
        (rankDiff === 0 && item.lease.end_date > existing.lease.end_date)
      ) {
        best.set(key, item);
      }
    }
    items = [...best.values()];
  } else {
    items = items.filter(
      (item) => item.state.toUpperCase() === filter.toUpperCase(),
    );
  }

  const searched = items.filter(({ lease, p, ctx, phone }) =>
    matchesSearch(search, [
      lease.tenant,
      lease.email,
      phone,
      ctx.buildingName,
      ctx.unitLabel,
      p.name,
      p.address_line1,
      p.city,
    ]),
  );

  const byBuilding = new Map();
  for (const item of searched) {
    const key = item.ctx.groupKey;
    if (!byBuilding.has(key)) {
      byBuilding.set(key, {
        key,
        buildingName: item.ctx.buildingName,
        address: item.ctx.address,
        city: item.ctx.city,
        items: [],
      });
    }
    byBuilding.get(key).items.push(item);
  }

  const allGroups = [...byBuilding.values()]
    .map((group) => ({
      ...group,
      items: group.items.sort(
        (a, b) =>
          naturalCompare(a.ctx.unitLabel, b.ctx.unitLabel) ||
          naturalCompare(a.lease.tenant, b.lease.tenant),
      ),
    }))
    .sort((a, b) => naturalCompare(a.buildingName, b.buildingName));

  const allPropertyOptions = allGroups.map((g) => ({
    key: g.key,
    name: g.buildingName,
    count: g.items.length,
  }));

  const visibleGroups = propertyKey
    ? allGroups.filter((g) => g.key === propertyKey)
    : allGroups;

  const totalCount = visibleGroups.reduce((acc, g) => acc + g.items.length, 0);
  const shouldCollapseByDefault =
    !search.trim() && !propertyKey && totalCount > 12 && visibleGroups.length > 2;

  return {
    allPropertyOptions,
    groups: visibleGroups,
    totalCount,
    shouldCollapseByDefault,
  };
}

export function buildRenewalCalendar({
  leases = [],
  businessToday,
  monthsCount = 12,
}) {
  const startMonth = String(businessToday || "2026-01-01").slice(0, 7);
  const baseDate = new Date(startMonth + "-01T12:00:00Z");
  const buckets = [];
  const bucketMap = new Map();

  for (let i = 0; i < monthsCount; i++) {
    const d = new Date(baseDate.getTime());
    d.setUTCMonth(d.getUTCMonth() + i);
    const key = d.toISOString().slice(0, 7);
    const row = {
      key,
      label: formatMonthLabel(key),
      fullLabel: formatMonthLabel(key, true),
      count: 0,
      urgent: false,
      leases: [],
    };
    buckets.push(row);
    bucketMap.set(key, row);
  }

  let expiringSoonCount = 0;
  let inWindowCount = 0;
  let monthToMonthCount = 0;
  let beyondWindowCount = 0;
  let currentCount = 0;
  let expiredCount = 0;

  for (const lease of leases) {
    const state = leaseState(lease, businessToday);
    if (state === "Expired") {
      expiredCount++;
      continue;
    }
    currentCount++;
    if (lease.end_date === "9999-12-31") {
      monthToMonthCount++;
      continue;
    }
    const urgent = isExpiringSoon(lease, businessToday);
    if (urgent) expiringSoonCount++;

    const endMonth = String(lease.end_date || "").slice(0, 7);
    const bucket = bucketMap.get(endMonth);
    if (bucket) {
      bucket.count++;
      if (urgent) bucket.urgent = true;
      bucket.leases.push(lease);
      inWindowCount++;
    } else if (endMonth > buckets[buckets.length - 1].key) {
      beyondWindowCount++;
    }
  }

  return {
    series: buckets,
    expiringSoonCount,
    inWindowCount,
    monthToMonthCount,
    beyondWindowCount,
    currentCount,
    expiredCount,
  };
}

export function filterLeasesForView({
  leases = [],
  props = [],
  groups = [],
  complexes = [],
  businessToday,
  search = "",
  filter = "All",
  selectedMonth = "",
}) {
  const propMap = new Map(props.map((p) => [p.property_id, p]));
  const { groupsMap, complexesMap } = makeLookupMaps(groups, complexes);

  const enriched = leases.map((lease) => {
    const p = propMap.get(lease.property_id) || {};
    const state = leaseState(lease, businessToday);
    const ctx = resolvePropertyContext(p, groupsMap, complexesMap);
    const expiringSoon = isExpiringSoon(lease, businessToday);
    const daysLeft = daysUntil(lease.end_date, businessToday);
    return { lease, p, state, ctx, expiringSoon, daysLeft };
  });

  const filtered = enriched.filter(
    ({ lease, p, state, ctx, expiringSoon }) => {
      if (
        !matchesSearch(search, [
          lease.tenant,
          lease.email,
          ctx.buildingName,
          ctx.unitLabel,
          p.name,
          p.address_line1,
          p.city,
        ])
      ) {
        return false;
      }

      if (selectedMonth) {
        if (
          state === "Expired" ||
          lease.end_date === "9999-12-31" ||
          !String(lease.end_date || "").startsWith(selectedMonth)
        ) {
          return false;
        }
      }

      if (filter === "Expiring") return expiringSoon;
      if (filter !== "All") {
        return state.toUpperCase() === filter.toUpperCase();
      }
      // Under "All", keep default view focused on current/upcoming leases unless searching.
      if (!search.trim() && !selectedMonth) {
        return state !== "Expired";
      }
      return true;
    },
  );

  return filtered.sort((a, b) => {
    if (filter === "Expired") {
      return (
        String(b.lease.end_date || "").localeCompare(
          String(a.lease.end_date || ""),
        ) || naturalCompare(a.lease.tenant, b.lease.tenant)
      );
    }
    return (
      String(a.lease.end_date || "").localeCompare(
        String(b.lease.end_date || ""),
      ) || naturalCompare(a.lease.tenant, b.lease.tenant)
    );
  });
}

export function buildApplicationGroups({
  applications = [],
  props = [],
  groups = [],
  complexes = [],
  search = "",
  filter = "All",
}) {
  const propMap = new Map(props.map((p) => [p.property_id, p]));
  const { groupsMap, complexesMap } = makeLookupMaps(groups, complexes);

  const filtered = applications
    .map((app) => {
      const p = propMap.get(app.property_id) || {};
      const ctx = resolvePropertyContext(p, groupsMap, complexesMap);
      return { app, p, ctx };
    })
    .filter(({ app, p, ctx }) => {
      if (
        filter !== "All" &&
        String(app.status || "").toUpperCase() !== filter.toUpperCase()
      ) {
        return false;
      }
      return matchesSearch(search, [
        app.name,
        app.email,
        app.personal_info?.phone,
        app.employment_details,
        ctx.buildingName,
        ctx.unitLabel,
        p.name,
        p.address_line1,
        p.city,
      ]);
    });

  const byUnit = new Map();
  for (const item of filtered) {
    const key = item.app.property_id;
    if (!byUnit.has(key)) {
      const title = item.ctx.unitLabel
        ? `${item.ctx.buildingName} · Unit ${item.ctx.unitLabel}`
        : item.p.name || item.ctx.buildingName;
      byUnit.set(key, {
        propertyId: key,
        p: item.p,
        buildingName: item.ctx.buildingName,
        unitLabel: item.ctx.unitLabel,
        title,
        pendingCount: 0,
        items: [],
      });
    }
    const group = byUnit.get(key);
    if (item.app.status === "PENDING") group.pendingCount++;
    group.items.push(item);
  }

  const unitGroups = [...byUnit.values()]
    .map((group) => ({
      ...group,
      items: group.items.sort((a, b) => {
        const rankDiff =
          (APP_RANK[a.app.status] ?? 9) - (APP_RANK[b.app.status] ?? 9);
        if (rankDiff !== 0) return rankDiff;
        return String(b.app.submitted_at || "").localeCompare(
          String(a.app.submitted_at || ""),
        );
      }),
    }))
    .sort((a, b) => {
      const pendingDiff = (b.pendingCount > 0 ? 1 : 0) - (a.pendingCount > 0 ? 1 : 0);
      if (pendingDiff !== 0) return pendingDiff;
      return (
        naturalCompare(a.buildingName, b.buildingName) ||
        naturalCompare(a.unitLabel, b.unitLabel)
      );
    });

  return {
    groups: unitGroups,
    totalCount: filtered.length,
  };
}
