import { cashHistory } from "./owner.js";

export const RETAINED_COLOR = "#627251";

export const DEDUCTION_SERIES = [
  {
    key: "otherOps",
    label: "Operation",
    shortLabel: "operation",
    color: "#cbbba4",
    centsKey: "otherOpsCents",
    group: "operating",
  },
  {
    key: "maintenance",
    label: "Maintenance",
    shortLabel: "maintenance",
    color: "#bd633c",
    centsKey: "maintenanceCents",
    group: "operating",
  },
  {
    key: "debt",
    label: "Debt service",
    shortLabel: "debt",
    color: "#7a6f64",
    centsKey: "debtCents",
    group: "debt",
  },
];

const DEDUCTION_BY_KEY = Object.fromEntries(
  DEDUCTION_SERIES.map((d) => [d.key, d]),
);

// Bottom-to-top bar stack order above retained (sage):
// debt sits directly above retained so toggling debt splits NOI in place.
const STACK_DEDUCTION_ORDER = ["debt", "maintenance", "otherOps"];

export function defaultDeductionKeys() {
  return ["otherOps", "maintenance"];
}

/**
 * Return deduction categories that have at least one nonzero month in the
 * selected period, preserving offsetting positive/negative reversals.
 */
export function availableDeductionsForPeriod(periodRows) {
  if (!periodRows?.length) return [];
  return DEDUCTION_SERIES.filter((d) =>
    periodRows.some((r) => (r[d.centsKey] || 0) !== 0),
  );
}

/**
 * Intersect the user's selected deductions with the period's available
 * deductions in canonical legend order. May be empty (gross Revenue).
 */
export function resolveDeductionKeys(selectedKeys, availableKeys) {
  if (!availableKeys?.length || !selectedKeys?.length) return [];
  return availableKeys.filter((k) => selectedKeys.includes(k));
}

/**
 * Toggle a single deduction key without preventing all deductions from being
 * turned off. Preserves canonical order.
 */
export function toggleDeductionKey(selectedKeys, key) {
  if (!DEDUCTION_BY_KEY[key]) return selectedKeys;
  const current = DEDUCTION_SERIES.map((d) => d.key).filter((k) =>
    selectedKeys.includes(k),
  );
  if (current.includes(key)) {
    return current.filter((k) => k !== key);
  }
  return DEDUCTION_SERIES.map((d) => d.key).filter(
    (k) => k === key || current.includes(k),
  );
}

/**
 * Order active deduction descriptors for bottom-to-top bar stacking above
 * the retained base segment.
 */
export function stackDeductions(activeDeductions) {
  const byKey = new Map(activeDeductions.map((d) => [d.key, d]));
  return STACK_DEDUCTION_ORDER.map((k) => byKey.get(k)).filter(Boolean);
}

/**
 * Return a truthful headline label for the retained figure (Revenue minus
 * active deductions). Never mislabels a partial operating subset as NOI or
 * true After debt service.
 */
