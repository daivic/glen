import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_OVERVIEW_PERIOD,
  OVERVIEW_PERIODS,
  formatOverviewMonthButton,
  normalizeOverviewPeriod,
  parsePaymentsOverdueRentDrill,
  resolveOverviewSelected,
  resolveOverviewOverduePaymentsDrill,
} from "./overviewPeriodModel.js";

test("overview period constants match the Overview contract", () => {
  assert.equal(DEFAULT_OVERVIEW_PERIOD, "Month");
  assert.deepEqual(OVERVIEW_PERIODS, ["Month", "Year to date", "Last 12 months"]);
  assert.equal(normalizeOverviewPeriod("Month"), "Month");
  assert.equal(normalizeOverviewPeriod("Year to date"), "Year to date");
  assert.equal(normalizeOverviewPeriod("Last 12 months"), "Last 12 months");
  assert.equal(normalizeOverviewPeriod("Unknown"), "Month");
});

test("resolveOverviewSelected uses pickedMonth for Month and currentMonth for YTD / 12 months", () => {
  assert.equal(
    resolveOverviewSelected({
      period: "Month",
      pickedMonth: "2026-12",
      currentMonth: "2026-12",
    }),
    "2026-12",
  );
  assert.equal(
    resolveOverviewSelected({
      period: "Month",
      pickedMonth: "2026-03",
      currentMonth: "2026-12",
    }),
    "2026-03",
  );
  // YTD and 12 months always anchor on current business month, not stale historical month
  assert.equal(
    resolveOverviewSelected({
      period: "Year to date",
      pickedMonth: "2026-03",
      currentMonth: "2026-12",
    }),
    "2026-12",
  );
  assert.equal(
    resolveOverviewSelected({
      period: "Last 12 months",
      pickedMonth: "2025-11",
      currentMonth: "2026-12",
    }),
    "2026-12",
  );
  // Switching back to Month recalls previously picked month
  assert.equal(
    resolveOverviewSelected({
      period: "Month",
      pickedMonth: "2025-11",
      currentMonth: "2026-12",
    }),
    "2025-11",
  );
  // Invalid pickedMonth falls back to currentMonth
  assert.equal(
    resolveOverviewSelected({
      period: "Month",
      pickedMonth: "",
      currentMonth: "2026-12",
    }),
    "2026-12",
  );
});

test("formatOverviewMonthButton shows Month for current, short month for same year, and month+year for other years", () => {
  assert.deepEqual(
    formatOverviewMonthButton({
      pickedMonth: "2026-12",
      currentMonth: "2026-12",
    }),
    {
      label: "Month",
      ariaLabel: "Month, December 2026",
      isCurrent: true,
    },
  );

  assert.deepEqual(
    formatOverviewMonthButton({
      pickedMonth: "2026-03",
      currentMonth: "2026-12",
    }),
    {
      label: "Mar",
      ariaLabel: "March 2026",
      isCurrent: false,
    },
  );

  assert.deepEqual(
    formatOverviewMonthButton({
      pickedMonth: "2025-11",
      currentMonth: "2026-12",
    }),
    {
      label: "Nov 2025",
      ariaLabel: "November 2025",
      isCurrent: false,
    },
  );

  // Selecting current month again restores "Month"
  assert.equal(
    formatOverviewMonthButton({
      pickedMonth: "2026-12",
      currentMonth: "2026-12",
    }).label,
    "Month",
  );
});

test("parsePaymentsOverdueRentDrill parses valid range drills and rejects invalid or reversed ranges", () => {
  assert.deepEqual(parsePaymentsOverdueRentDrill("Overdue rent:2026-01..2026-12"), {
    rentOnly: true,
    period: "2026-01..2026-12",
    filter: "Overdue",
  });
  assert.deepEqual(parsePaymentsOverdueRentDrill("Overdue rent:2025-07..2026-06"), {
    rentOnly: true,
    period: "2025-07..2026-06",
    filter: "Overdue",
  });
  assert.deepEqual(parsePaymentsOverdueRentDrill("Overdue rent:2026-03..2026-03"), {
    rentOnly: true,
    period: "2026-03..2026-03",
    filter: "Overdue",
  });
  assert.equal(parsePaymentsOverdueRentDrill("Overdue rent:2026-12..2026-01"), null);
  assert.equal(parsePaymentsOverdueRentDrill("Overdue rent:2026-05..2026-04"), null);
  assert.equal(parsePaymentsOverdueRentDrill("Overdue"), null);
  assert.equal(parsePaymentsOverdueRentDrill("Overdue rent:2026-13..2026-12"), null);
  assert.equal(parsePaymentsOverdueRentDrill("Overdue rent:invalid"), null);
  assert.equal(parsePaymentsOverdueRentDrill(null), null);
});

test("resolveOverviewOverduePaymentsDrill routes only host Overview -> Payments valid overdue range drills", () => {
  assert.deepEqual(
    resolveOverviewOverduePaymentsDrill({
      host: true,
      fromPage: "Overview",
      targetPage: "Payments",
      filterArg: "Overdue rent:2026-01..2026-12",
    }),
    {
      rentOnly: true,
      period: "2026-01..2026-12",
      filter: "Overdue",
    },
  );

  // Reversed range does not route
  assert.equal(
    resolveOverviewOverduePaymentsDrill({
      host: true,
      fromPage: "Overview",
      targetPage: "Payments",
      filterArg: "Overdue rent:2026-12..2026-01",
    }),
    null,
  );

  // Non-host, non-Overview, or non-Payments navigation is left untouched
  assert.equal(
    resolveOverviewOverduePaymentsDrill({
      host: false,
      fromPage: "Overview",
      targetPage: "Payments",
      filterArg: "Overdue rent:2026-01..2026-12",
    }),
    null,
  );
  assert.equal(
    resolveOverviewOverduePaymentsDrill({
      host: true,
      fromPage: "Properties",
      targetPage: "Payments",
      filterArg: "Overdue rent:2026-01..2026-12",
    }),
    null,
  );
  assert.equal(
    resolveOverviewOverduePaymentsDrill({
      host: true,
      fromPage: "Overview",
      targetPage: "Maintenance",
      filterArg: "Overdue rent:2026-01..2026-12",
    }),
    null,
  );

  // Unrelated Payments filters fall through to existing navigation defaults
  for (const filterArg of ["Overdue", "Due month", "Paid", "Unpaid", "All"]) {
    assert.equal(
      resolveOverviewOverduePaymentsDrill({
        host: true,
        fromPage: "Overview",
        targetPage: "Payments",
        filterArg,
      }),
      null,
    );
  }
});
