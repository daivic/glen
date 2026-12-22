import { label } from "./finance.js";

export const roundCents = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const agencyDue = (p) =>
  roundCents((Number(p?.assistance) || 0) - (Number(p?.agency_paid) || 0));
export const residentShare = (p) =>
  roundCents(Math.max(0, (Number(p?.amount) || 0) - (Number(p?.assistance) || 0)));

export const paidRowAmount = (p, host = false) =>
  host ? roundCents(p?.amount) : residentShare(p);

/**
 * Opacity helper adapted from EvilCharts (MIT, legions-developer/evilcharts,
 * commit 4c2dd7c9bae780703244265c9a4b509d40c055ad, recharts-bar-chart.tsx &
 * recharts-composed-chart.tsx).
 */
export function getBarOpacity({
  isClickable = false,
  selectedKey = null,
  key = null,
  hoveredIndex = null,
  index = -1,
  selectedIndex = -1,
} = {}) {
  const seriesMatch = selectedKey === null || selectedKey === key;
  const clickOpacity =
    isClickable && selectedKey !== null ? (seriesMatch ? 1 : 0.2) : 1;

  if (hoveredIndex !== null && hoveredIndex >= 0 && index >= 0) {
    if (hoveredIndex === index) return clickOpacity;
    if (selectedIndex === index) return clickOpacity * 0.72;
    return clickOpacity * 0.32;
  }

  if (selectedIndex >= 0 && index >= 0 && selectedIndex !== index) {
    return clickOpacity * 0.68;
  }

  return clickOpacity;
}

/**
 * Maps /api/performance months into chart-ready T12 rows.
 * Untracked months (unit_days === 0) stay null so charts render real history
 * gaps rather than misleading zeroes.
 */
export function buildPerformanceSeries(months = []) {
  return months.map((x) => {
    const tracked = Number(x.unit_days) > 0;
    const key = x.m.slice(0, 7);
    const residentDue = roundCents(x.resident_due);
    const agency = roundCents(x.agency_due);
    const vacancyLoss = roundCents(x.vacancy_loss);
    return {
      ...x,
      key,
      label: label(key),
      fullLabel: label(key, true),
      tracked,
      vacancy: tracked ? x.vacancy : null,
      potential: tracked ? roundCents(x.potential) : null,
      collected: tracked ? roundCents(x.collected) : null,
      prepaid: tracked ? roundCents(x.prepaid) : null,
      resident_due: tracked ? residentDue : null,
      agency_due: tracked ? agency : null,
      vacancy_loss: tracked ? vacancyLoss : null,
      gap: tracked ? roundCents(residentDue + agency + vacancyLoss) : null,
    };
  });
}

/**
 * Builds the selected-month due-month composition segments for Property Insights.
 * Prepaid rent is shown separately from collected receipts and never double-counted.
 * Pending agency checks remain a subset of agency_due and are never added twice.
 */
export function buildMonthSegments(current) {
  if (!current || !(Number(current.unit_days) > 0)) {
    return {
      tracked: false,
      potential: 0,
      totalGap: 0,
      segments: [],
    };
  }

  const collected = roundCents(current.collected);
  const prepaid = roundCents(current.prepaid);
  const agency = roundCents(current.agency_due);
  const resident = roundCents(current.resident_due);
  const vacancyLoss = roundCents(current.vacancy_loss);
  const pending = roundCents(current.pending);
  const potential = roundCents(current.potential);
  const totalGap = roundCents(resident + agency + vacancyLoss);

  const raw = [
    {
      key: "collected",
      label: "Collected",
      amount: collected,
      color: "#627251",
      filterable: false,
    },
    ...(prepaid > 0
      ? [
          {
            key: "prepaid",
            label: "Prepaid",
            amount: prepaid,
            color: "#9ca98d",
            filterable: false,
          },
        ]
      : []),
    {
      key: "agency_due",
      label: "Agency due",
      amount: agency,
      pending,
      color: "#c88a3b",
      filterable: true,
    },
    {
      key: "resident_due",
      label: "Resident due",
      amount: resident,
      color: "#b5532c",
      filterable: true,
    },
    {
      key: "vacancy_loss",
      label: "Vacancy loss",
      amount: vacancyLoss,
      color: "#8f8476",
      filterable: true,
    },
  ];

  const denominator =
    potential > 0
      ? potential
      : roundCents(raw.reduce((acc, s) => acc + s.amount, 0));

  const segments = raw.map((s) => ({
    ...s,
    share: denominator > 0 ? Math.round((1000 * s.amount) / denominator) / 10 : 0,
  }));

  return {
    tracked: true,
    potential,
    totalGap,
    denominator,
    segments,
  };
}

