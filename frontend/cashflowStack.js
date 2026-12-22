import { cashHistory } from "./owner.js";
import { monthBounds } from "./spending.js";

export const CASHFLOW_COLOR = "#627251";
export const EXPENSES_COLOR = "#c57d56";
export const DEBT_COLOR = "#5c6f7e";
export const REVENUE_COLOR = "#322921";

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
 * Build the ctx.go("Expenses", filter) string for the active Overview period.
 * Single-month periods pass "YYYY-MM" (preserving month links); multi-month
 * periods pass "YYYY-MM-DD..YYYY-MM-DD" capped at businessToday when provided.
 */
export function cashflowPeriodFilter(periodRows, businessToday = "") {
  if (!periodRows?.length) return "All";
  const firstKey = periodRows[0].key;
  const lastKey = periodRows[periodRows.length - 1].key;
  if (!firstKey || !lastKey) return "All";
  if (periodRows.length === 1) return lastKey;
  const [start] = monthBounds(firstKey);
  const [, rawEnd] = monthBounds(lastKey);
  const cutoff = businessToday ? String(businessToday).slice(0, 10) : "";
  const end = cutoff && rawEnd > cutoff && start <= cutoff ? cutoff : rawEnd;
  return `${start}..${end}`;
}

/**
 * Decompose each month from cashHistory(journal, selected) into exact
 * integer-cent components so cash-basis identities hold without drift:
 *   cashflow (net after recorded debt) + expenses (all 5xxx ops) + debt (posted 2300+6000) === income (Revenue)
 *   otherOps + maintenance === expenses
 *   principal + interest === debt
 *   noi === income - expenses (pre-debt operating net)
 * Only actual posted journal cash entries are included — never scheduled loan payments.
 */
export function buildCashflowRows(history) {
  return history.map((m) => {
    const incomeCents = Math.round((m.income || 0) * 100);
    const expensesCents = Math.round((m.operations || 0) * 100);
    const maintenanceCents = (m.repairs || []).reduce(
      (s, r) => s + Math.round((r.amount || 0) * 100),
      0,
    );
    const otherOpsCents = expensesCents - maintenanceCents;
    const noiCents = incomeCents - expensesCents;
    const interestCents = Math.round((m.interest || 0) * 100);
    const principalCents = Math.round((m.principal || 0) * 100);
    const debtCents = interestCents + principalCents;
    const cashflowCents = incomeCents - expensesCents - debtCents;

    return {
      key: m.key,
      label: m.label,
      entries: m.entries || 0,
      repairs: m.repairs || [],
      incomeCents,
      operationsCents: expensesCents,
      expensesCents,
      maintenanceCents,
      otherOpsCents,
      noiCents,
      cashflowCents,
      interestCents,
      principalCents,
      debtCents,
      afterDebtCents: cashflowCents,
      income: incomeCents / 100,
      operations: expensesCents / 100,
      expenses: expensesCents / 100,
      maintenance: maintenanceCents / 100,
      otherOps: otherOpsCents / 100,
      noi: noiCents / 100,
      cashflow: cashflowCents / 100,
      interest: interestCents / 100,
      principal: principalCents / 100,
      debt: debtCents / 100,
      afterDebt: cashflowCents / 100,
    };
  });
}

export function buildCashflowRowsFromJournal(journal, selected) {
  return buildCashflowRows(cashHistory(journal, selected));
}

/**
 * Enrich rows with positive/negative stack bounds, mixed-sign flags,
 * true-revenue tick marker for loss/credit months, and upper-edge revenue
 * coordinate for Revenue card hover emphasis.
 */
