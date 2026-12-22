import test from "node:test";
import assert from "node:assert/strict";
import {
  DEDUCTION_SERIES,
  RETAINED_COLOR,
  availableDeductionsForPeriod,
  buildCashflowRowsFromJournal,
  computeStackDomain,
  defaultDeductionKeys,
  headlineLabelForDeductions,
  prepareChartRows,
  resolveDeductionKeys,
  sliceCashflowPeriod,
  stackDeductions,
  summarizeCashflowPeriod,
  toggleDeductionKey,
} from "./cashflowStack.js";

const entry = (debit, credit, amount, posted = "2026-03-10", extra = {}) => ({
  debit,
  credit,
  amount,
  posted,
  ...extra,
});

test("exact-cent revenue identity holds across default operating, after-debt, partial subsets, and gross revenue", () => {
  const journal = [
    entry("1000", "4000", 4250.33, "2026-03-01"),
    entry("1000", "4100", 125.17, "2026-03-02"), // other revenue 4xxx
    entry("5000", "1000", 640.25, "2026-03-05"), // maintenance 5000
    entry("5100", "1000", 310.15, "2026-03-08"), // operation (other 5xxx)
    entry("6000", "1000", 520.1, "2026-03-15"), // mortgage interest
    entry("2300", "1000", 480.0, "2026-03-15", { id: "prin-1" }), // loan principal
    entry("1000", "2100", 1500, "2026-03-16"), // security deposit (excluded)
    entry("1000", "2300", 50000, "2026-03-16"), // loan proceeds (excluded)
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const periodRows = sliceCashflowPeriod(rows, "Month", "2026-03");
  const mar = periodRows[0];

  assert.equal(mar.incomeCents, 437550);
  assert.equal(mar.maintenanceCents, 64025);
  assert.equal(mar.otherOpsCents, 31015);
  assert.equal(mar.noiCents, 342510);
  assert.equal(mar.debtCents, 100010);
  assert.equal(mar.afterDebtCents, 242500);

  // Default: operating deductions on, debt off => Net operating income
  const defKeys = defaultDeductionKeys();
  assert.deepEqual(defKeys, ["otherOps", "maintenance"]);
  const defChart = prepareChartRows(periodRows, defKeys)[0];
  assert.equal(defChart.retainedCents, 342510);
  assert.equal(
    defChart.retainedCents + defChart.otherOpsCents + defChart.maintenanceCents,
    defChart.incomeCents,
  );
  const defSummary = summarizeCashflowPeriod(periodRows, defKeys);
  assert.equal(defSummary.headlineLabel, "Net operating income");
  assert.equal(defSummary.totalsCents.retained, 342510);

  // Deselecting Maintenance returns its cents directly to retained (not blank/hidden)
  const onlyOp = toggleDeductionKey(defKeys, "maintenance");
  const onlyOpChart = prepareChartRows(periodRows, onlyOp)[0];
  assert.equal(onlyOpChart.retainedCents, 437550 - 31015);
  assert.equal(
    onlyOpChart.retainedCents + onlyOpChart.otherOpsCents,
    onlyOpChart.incomeCents,
  );

  // All operating + debt => After debt service
  const withDebt = toggleDeductionKey(defKeys, "debt");
  const debtChart = prepareChartRows(periodRows, withDebt)[0];
  assert.equal(debtChart.retainedCents, 242500);
  assert.equal(
    debtChart.retainedCents +
      debtChart.debtCents +
      debtChart.maintenanceCents +
      debtChart.otherOpsCents,
    debtChart.incomeCents,
  );
  const debtSummary = summarizeCashflowPeriod(periodRows, withDebt);
  assert.equal(debtSummary.headlineLabel, "After debt service");
  assert.equal(debtSummary.totalsCents.retained, 242500);

  // All deductions off => gross Revenue
  const grossChart = prepareChartRows(periodRows, [])[0];
  assert.equal(grossChart.retainedCents, 437550);
  assert.equal(grossChart.posStack, 4375.5);
  const grossSummary = summarizeCashflowPeriod(periodRows, []);
  assert.equal(grossSummary.headlineLabel, "Revenue");
  assert.equal(grossSummary.totalsCents.retained, 437550);
  assert.deepEqual(grossSummary.availableKeys, [
    "otherOps",
    "maintenance",
    "debt",
  ]);
  assert.deepEqual(grossSummary.activeKeys, []);
});

test("headline labels are truthful for every subset and never mislabel partial deductions as NOI", () => {
  const all = ["otherOps", "maintenance", "debt"];
  assert.equal(headlineLabelForDeductions([], all), "Revenue");
  assert.equal(
    headlineLabelForDeductions(["otherOps", "maintenance"], all),
    "Net operating income",
  );
  assert.equal(
    headlineLabelForDeductions(["otherOps", "maintenance", "debt"], all),
    "After debt service",
  );
  assert.equal(headlineLabelForDeductions(["otherOps"], all), "After operation");
  assert.equal(
    headlineLabelForDeductions(["maintenance"], all),
    "After maintenance",
  );
  assert.equal(headlineLabelForDeductions(["debt"], all), "After debt only");
  assert.equal(
    headlineLabelForDeductions(["otherOps", "debt"], all),
    "After operation & debt",
  );
  assert.equal(
    headlineLabelForDeductions(["maintenance", "debt"], all),
    "After maintenance & debt",
  );

  // When only one operating category exists in the period, selecting it equals true NOI
  assert.equal(
    headlineLabelForDeductions(["otherOps"], ["otherOps", "debt"]),
    "Net operating income",
  );
  assert.equal(
    headlineLabelForDeductions(["otherOps", "debt"], ["otherOps", "debt"]),
    "After debt service",
  );
  assert.equal(
    headlineLabelForDeductions(["debt"], ["otherOps", "debt"]),
    "After debt only",
  );

  // Debt-only period (no operating expenses)
  assert.equal(
    headlineLabelForDeductions(["debt"], ["debt"]),
    "After debt service",
  );
  assert.equal(headlineLabelForDeductions([], ["debt"]), "Revenue");

  // No expenses at all
  assert.equal(headlineLabelForDeductions([], []), "Revenue");
});

test("maintenance reversals and vendor refunds preserve revenue identity and clear mixed marker when toggled off", () => {
  const journal = [
    entry("1000", "4000", 2000, "2026-02-01"),
    entry("5000", "1000", 500, "2026-02-05", { id: "m1" }),
    // Reversal of maintenance in March with no new March maintenance
    entry("1000", "5000", 500, "2026-03-02", { reversal_of: "m1" }),
    entry("1000", "4000", 1200, "2026-03-03"),
    entry("5200", "1000", 200, "2026-03-04"),
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const marRows = sliceCashflowPeriod(rows, "Month", "2026-03");

  // With both operating categories deducted: retained=1500, otherOps=200, maintenance=-500
  const marChart = prepareChartRows(marRows, defaultDeductionKeys())[0];
  assert.equal(marChart.retained, 1500);
  assert.equal(marChart.maintenance, -500);
  assert.equal(marChart.otherOps, 200);
  assert.equal(marChart.hasMixedSigns, true);
  assert.equal(marChart.posStack, 1700);
  assert.equal(marChart.negStack, -500);
  assert.equal(marChart.mixedRevenueMarker, 1200);

  // Turning off Maintenance returns -500 to retained (1500 + (-500) = 1000), eliminating mixed signs
  const withoutMaint = prepareChartRows(marRows, ["otherOps"])[0];
  assert.equal(withoutMaint.retained, 1000);
  assert.equal(withoutMaint.otherOps, 200);
  assert.equal(withoutMaint.hasMixedSigns, false);
  assert.equal(withoutMaint.posStack, 1200);
  assert.equal(withoutMaint.negStack, 0);
  assert.equal(withoutMaint.mixedRevenueMarker, null);
});

test("negative retained (operating loss month) does not clip and marks true revenue", () => {
  const journal = [
    entry("1000", "4000", 1000, "2026-03-01"),
    entry("5000", "1000", 1400, "2026-03-05"),
    entry("5100", "1000", 300, "2026-03-06"),
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const marRows = sliceCashflowPeriod(rows, "Month", "2026-03");
  const chartRows = prepareChartRows(marRows, defaultDeductionKeys());
  const mar = chartRows[0];

  assert.equal(mar.retained, -700);
  assert.equal(mar.maintenance, 1400);
  assert.equal(mar.otherOps, 300);
  assert.equal(mar.hasMixedSigns, true);
  assert.equal(mar.posStack, 1700);
  assert.equal(mar.negStack, -700);
  assert.equal(mar.mixedRevenueMarker, 1000);

  const [minY, maxY] = computeStackDomain(chartRows);
  assert.ok(minY < -700, `expected minY < -700, got ${minY}`);
  assert.ok(maxY > 1700, `expected maxY > 1700, got ${maxY}`);
});

test("toggles allow turning all deductions off, preserve canonical order, and persist across period switches", () => {
  let selected = defaultDeductionKeys();
  assert.deepEqual(selected, ["otherOps", "maintenance"]);

  // Turn off Operation -> only Maintenance
  selected = toggleDeductionKey(selected, "otherOps");
  assert.deepEqual(selected, ["maintenance"]);

  // Turn off Maintenance -> empty (all off, gross Revenue)
  selected = toggleDeductionKey(selected, "maintenance");
  assert.deepEqual(selected, []);

  // Turn on Debt then Operation -> canonical legend order preserved
  selected = toggleDeductionKey(selected, "debt");
  selected = toggleDeductionKey(selected, "otherOps");
  assert.deepEqual(selected, ["otherOps", "debt"]);

  // Unknown key is ignored
  assert.deepEqual(toggleDeductionKey(selected, "unknown"), [
    "otherOps",
    "debt",
  ]);

  // Period without debt resolves to ["otherOps"], while keeping debt remembered for periods with debt
  assert.deepEqual(
    resolveDeductionKeys(selected, ["otherOps", "maintenance"]),
    ["otherOps"],
  );
  assert.deepEqual(
    resolveDeductionKeys(selected, ["otherOps", "maintenance", "debt"]),
    ["otherOps", "debt"],
  );
});

test("omits zero-only deduction keys, preserves net-zero reversals, and handles no-expense/empty periods safely", () => {
  // No maintenance in period -> only Operation available
  const opOnlyJournal = [
    entry("1000", "4000", 5000, "2026-02-01"),
    entry("5100", "1000", 900, "2026-02-05"),
    entry("1000", "4000", 5200, "2026-03-01"),
    entry("5100", "1000", 800, "2026-03-05"),
  ];
  const opRows = sliceCashflowPeriod(
    buildCashflowRowsFromJournal(opOnlyJournal, "2026-03"),
    "Year to date",
    "2026-03",
  );
  assert.deepEqual(
    availableDeductionsForPeriod(opRows).map((d) => d.key),
    ["otherOps"],
  );
  const opSummary = summarizeCashflowPeriod(opRows, defaultDeductionKeys());
  assert.equal(opSummary.headlineLabel, "Net operating income");
  assert.equal(opSummary.totals.retained, 8500);

  // Offsetting positive/negative maintenance ($0 period net) stays available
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
  const offsetSummary = summarizeCashflowPeriod(
    offsetYtd,
    defaultDeductionKeys(),
  );
  assert.equal(offsetSummary.totals.maintenance, 0);
  assert.deepEqual(offsetSummary.availableKeys, ["maintenance"]);

  // Revenue-only period (no expenses or debt)
  const revOnlyRows = sliceCashflowPeriod(
    buildCashflowRowsFromJournal(
      [entry("1000", "4000", 3200, "2026-03-01")],
      "2026-03",
    ),
    "Month",
    "2026-03",
  );
  const revOnlySummary = summarizeCashflowPeriod(
    revOnlyRows,
    defaultDeductionKeys(),
  );
  assert.equal(revOnlySummary.hasActivity, true);
  assert.deepEqual(revOnlySummary.availableKeys, []);
  assert.equal(revOnlySummary.headlineLabel, "Revenue");
  assert.equal(revOnlySummary.totals.retained, 3200);

  // Empty period
  const emptyYtd = sliceCashflowPeriod(
    buildCashflowRowsFromJournal([], "2026-03"),
    "Year to date",
    "2026-03",
  );
  const emptySummary = summarizeCashflowPeriod(emptyYtd, defaultDeductionKeys());
  assert.equal(emptySummary.hasActivity, false);
  assert.deepEqual(emptySummary.availableKeys, []);
  assert.equal(emptySummary.headlineLabel, "Revenue");
  assert.deepEqual(
    computeStackDomain(prepareChartRows(emptyYtd, defaultDeductionKeys())),
    [0, 100],
  );
});

test("deduction labels use exact Operation, Maintenance, Debt service with no account codes and clean stack order", () => {
  assert.equal(RETAINED_COLOR, "#627251");
  assert.deepEqual(
    DEDUCTION_SERIES.map((d) => d.label),
    ["Operation", "Maintenance", "Debt service"],
  );
  for (const d of DEDUCTION_SERIES) {
    assert.ok(!d.label.includes("5000"), `unexpected account code in ${d.label}`);
  }
  assert.deepEqual(
    stackDeductions(DEDUCTION_SERIES).map((d) => d.key),
    ["debt", "maintenance", "otherOps"],
  );
});

test("period slicing respects Month, Year to date, and Last 12 months cutoffs", () => {
  const rows = buildCashflowRowsFromJournal([], "2026-04");
  assert.equal(rows.length, 12);
  assert.equal(sliceCashflowPeriod(rows, "Month", "2026-04").length, 1);
  assert.equal(sliceCashflowPeriod(rows, "Year to date", "2026-04").length, 4);
  assert.equal(sliceCashflowPeriod(rows, "Last 12 months", "2026-04").length, 12);
});