/**
 * Filters /api/performance gap rows for a selected month and optional segment.
 */
export function filterPerformanceGaps(gaps = [], monthKey, segmentKey = null) {
  const monthGaps = gaps.filter((x) => x.m === monthKey);
  if (!segmentKey) return monthGaps;
  if (segmentKey === "resident_due") {
    return monthGaps.filter((x) => Boolean(x.payment_id) && x.resident_due > 0);
  }
  if (segmentKey === "agency_due") {
    return monthGaps.filter((x) => Boolean(x.payment_id) && x.agency_due > 0);
  }
  if (segmentKey === "vacancy_loss") {
    return monthGaps.filter((x) => !x.payment_id && x.vacant > 0);
  }
  return monthGaps;
}
/**
 * Resolves the displayed amount and sublabel visibility for a Property Insights
 * gap row so filtering by resident_due or agency_due shows the selected payer's
 * amount on the right without duplicating dollar sublabels.
 */
export function performanceGapDisplay(gap, activeSegment = null) {
  if (!gap?.payment_id) {
    return {
      amount: roundCents(gap?.loss),
      showResident: false,
      showAgency: false,
      showSplitAmounts: false,
    };
  }
  const resident = roundCents(gap.resident_due);
  const agency = roundCents(gap.agency_due);
  if (activeSegment === "resident_due") {
    return {
      amount: resident,
      showResident: true,
      showAgency: false,
      showSplitAmounts: false,
    };
  }
  if (activeSegment === "agency_due") {
    return {
      amount: agency,
      showResident: false,
      showAgency: true,
      showSplitAmounts: false,
    };
  }
  const showResident = resident > 0;
  const showAgency = agency > 0;
  return {
    amount: roundCents(resident + agency),
    showResident,
    showAgency,
    showSplitAmounts: showResident && showAgency,
  };
}

/**
 * Resolves row display for filtered Host Payments so the right-side figure
 * reflects the active segment (e.g., collected amount instead of "$0 due",
 * or agency due without repeating resident due in both sublabel and right).
 */
export function paymentRowSegmentDisplay(p, activeSegment = null) {
  if (!p || !activeSegment) return null;
  if (activeSegment === "collected") {
    return {
      amount: roundCents((Number(p.resident_paid) || 0) + (Number(p.agency_paid) || 0)),
      suffix: " collected",
      hidePrepaidInSub: false,
      subAssistanceMode: "full",
    };
  }
  if (activeSegment === "prepaid") {
    return {
      amount: roundCents(p.prepaid),
      suffix: " prepaid",
      hidePrepaidInSub: true,
      subAssistanceMode: "full",
    };
  }
  if (activeSegment === "resident_due") {
    return {
      amount: roundCents(p.resident_due),
      suffix: p.assistance ? " resident due" : " due",
      hidePrepaidInSub: false,
      subAssistanceMode: "resident_filtered",
    };
  }
  if (activeSegment === "agency_due") {
    const due = agencyDue(p);
    const pending = roundCents(p.pending_check);
    const fullPending = due > 0 && pending >= due;
    return {
      amount: due,
      suffix: fullPending ? " agency pending" : " agency due",
      hidePrepaidInSub: false,
      subAssistanceMode: "agency_filtered",
    };
  }
  return null;
}

/**
 * Builds interactive stacked composition segments for Host Payments.
 * Returns null when a stacked breakdown is not warranted (e.g. non-host,
 * Collected-only receipt view, or zero total).
 */
