import test from "node:test";
import assert from "node:assert/strict";
import {
  CASHFLOW_COLOR,
  DEBT_COLOR,
  EXPENSES_COLOR,
  REVENUE_COLOR,
  buildCashflowRowsFromJournal,
  cashflowPeriodFilter,
  computeStackAxis,
  computeStackDomain,
  prepareChartRows,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
} from "./cashflowStack.js";

const entry = (debit, credit, amount, posted = "2026-03-10", extra = {}) => ({
  debit,
  credit,
  amount,
  posted,
  ...extra,
});

test("exact-cent net cash flow identity holds (cash flow = revenue minus expenses and posted debt)", () => {
  const journal = [
    entry("1000", "4000", 4250.33, "2026-03-01"),
    entry("1000", "4100", 125.17, "2026-03-02"), // other revenue 4xxx
    entry("5000", "1000", 640.25, "2026-03-05"), // maintenance 5000
    entry("5100", "1000", 310.15, "2026-03-08"), // other operating 5xxx
    entry("6000", "1000", 520.1, "2026-03-15"), // posted mortgage interest
    entry("2300", "1000", 480.0, "2026-03-15", { id: "prin-1" }), // posted loan principal
    entry("1000", "2100", 1500, "2026-03-16"), // security deposit (excluded)
    entry("1000", "2300", 50000, "2026-03-16"), // loan proceeds (excluded)
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const periodRows = sliceCashflowPeriod(rows, "Month", "2026-03");
  const mar = periodRows[0];

  assert.equal(mar.incomeCents, 437550);
  assert.equal(mar.maintenanceCents, 64025);
  assert.equal(mar.otherOpsCents, 31015);
  assert.equal(mar.expensesCents, 95040);
  assert.equal(mar.noiCents, 342510);
  assert.equal(mar.debtCents, 100010);
  assert.equal(mar.cashflowCents, 242500);
  assert.equal(mar.afterDebtCents, 242500);
  assert.equal(
    mar.cashflowCents + mar.expensesCents + mar.debtCents,
    mar.incomeCents,
  );

  const chartRow = prepareChartRows(periodRows)[0];
  assert.equal(chartRow.posStack, 4375.5);
  assert.equal(chartRow.negStack, 0);
  assert.equal(chartRow.hasMixedSigns, false);
  assert.equal(chartRow.mixedRevenueMarker, null);
  assert.equal(chartRow.revenueEdge, 4375.5);

  const summary = summarizeCashflowPeriod(periodRows);
  assert.equal(summary.hasActivity, true);
  assert.equal(summary.hasDebt, true);
  assert.equal(summary.totalsCents.income, 437550);
  assert.equal(summary.totalsCents.expenses, 95040);
  assert.equal(summary.totalsCents.debt, 100010);
  assert.equal(summary.totalsCents.cashflow, 242500);
  assert.equal(summary.totalsCents.afterDebt, 242500);
});

test("expense credit / vendor refund month produces negative expenses stack and marks true revenue", () => {
  const journal = [
    entry("1000", "4000", 2000, "2026-02-01"),
    entry("5000", "1000", 500, "2026-02-05", { id: "m1" }),
    // Reversal of maintenance in March exceeds new March operating expenses
    entry("1000", "5000", 500, "2026-03-02", { reversal_of: "m1" }),
    entry("1000", "4000", 1200, "2026-03-03"),
    entry("5200", "1000", 200, "2026-03-04"),
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const marRows = sliceCashflowPeriod(rows, "Month", "2026-03");
  const marChart = prepareChartRows(marRows)[0];

  assert.equal(marChart.income, 1200);
  assert.equal(marChart.expenses, -300);
  assert.equal(marChart.cashflow, 1500);
  assert.equal(marChart.maintenance, -500);
  assert.equal(marChart.otherOps, 200);
  assert.equal(marChart.hasMixedSigns, true);
  assert.equal(marChart.posStack, 1500);
  assert.equal(marChart.negStack, -300);
  assert.equal(marChart.mixedRevenueMarker, 1200);
  assert.equal(marChart.revenueEdge, 1200);

  const axis = computeStackAxis([marChart]);
  assert.ok(axis.domain[0] <= -300);
  assert.ok(axis.domain[1] >= 1500);
  assert.ok(axis.ticks.includes(0));
});

test("negative cash flow after debt and expenses does not clip and marks true revenue", () => {
  const journal = [
    entry("1000", "4000", 2000, "2026-03-01"),
    entry("5000", "1000", 1400, "2026-03-05"),
    entry("5100", "1000", 300, "2026-03-06"),
    entry("6000", "1000", 600, "2026-03-15"),
    entry("2300", "1000", 400, "2026-03-15", { id: "p-loss" }),
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const marRows = sliceCashflowPeriod(rows, "Month", "2026-03");
  const chartRows = prepareChartRows(marRows);
  const mar = chartRows[0];

  assert.equal(mar.income, 2000);
  assert.equal(mar.expenses, 1700);
  assert.equal(mar.debt, 1000);
  assert.equal(mar.cashflow, -700);
  assert.equal(mar.hasMixedSigns, true);
  assert.equal(mar.posStack, 2700);
  assert.equal(mar.negStack, -700);
  assert.equal(mar.mixedRevenueMarker, 2000);

  const [minY, maxY] = computeStackDomain(chartRows);
  assert.ok(minY < -700, `expected minY < -700, got ${minY}`);
  assert.ok(maxY > 2700, `expected maxY > 2700, got ${maxY}`);

  const axis = computeStackAxis(chartRows);
  assert.ok(axis.ticks.includes(0));
  assert.equal(axis.ticks[0], minY);
  assert.equal(axis.ticks[axis.ticks.length - 1], maxY);
});

test("non-zero netted reversals for expenses and debt preserve exact revenue sum and debt visibility", () => {
  const journal = [
    entry("5000", "1000", 800, "2026-02-05", { id: "m-feb" }),
    entry("2300", "1000", 500, "2026-02-15", { id: "p-feb" }),
    entry("6000", "1000", 600, "2026-02-15", { id: "i-feb" }),
    // March has new charges plus partial reversals leaving non-zero netted expenses & debt
    entry("1000", "4000", 4000, "2026-03-01"),
    entry("5100", "1000", 900, "2026-03-03"),
    entry("1000", "5000", 250, "2026-03-04", { reversal_of: "m-feb" }),
    entry("2300", "1000", 500, "2026-03-15", { id: "p-mar" }),
    entry("1000", "2300", 150, "2026-03-16", { reversal_of: "p-feb" }),
    entry("6000", "1000", 600, "2026-03-15", { id: "i-mar" }),
    entry("1000", "6000", 100, "2026-03-16", { reversal_of: "i-feb" }),
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const marRows = sliceCashflowPeriod(rows, "Month", "2026-03");
  const mar = prepareChartRows(marRows)[0];
  const summary = summarizeCashflowPeriod(marRows);

  assert.equal(mar.income, 4000);
  assert.equal(mar.expenses, 650); // 900 - 250
  assert.equal(mar.principal, 350); // 500 - 150
  assert.equal(mar.interest, 500); // 600 - 100
  assert.equal(mar.debt, 850); // 350 + 500
  assert.equal(mar.cashflow, 2500); // 4000 - 650 - 850
  assert.equal(mar.cashflowCents + mar.expensesCents + mar.debtCents, mar.incomeCents);
  assert.equal(summary.hasDebt, true);
});

test("debt reversal month produces negative debt stack and marks true revenue", () => {
  const journal = [
    entry("2300", "1000", 1000, "2026-02-15", { id: "p-orig" }),
    entry("1000", "4000", 2000, "2026-03-01"),
    entry("5100", "1000", 500, "2026-03-05"),
    entry("1000", "2300", 1000, "2026-03-15", { reversal_of: "p-orig" }),
  ];

  const marRows = sliceCashflowPeriod(
    buildCashflowRowsFromJournal(journal, "2026-03"),
    "Month",
    "2026-03",
  );
  const mar = prepareChartRows(marRows)[0];
  assert.equal(mar.income, 2000);
  assert.equal(mar.expenses, 500);
  assert.equal(mar.debt, -1000);
  assert.equal(mar.cashflow, 2500);
  assert.equal(mar.hasMixedSigns, true);
  assert.equal(mar.posStack, 3000);
  assert.equal(mar.negStack, -1000);
  assert.equal(mar.mixedRevenueMarker, 2000);
});

test("hasDebt is false when no principal or interest is posted in the period", () => {
  const journal = [
    entry("1000", "4000", 3500, "2026-03-01"),
    entry("5100", "1000", 900, "2026-03-05"),
    entry("1000", "2300", 25000, "2026-03-06"), // loan proceeds, not debt service
  ];
  const marRows = sliceCashflowPeriod(
    buildCashflowRowsFromJournal(journal, "2026-03"),
    "Month",
    "2026-03",
  );
  const summary = summarizeCashflowPeriod(marRows);
  assert.equal(summary.hasDebt, false);
  assert.equal(summary.totals.debt, 0);
  assert.equal(summary.totals.cashflow, 2600);
});

test("handles net-zero reversals, revenue-only periods, and empty periods safely", () => {
  // Offsetting positive/negative maintenance ($0 period net)
  const offsetJournal = [
    entry("1000", "4000", 4000, "2026-02-01"),
    entry("5000", "1000", 500, "2026-02-05", { id: "m-off" }),
    entry("1000", "4000", 4000, "2026-03-01"),
    entry("1000", "5000", 500, "2026-03-05", { reversal_of: "m-off" }),
  ];
  const offsetYtd = sliceCashflowPeriod(
    buildCashflowRowsFromJournal(offsetJournal, "2026-03"),
    "Year to date",
    "2026-03",
  );
  const offsetSummary = summarizeCashflowPeriod(offsetYtd);
  assert.equal(offsetSummary.totals.income, 8000);
  assert.equal(offsetSummary.totals.expenses, 0);
  assert.equal(offsetSummary.totals.cashflow, 8000);
  assert.equal(offsetSummary.anyMixedSigns, true);

  // Revenue-only period (no expenses or debt)
  const revOnlyRows = sliceCashflowPeriod(
    buildCashflowRowsFromJournal(
      [entry("1000", "4000", 3200, "2026-03-01")],
      "2026-03",
    ),
    "Month",
    "2026-03",
  );
  const revOnlySummary = summarizeCashflowPeriod(revOnlyRows);
  assert.equal(revOnlySummary.hasActivity, true);
  assert.equal(revOnlySummary.totals.income, 3200);
  assert.equal(revOnlySummary.totals.expenses, 0);
  assert.equal(revOnlySummary.totals.cashflow, 3200);

  // Empty period
  const emptyYtd = sliceCashflowPeriod(
    buildCashflowRowsFromJournal([], "2026-03"),
    "Year to date",
    "2026-03",
  );
  const emptySummary = summarizeCashflowPeriod(emptyYtd);
  assert.equal(emptySummary.hasActivity, false);
  assert.deepEqual(computeStackDomain(prepareChartRows(emptyYtd)), [0, 100]);
  assert.deepEqual(computeStackAxis(prepareChartRows(emptyYtd)).ticks, [
    0, 25, 50, 75, 100,
  ]);
});

test("palette uses sage cash flow, warm clay expenses, distinct debt slate, and dark warm ink revenue", () => {
  assert.equal(CASHFLOW_COLOR, "#627251");
  assert.equal(EXPENSES_COLOR, "#c57d56");
  assert.equal(DEBT_COLOR, "#5c6f7e");
  assert.equal(REVENUE_COLOR, "#322921");
  assert.notEqual(DEBT_COLOR, CASHFLOW_COLOR);
  assert.notEqual(DEBT_COLOR, EXPENSES_COLOR);
});

test("period slicing and Expenses period handoff filter respect Month, YTD, 12M, historic months, and businessToday cutoff", () => {
  const rows = buildCashflowRowsFromJournal([], "2026-04");
  assert.equal(rows.length, 12);

  const monthRows = sliceCashflowPeriod(rows, "Month", "2026-04");
  const ytdRows = sliceCashflowPeriod(rows, "Year to date", "2026-04");
  const twelveRows = sliceCashflowPeriod(rows, "Last 12 months", "2026-04");

  assert.equal(monthRows.length, 1);
  assert.equal(ytdRows.length, 4);
  assert.equal(twelveRows.length, 12);

  // Single month preserves existing YYYY-MM month link format
  assert.equal(cashflowPeriodFilter(monthRows, "2026-04-15"), "2026-04");
  // Multi-month YTD and 12M cap at businessToday when selected is current month
  assert.equal(
    cashflowPeriodFilter(ytdRows, "2026-04-15"),
    "2026-01-01..2026-04-15",
  );
  assert.equal(
    cashflowPeriodFilter(twelveRows, "2026-04-15"),
    "2025-05-01..2026-04-15",
  );

  // Historic selected month uses full end-of-month date without truncating to businessToday
  const historicRows = buildCashflowRowsFromJournal([], "2025-06");
  assert.equal(
    cashflowPeriodFilter(
      sliceCashflowPeriod(historicRows, "Year to date", "2025-06"),
      "2026-04-15",
    ),
    "2025-01-01..2025-06-30",
  );
  assert.equal(
    cashflowPeriodFilter(
      sliceCashflowPeriod(historicRows, "Last 12 months", "2025-06"),
      "2026-04-15",
    ),
    "2024-07-01..2025-06-30",
  );
});