export function prepareChartRows(rows, periodKeys) {
  const inPeriodSet =
    periodKeys instanceof Set ? periodKeys : new Set(periodKeys || []);

  return rows.map((r) => {
    const posCents =
      (r.cashflowCents > 0 ? r.cashflowCents : 0) +
      (r.expensesCents > 0 ? r.expensesCents : 0) +
      (r.debtCents > 0 ? r.debtCents : 0);
    const negCents =
      (r.cashflowCents < 0 ? r.cashflowCents : 0) +
      (r.expensesCents < 0 ? r.expensesCents : 0) +
      (r.debtCents < 0 ? r.debtCents : 0);

    const hasMixedSigns = posCents > 0 && negCents < 0;
    const hasBarActivity =
      r.entries > 0 ||
      r.incomeCents !== 0 ||
      r.expensesCents !== 0 ||
      r.debtCents !== 0;

    return {
      ...r,
      inPeriod: inPeriodSet.size ? inPeriodSet.has(r.key) : true,
      posStack: posCents / 100,
      negStack: negCents / 100,
      hasMixedSigns,
      mixedRevenueMarker: hasMixedSigns ? r.income : null,
      revenueEdge: hasBarActivity ? r.income : null,
    };
  });
}

/**
 * Compute a safe [min, max] Y-axis domain and clean evenly spaced ticks
 * that always include 0 and never clip positive stacks, negative stacks,
 * or true-revenue markers.
 */
export function computeStackAxis(chartRows) {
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
  if (maxVal === 0 && minVal === 0) {
    return { domain: [0, 100], ticks: [0, 25, 50, 75, 100] };
  }
  const rawMin = minVal < 0 ? minVal * 1.08 : 0;
  const rawMax = maxVal > 0 ? maxVal * 1.08 : 0;
  const span = Math.max(rawMax - rawMin, 1);
  const roughStep = span / 4;
  const mag = 10 ** Math.floor(Math.log10(roughStep));
  const norm = roughStep / mag;
  const step =
    (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) *
    mag;
  const domMin = rawMin < 0 ? Math.floor(rawMin / step) * step : 0;
  const domMax = rawMax > 0 ? Math.ceil(rawMax / step) * step : 0;

  const ticks = [];
  const count = Math.round((domMax - domMin) / step);
  for (let i = 0; i <= count; i++) {
    const val = Math.round((domMin + i * step) * 100) / 100;
    ticks.push(Object.is(val, -0) ? 0 : val);
  }
  return { domain: [domMin, domMax], ticks };
}

export function computeStackDomain(chartRows) {
  return computeStackAxis(chartRows).domain;
}

/**
 * Summarize the active period in exact cents for the net cash flow view:
 * Cash flow = Revenue - Expenses - Recorded Debt Service (posted principal + interest).
 */
export function summarizeCashflowPeriod(periodRows) {
  const totalsCents = {
    income: 0,
    operations: 0,
    expenses: 0,
    maintenance: 0,
    otherOps: 0,
    noi: 0,
    cashflow: 0,
    interest: 0,
    principal: 0,
    debt: 0,
    afterDebt: 0,
  };
  let entries = 0;
  let hasDebt = false;
  let anyMixedSigns = false;

  for (const r of periodRows) {
    entries += r.entries || 0;
    totalsCents.income += r.incomeCents;
    totalsCents.operations += r.expensesCents;
    totalsCents.expenses += r.expensesCents;
    totalsCents.maintenance += r.maintenanceCents;
    totalsCents.otherOps += r.otherOpsCents;
    totalsCents.noi += r.noiCents;
    totalsCents.cashflow += r.cashflowCents;
    totalsCents.interest += r.interestCents;
    totalsCents.principal += r.principalCents;
    totalsCents.debt += r.debtCents;
    totalsCents.afterDebt += r.cashflowCents;
    if (r.debtCents !== 0 || r.principalCents !== 0 || r.interestCents !== 0) {
      hasDebt = true;
    }

    const pos =
      (r.cashflowCents > 0 ? r.cashflowCents : 0) +
      (r.expensesCents > 0 ? r.expensesCents : 0) +
      (r.debtCents > 0 ? r.debtCents : 0);
    const neg =
      (r.cashflowCents < 0 ? r.cashflowCents : 0) +
      (r.expensesCents < 0 ? r.expensesCents : 0) +
      (r.debtCents < 0 ? r.debtCents : 0);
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
    totalsCents,
    totals,
  };
}
