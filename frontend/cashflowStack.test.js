import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCashflowRowsFromJournal,
  computeStackDomain,
  defaultVisibleKeys,
  prepareChartRows,
  resetSeriesKeys,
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
