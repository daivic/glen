import { cashHistory } from "./owner.js";

export const OPERATING_SERIES = [
  {
    key: "noi",
    label: "NOI",
    fullLabel: "Net operating income",
    color: "#627251",
  },
  {
    key: "maintenance",
    label: "Maintenance",
    fullLabel: "Maintenance",
    color: "#bd633c",
  },
  {
    key: "otherOps",
    label: "Other operating",
    fullLabel: "Other operating expenses",
    color: "#cbbba4",
  },
];

export const AFTER_DEBT_SERIES = [
  {
    key: "afterDebt",
    label: "After debt",
    fullLabel: "Cash after debt service",
    color: "#627251",
  },
  {
    key: "debt",
    label: "Debt service",
    fullLabel: "Debt service (principal & interest)",
    color: "#7a6f64",
  },
  {
    key: "maintenance",
    label: "Maintenance",
    fullLabel: "Maintenance",
    color: "#bd633c",
  },
  {
    key: "otherOps",
    label: "Other operating",
    fullLabel: "Other operating expenses",
    color: "#cbbba4",
  },
];

export function seriesForMode(mode) {
  return mode === "afterDebt" ? AFTER_DEBT_SERIES : OPERATING_SERIES;
}

export function defaultVisibleKeys(mode) {
  return seriesForMode(mode).map((s) => s.key);
}

/**
 * Toggle a single series key while preserving canonical stack order and
 * preventing the user from hiding every series.
 */
export function activeSeriesForPeriod(periodRows, mode) {
  const series = seriesForMode(mode);
  if (!periodRows?.length) return [];
  return series.filter((s) =>
    periodRows.some((r) => (r[CENTS_KEY[s.key]] || 0) !== 0),
  );
}

export function resolveVisibleKeys(visibleKeys, mode, availableKeys) {
  const synced = syncVisibleKeysForMode(visibleKeys, mode);
  if (!availableKeys?.length) return [];
  const filtered = availableKeys.filter((k) => synced.includes(k));
  return filtered.length ? filtered : [...availableKeys];
}

export function toggleSeriesKey(
  visibleKeys,
  key,
  allKeys,
  availableKeys = allKeys,
) {
  if (!allKeys.includes(key) || !availableKeys.includes(key)) {
    return visibleKeys;
  }
  const current = allKeys.filter((k) => visibleKeys.includes(k));
  const currentAvailable = availableKeys.filter((k) => current.includes(k));
  const displayedAvailable = currentAvailable.length
    ? currentAvailable
    : [...availableKeys];
  const base = currentAvailable.length
    ? current
    : allKeys.filter(
        (k) => displayedAvailable.includes(k) || current.includes(k),
      );
  if (displayedAvailable.includes(key)) {
    if (displayedAvailable.length <= 1) return current;
    return base.filter((k) => k !== key);
  }
  return allKeys.filter((k) => k === key || base.includes(k));
}

export function resetSeriesKeys(allKeys) {
  return [...allKeys];
}

/**
 * Preserve maintenance/other-operating filter state when switching between
 * Operating and After-debt decompositions.
 */
export function syncVisibleKeysForMode(visibleKeys, targetMode) {
  const targetKeys = defaultVisibleKeys(targetMode);
  const next = [];
  if (targetMode === "afterDebt") {
    if (visibleKeys.includes("noi")) {
      next.push("afterDebt", "debt");
    } else {
      if (visibleKeys.includes("afterDebt")) next.push("afterDebt");
      if (visibleKeys.includes("debt")) next.push("debt");
    }
  } else {
    if (
      visibleKeys.includes("noi") ||
      visibleKeys.includes("afterDebt") ||
      visibleKeys.includes("debt")
    ) {
      next.push("noi");
    }
  }
  if (visibleKeys.includes("maintenance")) next.push("maintenance");
  if (visibleKeys.includes("otherOps")) next.push("otherOps");
  const ordered = targetKeys.filter((k) => next.includes(k));
  return ordered.length ? ordered : targetKeys;
}