export function headlineLabelForDeductions(activeKeys, availableKeys) {
  if (!activeKeys?.length) return "Revenue";

  const availOp = availableKeys.filter(
    (k) => k === "otherOps" || k === "maintenance",
  );
  const activeOp = activeKeys.filter(
    (k) => k === "otherOps" || k === "maintenance",
  );
  const hasDebt = activeKeys.includes("debt");
  const allAvailOpSelected = availOp.length === activeOp.length;

  if (!hasDebt && allAvailOpSelected && activeOp.length > 0) {
    return "Net operating income";
  }
  if (hasDebt && allAvailOpSelected) {
    return "After debt service";
  }
  if (hasDebt && activeOp.length === 0) {
    return "After debt only";
  }

  const parts = [];
  if (activeKeys.includes("otherOps")) parts.push("operation");
  if (activeKeys.includes("maintenance")) parts.push("maintenance");
  if (hasDebt) parts.push("debt");
  return `After ${parts.join(" & ")}`;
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
 *   retained + sum(activeDeductions) === income (Revenue)
 *   noi + maintenance + otherOps === income
 *   afterDebt + debt + maintenance + otherOps === income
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

/**
 * Enrich rows with per-month retained amount (Revenue minus active deductions),
 * positive/negative stack bounds, mixed-sign flags, and the true-revenue tick
 * marker coordinate when positive and negative segments coexist in a month.
 */
export function prepareChartRows(rows, selectedKeys, periodKeys) {
  const inPeriodSet =
    periodKeys instanceof Set ? periodKeys : new Set(periodKeys || []);
  const periodRows = inPeriodSet.size
    ? rows.filter((r) => inPeriodSet.has(r.key))
    : rows;
  const availableKeys = availableDeductionsForPeriod(periodRows).map(
    (d) => d.key,
  );
  const activeKeys = resolveDeductionKeys(selectedKeys, availableKeys);

  return rows.map((r) => {
    let deductedCents = 0;
    for (const k of activeKeys) {
      deductedCents += r[DEDUCTION_BY_KEY[k].centsKey] || 0;
    }
    const retainedCents = r.incomeCents - deductedCents;

    let posCents = retainedCents > 0 ? retainedCents : 0;
    let negCents = retainedCents < 0 ? retainedCents : 0;
    for (const k of activeKeys) {
      const c = r[DEDUCTION_BY_KEY[k].centsKey] || 0;
      if (c > 0) posCents += c;
      else if (c < 0) negCents += c;
    }

    const hasMixedSigns = posCents > 0 && negCents < 0;
    return {
      ...r,
      inPeriod: inPeriodSet.size ? inPeriodSet.has(r.key) : true,
      retainedCents,
      retained: retainedCents / 100,
      deductedCents,
      deducted: deductedCents / 100,
      posStack: posCents / 100,
      negStack: negCents / 100,
      hasMixedSigns,
      mixedRevenueMarker: hasMixedSigns ? r.income : null,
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
  const step =
    (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) *
    mag;
  return [
    rawMin < 0 ? Math.floor(rawMin / step) * step : 0,
    rawMax > 0 ? Math.ceil(rawMax / step) * step : 0,
  ];
}

/**
 * Summarize the active period in exact cents with a single dynamic headline
 * total (Revenue minus active deductions) and truthful label.
 */
export function summarizeCashflowPeriod(periodRows, selectedKeys) {
  const availableDeductions = availableDeductionsForPeriod(periodRows);
  const availableKeys = availableDeductions.map((d) => d.key);
  const activeKeys = resolveDeductionKeys(selectedKeys, availableKeys);
  const activeDeductions = availableDeductions.filter((d) =>
    activeKeys.includes(d.key),
  );
  const headlineLabel = headlineLabelForDeductions(activeKeys, availableKeys);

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
    deducted: 0,
    retained: 0,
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

    let rowDeducted = 0;
    for (const k of activeKeys) {
      rowDeducted += r[DEDUCTION_BY_KEY[k].centsKey] || 0;
    }
    const rowRetained = r.incomeCents - rowDeducted;
    totalsCents.deducted += rowDeducted;
    totalsCents.retained += rowRetained;

    let pos = rowRetained > 0 ? rowRetained : 0;
    let neg = rowRetained < 0 ? rowRetained : 0;
    for (const k of activeKeys) {
      const c = r[DEDUCTION_BY_KEY[k].centsKey] || 0;
      if (c > 0) pos += c;
      else if (c < 0) neg += c;
    }
    if (pos > 0 && neg < 0) anyMixedSigns = true;
  }

  const totals = Object.fromEntries(
    Object.entries(totalsCents).map(([k, v]) => [k, v / 100]),
  );

  return {
    entries,
    hasActivity: entries > 0,
    hasDebt,
    anyMixedSigns,
    availableDeductions,
    availableKeys,
    activeDeductions,
    activeKeys,
    headlineLabel,
    totalsCents,
    totals,
  };
}