export function buildPaymentSegments(rows = [], { host = false, aging = false } = {}) {
  if (!host || !rows.length) return null;

  let collected = 0;
  let prepaid = 0;
  let resident = 0;
  let agency = 0;
  let pending = 0;
  let collectedCount = 0;
  let prepaidCount = 0;
  let residentCount = 0;
  let agencyCount = 0;

  for (const p of rows) {
    const paid = roundCents((Number(p.resident_paid) || 0) + (Number(p.agency_paid) || 0));
    const prep = roundCents(p.prepaid);
    const res = roundCents(p.resident_due);
    const ag = agencyDue(p);
    const pend = roundCents(p.pending_check);

    collected = roundCents(collected + paid);
    prepaid = roundCents(prepaid + prep);
    resident = roundCents(resident + res);
    agency = roundCents(agency + ag);
    pending = roundCents(pending + pend);

    if (paid > 0) collectedCount++;
    if (prep > 0) prepaidCount++;
    if (res > 0) residentCount++;
    if (ag > 0) agencyCount++;
  }

  if (aging) {
    const total = roundCents(resident + agency);
    if (total <= 0) return null;
    const agingSegments = [
      {
        key: "resident_due",
        label: "Resident due",
        amount: resident,
        count: residentCount,
        color: "#b5532c",
        filterable: true,
      },
      {
        key: "agency_due",
        label: "Agency due",
        amount: agency,
        pending,
        count: agencyCount,
        color: "#c88a3b",
        filterable: true,
      },
    ].map((s) => ({
      ...s,
      share: total > 0 ? Math.round((1000 * s.amount) / total) / 10 : 0,
    }));
    const nonzeroAging = agingSegments.filter((s) => s.amount > 0);
    return {
      headlineLabel: "Total outstanding",
      headlineValue: total,
      totalValue: total,
      segments: agingSegments,
      singleSegment: nonzeroAging.length === 1 ? nonzeroAging[0] : null,
    };
  }

  const total = roundCents(collected + prepaid + resident + agency);
  if (total <= 0) return null;

  const segments = [
    {
      key: "collected",
      label: "Collected",
      amount: collected,
      count: collectedCount,
      color: "#627251",
      filterable: true,
    },
    ...(prepaid > 0
      ? [
          {
            key: "prepaid",
            label: "Prepaid",
            amount: prepaid,
            count: prepaidCount,
            color: "#9ca98d",
            filterable: true,
          },
        ]
      : []),
    {
      key: "resident_due",
      label: "Resident due",
      amount: resident,
      count: residentCount,
      color: "#b5532c",
      filterable: true,
    },
    {
      key: "agency_due",
      label: "Agency due",
      amount: agency,
      pending,
      count: agencyCount,
      color: "#c88a3b",
      filterable: true,
    },
  ].map((s) => ({
    ...s,
    share: total > 0 ? Math.round((1000 * s.amount) / total) / 10 : 0,
  }));

  const nonzero = segments.filter((s) => s.amount > 0);
  return {
    headlineLabel: "Total billed",
    headlineValue: total,
    totalValue: total,
    segments,
    singleSegment: nonzero.length === 1 ? nonzero[0] : null,
  };
}

/**
 * Filters Host Payment source records by the selected stacked breakdown segment.
 */
export function filterPaymentRows(rows = [], segmentKey = null) {
  if (!segmentKey) return rows;
  if (segmentKey === "collected") {
    return rows.filter(
      (p) => roundCents((Number(p.resident_paid) || 0) + (Number(p.agency_paid) || 0)) > 0,
    );
  }
  if (segmentKey === "prepaid") {
    return rows.filter((p) => roundCents(p.prepaid) > 0);
  }
  if (segmentKey === "resident_due") {
    return rows.filter((p) => roundCents(p.resident_due) > 0);
  }
  if (segmentKey === "agency_due") {
    return rows.filter((p) => agencyDue(p) > 0);
  }
  return rows;
}

/**
 * Formats an agency due/pending balance cleanly without duplicating amounts:
 * - Full pending (pending >= due): "$1,800 pending" (or "$1,800 agency pending")
 * - Partial pending (0 < pending < due): "$1,800 due ($900 pending)"
 * - No pending: "$1,600 due" (or "$1,600 agency due")
 */
export function formatAgencyDueText(
  dueAmount,
  pendingAmount,
  formatMoney,
  { agencyPrefix = false } = {},
) {
  const due = roundCents(dueAmount);
  if (due <= 0) return "";
  const pending = roundCents(pendingAmount);
  const scope = agencyPrefix ? " agency" : "";
  if (pending <= 0) {
    return `${formatMoney(due)}${scope} due`;
  }
  if (pending >= due) {
    return `${formatMoney(due)}${scope} pending`;
  }
  return `${formatMoney(due)}${scope} due (${formatMoney(pending)} pending)`;
}

/**
 * Formats agency/authority names for display without middle-dot separators
 * and without adding unit prefixes (e.g. "Austin Housing · Demo" ->
 * "Austin Housing, Demo").
 */
export function formatAgencyLabel(name) {
  if (!name) return "";
  return String(name)
    .split(/\s*·\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
}

/**
 * Formats property/unit names for display without middle-dot separators and
 * prefixes trailing numeric unit numbers with "Unit " (e.g.
 * "Cypress Court · 101" -> "Cypress Court, Unit 101") without mutating
 * underlying records.
 */
export function formatPropertyLabel(name) {
  if (!name) return "";
  const parts = String(name)
    .split(/\s*·\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2 && /^\d+$/.test(parts[parts.length - 1])) {
    parts[parts.length - 1] = `Unit ${parts[parts.length - 1]}`;
  }
  return parts.join(", ");
}