/**
 * Slice the 12-month cashHistory array to the active reporting period.
 */
export function sliceCashflowPeriod(history, period, selected) {
  const count =
    period === "Month"
      ? 1
      : period === "Year to date"
        ? Math.max(1, Math.min(12, Number(String(selected || "").slice(5)) || 12))
        : 12;
  return history.slice(-count);
}

/**
 * Decompose each month from cashHistory(journal, selected) into exact
 * integer-cent components so identities hold without floating-point drift:
 *   Operating:   noi + maintenance + otherOps === income (Revenue)
 *   After debt:  afterDebt + debt + maintenance + otherOps === income (Revenue)
 *   Debt bridge: afterDebt + debt === noi
 */
export function buildCashflowRows(history) {
  return history.map((m) => {
    const incomeCents = Math.round((m.income || 0) * 100);
    const operationsCents = Math.round((m.operations || 0) * 100);
    const maintenanceCents = (m.repairs || []).reduce(
      (s, r) => s + Math.round((r.amount || 0) * 100),
      0,
    );
    const otherOpsCents = operationsCents - maintenanceCents;
    const noiCents = incomeCents - operationsCents;
    const interestCents = Math.round((m.interest || 0) * 100);
    const principalCents = Math.round((m.principal || 0) * 100);
    const debtCents = interestCents + principalCents;
    const afterDebtCents = noiCents - debtCents;

    return {
      key: m.key,
      label: m.label,
      entries: m.entries || 0,
      repairs: m.repairs || [],
      incomeCents,
      operationsCents,
      maintenanceCents,
      otherOpsCents,
      noiCents,
      interestCents,
      principalCents,
      debtCents,
      afterDebtCents,
      income: incomeCents / 100,
      operations: operationsCents / 100,
      maintenance: maintenanceCents / 100,
      otherOps: otherOpsCents / 100,
      noi: noiCents / 100,
      interest: interestCents / 100,
      principal: principalCents / 100,
      debt: debtCents / 100,
      afterDebt: afterDebtCents / 100,
    };
  });
}

export function buildCashflowRowsFromJournal(journal, selected) {
  return buildCashflowRows(cashHistory(journal, selected));
}

const CENTS_KEY = {
  noi: "noiCents",
  afterDebt: "afterDebtCents",
  debt: "debtCents",
  maintenance: "maintenanceCents",
  otherOps: "otherOpsCents",
};

/**
 * Enrich rows with per-month visible stack totals, mixed-sign flags, and the
 * true-revenue marker coordinate (only set when all series are visible AND the
 * month contains both positive and negative segments, so column height alone
 * would misrepresent revenue).
 */
export function prepareChartRows(rows, visibleKeys, mode, periodKeys) {
  const inPeriodSet =
    periodKeys instanceof Set ? periodKeys : new Set(periodKeys || []);
  const periodRows = inPeriodSet.size
    ? rows.filter((r) => inPeriodSet.has(r.key))
    : rows;
  const availableKeys = activeSeriesForPeriod(periodRows, mode).map(
    (s) => s.key,
  );
  const activeKeys = resolveVisibleKeys(visibleKeys, mode, availableKeys);
  const isFullStack =
    availableKeys.length === 0 || activeKeys.length === availableKeys.length;

  return rows.map((r) => {
    let posCents = 0;
    let negCents = 0;
    for (const k of activeKeys) {
      const c = r[CENTS_KEY[k]] || 0;
      if (c > 0) posCents += c;
      else if (c < 0) negCents += c;
    }
    const visibleSumCents = posCents + negCents;
    const hasMixedSigns = posCents > 0 && negCents < 0;
    return {
      ...r,
      inPeriod: inPeriodSet.size ? inPeriodSet.has(r.key) : true,
      posStack: posCents / 100,
      negStack: negCents / 100,
      visibleSumCents,
      visibleSum: visibleSumCents / 100,
      hasMixedSigns,
      mixedRevenueMarker:
        isFullStack && hasMixedSigns && visibleSumCents === r.incomeCents
          ? r.income
          : null,
    };
  });
}

