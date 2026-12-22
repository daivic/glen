import test from "node:test";
import assert from "node:assert/strict";
import {
  activeSeriesForPeriod,
  buildCashflowRowsFromJournal,
  computeStackDomain,
  defaultVisibleKeys,
  prepareChartRows,
  resetSeriesKeys,
  resolveVisibleKeys,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
  syncVisibleKeysForMode,
  toggleSeriesKey,
  seriesForMode,
} from "./cashflowStack.js";

const entry = (debit, credit, amount, posted = "2026-03-10", extra = {}) => ({
  debit,
  credit,
  amount,
  posted,
  ...extra,
});

test("operating and after-debt stack identities hold to the exact cent", () => {
  const journal = [
    entry("1000", "4000", 4250.33, "2026-03-01"),
    entry("1000", "4100", 125.17, "2026-03-02"), // other revenue 4xxx
    entry("5000", "1000", 640.25, "2026-03-05"), // maintenance 5000
    entry("5100", "1000", 310.15, "2026-03-08"), // other operating 5xxx
    entry("6000", "1000", 520.1, "2026-03-15"), // mortgage interest
    entry("2300", "1000", 480.0, "2026-03-15", { id: "prin-1" }), // loan principal
    entry("1000", "2100", 1500, "2026-03-16"), // security deposit (excluded)
    entry("1000", "2300", 50000, "2026-03-16"), // loan proceeds (excluded)
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const mar = rows.at(-1);

  assert.equal(mar.incomeCents, 437550);
  assert.equal(mar.maintenanceCents, 64025);
  assert.equal(mar.otherOpsCents, 31015);
  assert.equal(mar.operationsCents, 95040);
  assert.equal(mar.noiCents, 342510);
  assert.equal(mar.interestCents, 52010);
  assert.equal(mar.principalCents, 48000);
  assert.equal(mar.debtCents, 100010);
  assert.equal(mar.afterDebtCents, 242500);

  // Operating identity: NOI + Maintenance + Other operating === Revenue
  assert.equal(
    mar.noiCents + mar.maintenanceCents + mar.otherOpsCents,
    mar.incomeCents,
  );
  // After-debt identity (no double-counting debt/interest):
  // After-debt + Debt service + Maintenance + Other operating === Revenue
  assert.equal(
    mar.afterDebtCents + mar.debtCents + mar.maintenanceCents + mar.otherOpsCents,
    mar.incomeCents,
  );
  // Debt decomposition of NOI:
  assert.equal(mar.afterDebtCents + mar.debtCents, mar.noiCents);
});

test("maintenance reversals and vendor refunds preserve exact revenue identity and flag mixed signs", () => {
  const journal = [
    entry("1000", "4000", 2000, "2026-02-01"),
    entry("5000", "1000", 500, "2026-02-05", { id: "m1" }),
    // Reversal of maintenance in March with no new March maintenance
    entry("1000", "5000", 500, "2026-03-02", { reversal_of: "m1" }),
    entry("1000", "4000", 1200, "2026-03-03"),
    entry("5200", "1000", 200, "2026-03-04"),
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const mar = rows.at(-1);

  assert.equal(mar.income, 1200);
  assert.equal(mar.maintenance, -500);
  assert.equal(mar.otherOps, 200);
  assert.equal(mar.operations, -300);
  assert.equal(mar.noi, 1500);
  assert.equal(
    mar.noiCents + mar.maintenanceCents + mar.otherOpsCents,
    mar.incomeCents,
  );

  const chartRows = prepareChartRows(
    rows,
    defaultVisibleKeys("operating"),
    "operating",
    ["2026-03"],
  );
  const marChart = chartRows.at(-1);
  // Positive stack is NOI (1500) + OtherOps (200) = 1700; negative stack is -500.
  // Gross positive height (1700) is NOT revenue (1200), so mixedRevenueMarker = 1200.
  assert.equal(marChart.hasMixedSigns, true);
  assert.equal(marChart.posStack, 1700);
  assert.equal(marChart.negStack, -500);
  assert.equal(marChart.mixedRevenueMarker, 1200);
  assert.equal(marChart.visibleSum, 1200);
});

test("negative NOI (operating loss month) does not clip and marks true revenue", () => {
  const journal = [
    entry("1000", "4000", 1000, "2026-03-01"),
    entry("5000", "1000", 1400, "2026-03-05"),
    entry("5100", "1000", 300, "2026-03-06"),
  ];

  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const chartRows = prepareChartRows(
    rows,
    defaultVisibleKeys("operating"),
    "operating",
    ["2026-03"],
  );
  const mar = chartRows.at(-1);

  assert.equal(mar.noi, -700);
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

test("filtering series prevents hiding the last series, resets cleanly, and labels truthfully", () => {
  const all = defaultVisibleKeys("operating");
  assert.deepEqual(all, ["noi", "maintenance", "otherOps"]);

  // Hide maintenance
  const noMaint = toggleSeriesKey(all, "maintenance", all);
  assert.deepEqual(noMaint, ["noi", "otherOps"]);

  // Hide otherOps -> only NOI remains
  const onlyNoi = toggleSeriesKey(noMaint, "otherOps", all);
  assert.deepEqual(onlyNoi, ["noi"]);

  // Attempt to hide the last remaining series -> must be prevented
  const stillNoi = toggleSeriesKey(onlyNoi, "noi", all);
  assert.deepEqual(stillNoi, ["noi"]);

  // Re-enable maintenance -> canonical order preserved
  const noiAndMaint = toggleSeriesKey(onlyNoi, "maintenance", all);
  assert.deepEqual(noiAndMaint, ["noi", "maintenance"]);

  // Reset restores all
  assert.deepEqual(resetSeriesKeys(all), all);

  // Truthful labeling
  const journal = [
    entry("1000", "4000", 5000, "2026-03-01"),
    entry("5000", "1000", 800, "2026-03-05"),
    entry("5100", "1000", 400, "2026-03-06"),
  ];
  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const periodRows = sliceCashflowPeriod(rows, "Month", "2026-03");

  const fullSummary = summarizeCashflowPeriod(periodRows, all, "operating");
  assert.equal(fullSummary.isFullStack, true);
  assert.equal(fullSummary.visibleLabel, "Revenue");
  assert.equal(fullSummary.totals.visibleSum, 5000);

  const filteredSummary = summarizeCashflowPeriod(periodRows, noMaint, "operating");
  assert.equal(filteredSummary.isFullStack, false);
  assert.equal(filteredSummary.visibleLabel, "Selected components");
  assert.equal(filteredSummary.totals.visibleSum, 4200);
  assert.equal(filteredSummary.totals.income, 5000);

  const singleSummary = summarizeCashflowPeriod(periodRows, onlyNoi, "operating");
  assert.equal(singleSummary.isFullStack, false);
  assert.equal(singleSummary.visibleLabel, "Net operating income");
  assert.equal(singleSummary.totals.visibleSum, 3800);
});

test("period slicing respects Month, Year to date, and Last 12 months cutoffs", () => {
  const rows = buildCashflowRowsFromJournal([], "2026-04");
  assert.equal(rows.length, 12);
  assert.equal(sliceCashflowPeriod(rows, "Month", "2026-04").length, 1);
  assert.equal(sliceCashflowPeriod(rows, "Year to date", "2026-04").length, 4);
  assert.equal(sliceCashflowPeriod(rows, "Last 12 months", "2026-04").length, 12);
});

test("switching between operating and after-debt modes preserves maintenance filter", () => {
  const withoutMaint = ["noi", "otherOps"];
  const afterDebtKeys = syncVisibleKeysForMode(withoutMaint, "afterDebt");
  assert.deepEqual(afterDebtKeys, ["afterDebt", "debt", "otherOps"]);

  const backToOperating = syncVisibleKeysForMode(afterDebtKeys, "operating");
  assert.deepEqual(backToOperating, ["noi", "otherOps"]);
});

test("automatic fallback from afterDebt to operating preserves NOI and respects filters", () => {
  // User switches to After debt -> visibleKeys holds afterDebt/debt/maintenance/otherOps
  const afterDebtAll = syncVisibleKeysForMode(defaultVisibleKeys("operating"), "afterDebt");
  assert.deepEqual(afterDebtAll, ["afterDebt", "debt", "maintenance", "otherOps"]);

  // Period changes to a month/year without debt -> automatic fallback to operating
  const fallbackAll = syncVisibleKeysForMode(afterDebtAll, "operating");
  assert.deepEqual(fallbackAll, ["noi", "maintenance", "otherOps"]);

  // User hid maintenance in afterDebt mode, then falls back to operating
  const afterDebtNoMaint = toggleSeriesKey(afterDebtAll, "maintenance", defaultVisibleKeys("afterDebt"));
  assert.deepEqual(afterDebtNoMaint, ["afterDebt", "debt", "otherOps"]);
  const fallbackNoMaint = syncVisibleKeysForMode(afterDebtNoMaint, "operating");
  assert.deepEqual(fallbackNoMaint, ["noi", "otherOps"]);

  // User hid debt in afterDebt mode -> syncing within afterDebt stays idempotent
  const afterDebtNoDebt = toggleSeriesKey(afterDebtAll, "debt", defaultVisibleKeys("afterDebt"));
  assert.deepEqual(afterDebtNoDebt, ["afterDebt", "maintenance", "otherOps"]);
  assert.deepEqual(syncVisibleKeysForMode(afterDebtNoDebt, "afterDebt"), afterDebtNoDebt);

  // User hid both afterDebt and debt -> fallback keeps only expense filters
  const expensesOnly = ["maintenance", "otherOps"];
  assert.deepEqual(syncVisibleKeysForMode(expensesOnly, "operating"), ["maintenance", "otherOps"]);
});

test("series labels omit internal account codes", () => {
  for (const mode of ["operating", "afterDebt"]) {
    for (const s of seriesForMode(mode)) {
      assert.ok(!s.label.includes("5000"), `label should not include account code: ${s.label}`);
      assert.ok(!s.fullLabel.includes("5000"), `fullLabel should not include account code: ${s.fullLabel}`);
    }
  }
  const rows = buildCashflowRowsFromJournal(
    [entry("1000", "4000", 3000, "2026-03-01"), entry("5000", "1000", 500, "2026-03-05")],
    "2026-03",
  );
  const maintOnly = summarizeCashflowPeriod(rows.slice(-1), ["maintenance"], "operating");
  assert.equal(maintOnly.visibleLabel, "Maintenance");
});

test("omits series with no nonzero bars in current period (eg maintenance $0)", () => {
  const journal = [
    entry("1000", "4000", 5000, "2026-02-01"),
    entry("5100", "1000", 900, "2026-02-05"),
    entry("1000", "4000", 5200, "2026-03-01"),
    entry("5100", "1000", 800, "2026-03-05"),
  ];
  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const ytd = sliceCashflowPeriod(rows, "Year to date", "2026-03");

  const available = activeSeriesForPeriod(ytd, "operating");
  assert.deepEqual(
    available.map((s) => s.key),
    ["noi", "otherOps"],
  );

  const visible = resolveVisibleKeys(
    defaultVisibleKeys("operating"),
    "operating",
    available.map((s) => s.key),
  );
  assert.deepEqual(visible, ["noi", "otherOps"]);

  const summary = summarizeCashflowPeriod(ytd, visible, "operating");
  assert.equal(summary.isFullStack, true);
  assert.equal(summary.visibleLabel, "Revenue");
  assert.deepEqual(summary.availableKeys, ["noi", "otherOps"]);
  assert.deepEqual(summary.activeKeys, ["noi", "otherOps"]);
});

test("preserves series with offsetting positive and negative bars even when period total is $0", () => {
  const journal = [
    entry("1000", "4000", 4000, "2026-02-01"),
    entry("5000", "1000", 500, "2026-02-05", { id: "m-off" }),
    entry("1000", "4000", 4000, "2026-03-01"),
    entry("1000", "5000", 500, "2026-03-05", { reversal_of: "m-off" }),
  ];
  const rows = buildCashflowRowsFromJournal(journal, "2026-03");
  const ytd = sliceCashflowPeriod(rows, "Year to date", "2026-03");

  const available = activeSeriesForPeriod(ytd, "operating");
  assert.deepEqual(
    available.map((s) => s.key),
    ["noi", "maintenance"],
  );
  const summary = summarizeCashflowPeriod(
    ytd,
    defaultVisibleKeys("operating"),
    "operating",
  );
  assert.equal(summary.totals.maintenance, 0);
  assert.ok(summary.availableKeys.includes("maintenance"));
});

test("preserves negative-only series and handles empty/all-zero periods safely", () => {
  const negOnlyJournal = [
    entry("1000", "5000", 300, "2026-03-02"), // negative maintenance refund only
  ];
  const negRows = buildCashflowRowsFromJournal(negOnlyJournal, "2026-03");
  const marOnly = sliceCashflowPeriod(negRows, "Month", "2026-03");
  assert.deepEqual(
    activeSeriesForPeriod(marOnly, "operating").map((s) => s.key),
    ["noi", "maintenance"],
  );

  // Empty / all-zero period
  const emptyRows = buildCashflowRowsFromJournal([], "2026-03");
  const emptyYtd = sliceCashflowPeriod(emptyRows, "Year to date", "2026-03");
  assert.deepEqual(activeSeriesForPeriod(emptyYtd, "operating"), []);
  assert.deepEqual(
    resolveVisibleKeys(defaultVisibleKeys("operating"), "operating", []),
    [],
  );
  const emptySummary = summarizeCashflowPeriod(emptyYtd, [], "operating");
  assert.equal(emptySummary.hasActivity, false);
  assert.equal(emptySummary.isFullStack, true);
  assert.deepEqual(emptySummary.availableKeys, []);
  const emptyChart = prepareChartRows(emptyRows, [], "operating", ["2026-03"]);
  assert.deepEqual(computeStackDomain(emptyChart), [0, 100]);
});

test("filter guard respects available series and preserves hidden preference across period changes", () => {
  const all = defaultVisibleKeys("operating");
  const available = ["noi", "otherOps"]; // maintenance is $0 in this period

  // Hiding otherOps leaves only noi visible
  const afterHide = toggleSeriesKey(all, "otherOps", all, available);
  assert.deepEqual(
    resolveVisibleKeys(afterHide, "operating", available),
    ["noi"],
  );

  // Guard prevents hiding the last available series (noi)
  const guardResult = toggleSeriesKey(afterHide, "noi", all, available);
  assert.deepEqual(
    resolveVisibleKeys(guardResult, "operating", available),
    ["noi"],
  );

  // Switching to a period where maintenance IS nonzero restores maintenance while keeping otherOps hidden
  const expandedAvailable = ["noi", "maintenance", "otherOps"];
  assert.deepEqual(
    resolveVisibleKeys(guardResult, "operating", expandedAvailable),
    ["noi", "maintenance"],
  );

  // Switching to a period where only otherOps is nonzero falls back to available instead of empty
  assert.deepEqual(
    resolveVisibleKeys(guardResult, "operating", ["otherOps"]),
    ["otherOps"],
  );
});

test("toggle after range fallback hides clicked series instead of isolating it", () => {
  const all = defaultVisibleKeys("operating");
  const onlyMaint = ["maintenance"];
  const noMaintAvailable = ["noi", "otherOps"];

  // Fallback displays both available series when selected series is absent in period
  assert.deepEqual(
    resolveVisibleKeys(onlyMaint, "operating", noMaintAvailable),
    ["noi", "otherOps"],
  );

  // Clicking otherOps while NOI + otherOps are displayed must HIDE otherOps, not isolate it
  const afterHideOther = toggleSeriesKey(
    onlyMaint,
    "otherOps",
    all,
    noMaintAvailable,
  );
  assert.deepEqual(
    resolveVisibleKeys(afterHideOther, "operating", noMaintAvailable),
    ["noi"],
  );

  // Returning to a period with maintenance keeps otherOps hidden and maintenance visible
  assert.deepEqual(
    resolveVisibleKeys(afterHideOther, "operating", all),
    ["noi", "maintenance"],
  );

  // Clicking otherOps again re-enables it
  const afterShowOther = toggleSeriesKey(
    afterHideOther,
    "otherOps",
    all,
    noMaintAvailable,
  );
  assert.deepEqual(
    resolveVisibleKeys(afterShowOther, "operating", noMaintAvailable),
    ["noi", "otherOps"],
  );

  // Fallback to a single available series stays locked and preserves prior selection
  const locked = toggleSeriesKey(onlyMaint, "otherOps", all, ["otherOps"]);
  assert.deepEqual(locked, onlyMaint);
  assert.deepEqual(resolveVisibleKeys(locked, "operating", ["otherOps"]), [
    "otherOps",
  ]);
});

test("preparing periodRows only avoids misstating older months with different active series", () => {
  const journal = [
    entry("1000", "4000", 5000, "2025-11-01"),
    entry("5000", "1000", 1200, "2025-11-05"), // older maintenance
    entry("5100", "1000", 300, "2025-11-08"),
    entry("1000", "4000", 5000, "2026-03-01"),
    entry("5100", "1000", 400, "2026-03-08"), // no maintenance in current month
  ];
  const history = buildCashflowRowsFromJournal(journal, "2026-03");
  const monthRows = sliceCashflowPeriod(history, "Month", "2026-03");
  const monthChart = prepareChartRows(
    monthRows,
    defaultVisibleKeys("operating"),
    "operating",
  );
  assert.equal(monthChart.length, 1);
  assert.equal(monthChart[0].key, "2026-03");
  assert.equal(monthChart[0].visibleSumCents, monthChart[0].incomeCents);

  // Full 12-month period includes older maintenance so November's bar sums to full revenue
  const twelveRows = sliceCashflowPeriod(history, "Last 12 months", "2026-03");
  const twelveChart = prepareChartRows(
    twelveRows,
    defaultVisibleKeys("operating"),
    "operating",
  );
  assert.equal(twelveChart.length, 12);
  const nov = twelveChart.find((r) => r.key === "2025-11");
  assert.equal(nov.maintenanceCents, 120000);
  assert.equal(nov.visibleSumCents, nov.incomeCents);
});