/**
 * Compute a safe [min, max] Y-axis domain that always includes 0 and never
 * clips positive stacks, negative stacks, or mixed-sign revenue markers.
 */
export function computeStackDomain(chartRows) {
  let maxVal = 0;
  let minVal = 0;
  for (const r of chartRows) {
    if (r.posStack > maxVal) maxVal = r.posStack;
    if (r.negStack < minVal) minVal = r.negStack;
    if (r.mixedRevenueMarker !== null && r.mixedRevenueMarker !== undefined) {
      if (r.mixedRevenueMarker > maxVal) maxVal = r.mixedRevenueMarker;
      if (r.mixedRevenueMarker < minVal) minVal = r.mixedRevenueMarker;
    }
  }
  if (maxVal === 0 && minVal === 0) return [0, 100];
  const rawMin = minVal < 0 ? minVal * 1.08 : 0;
  const rawMax = maxVal > 0 ? maxVal * 1.08 : 0;
  const span = Math.max(rawMax - rawMin, 1);
  const roughStep = span / 4;
  const mag = 10 ** Math.floor(Math.log10(roughStep));
  const norm = roughStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  return [
    rawMin < 0 ? Math.floor(rawMin / step) * step : 0,
    rawMax > 0 ? Math.ceil(rawMax / step) * step : 0,
  ];
}

/**
 * Summarize the active period in exact cents and provide truthful labels so
 * a filtered subset of components is never mislabeled as Revenue.
 */
export function summarizeCashflowPeriod(periodRows, visibleKeys, mode) {
  const series = seriesForMode(mode);
  const availableSeries = activeSeriesForPeriod(periodRows, mode);
  const availableKeys = availableSeries.map((s) => s.key);
  const activeKeys = resolveVisibleKeys(visibleKeys, mode, availableKeys);
  const isFullStack =
    availableKeys.length === 0 || activeKeys.length === availableKeys.length;

  const totalsCents = {
    income: 0,
    operations: 0,
    maintenance: 0,
    otherOps: 0,
    noi: 0,
    interest: 0,
    principal: 0,
    debt: 0,
    afterDebt: 0,
    visibleSum: 0,
  };
  let entries = 0;
  let hasDebt = false;
  let anyMixedSigns = false;

  for (const r of periodRows) {
    entries += r.entries || 0;
    totalsCents.income += r.incomeCents;
    totalsCents.operations += r.operationsCents;
    totalsCents.maintenance += r.maintenanceCents;
    totalsCents.otherOps += r.otherOpsCents;
    totalsCents.noi += r.noiCents;
    totalsCents.interest += r.interestCents;
    totalsCents.principal += r.principalCents;
    totalsCents.debt += r.debtCents;
    totalsCents.afterDebt += r.afterDebtCents;
    if (r.principalCents !== 0 || r.interestCents !== 0) hasDebt = true;

    let pos = 0;
    let neg = 0;
    for (const k of activeKeys) {
      const c = r[CENTS_KEY[k]] || 0;
      totalsCents.visibleSum += c;
      if (c > 0) pos += c;
      else if (c < 0) neg += c;
    }
    if (pos > 0 && neg < 0) anyMixedSigns = true;
  }

  let visibleLabel;
  if (isFullStack) {
    visibleLabel = "Revenue";
  } else if (activeKeys.length === 1) {
    const only = series.find((s) => s.key === activeKeys[0]);
    visibleLabel = only ? only.fullLabel : "Selected component";
  } else {
    visibleLabel = "Selected components";
  }

  const totals = Object.fromEntries(
    Object.entries(totalsCents).map(([k, v]) => [k, v / 100]),
  );

  return {
    entries,
    hasActivity: entries > 0,
    hasDebt,
    isFullStack,
    anyMixedSigns,
    activeKeys,
    availableKeys,
    availableSeries,
    visibleLabel,
    totalsCents,
    totals,
  };
}
