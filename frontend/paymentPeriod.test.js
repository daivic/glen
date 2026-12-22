import test from "node:test";
import assert from "node:assert/strict";
import { buildPaymentSegments, filterPaymentRows } from "./collectionsChart.js";
import {
  chargeDueBalance,
  formatPeriodRangeLabel,
  isCancelledCharge,
  isMonthPeriod,
  isOverdueRentRangeDrill,
  isPeriodRange,
  matchesOverdueRentRange,
  matchesPeriod,
  monthInputValue,
  parsePeriodRange,
} from "./paymentPeriod.js";

test("parsePeriodRange and isPeriodRange validate inclusive YYYY-MM..YYYY-MM ranges", () => {
  assert.deepEqual(parsePeriodRange("2026-01..2026-12"), {
    start: "2026-01",
    end: "2026-12",
  });
  assert.deepEqual(parsePeriodRange("2026-12..2026-12"), {
    start: "2026-12",
    end: "2026-12",
  });
  assert.equal(isPeriodRange("2026-01..2026-12"), true);
  assert.equal(isPeriodRange("2026-12..2026-01"), false);
  assert.equal(isPeriodRange("2026-12"), false);
  assert.equal(isPeriodRange("All dates"), false);
  assert.equal(isPeriodRange("2026-13..2026-12"), false);
  assert.equal(isMonthPeriod("2026-12"), true);
  assert.equal(isMonthPeriod("2026-01..2026-12"), false);
  assert.equal(isMonthPeriod("All dates"), false);
});

test("monthInputValue never leaks range or invalid period strings into month input", () => {
  assert.equal(monthInputValue("2026-12"), "2026-12");
  assert.equal(monthInputValue("All dates"), "");
  assert.equal(monthInputValue("2026-01..2026-12"), "");
  assert.equal(monthInputValue("not-a-month"), "");
  assert.equal(monthInputValue(""), "");
});

test("formatPeriodRangeLabel formats same-year, cross-year, and single-month ranges", () => {
  assert.equal(formatPeriodRangeLabel("2026-01..2026-12"), "Jan – Dec 2026");
  assert.equal(
    formatPeriodRangeLabel("2025-11..2026-02"),
    "Nov 2025 – Feb 2026",
  );
  assert.equal(formatPeriodRangeLabel("2026-12..2026-12"), "Dec 2026");
  assert.equal(formatPeriodRangeLabel("All dates"), "");
});

test("matchesPeriod handles All dates, single month, and inclusive month ranges", () => {
  assert.equal(matchesPeriod("2025-05-01", "All dates"), true);
  assert.equal(matchesPeriod("2026-06-01", "2026-06"), true);
  assert.equal(matchesPeriod("2026-07-01", "2026-06"), false);

  assert.equal(matchesPeriod("2026-01-01", "2026-01..2026-12"), true);
  assert.equal(matchesPeriod("2026-06-15", "2026-01..2026-12"), true);
  assert.equal(matchesPeriod("2026-12-31", "2026-01..2026-12"), true);
  assert.equal(matchesPeriod("2025-12-31", "2026-01..2026-12"), false);
  assert.equal(matchesPeriod("2027-01-01", "2026-01..2026-12"), false);
});

test("isOverdueRentRangeDrill activates only for host + rentOnly + Overdue + ranged period", () => {
  assert.equal(
    isOverdueRentRangeDrill({
      host: true,
      rentOnly: true,
      filter: "Overdue",
      period: "2026-01..2026-12",
    }),
    true,
  );
  assert.equal(
    isOverdueRentRangeDrill({
      host: true,
      rentOnly: false,
      filter: "Overdue",
      period: "2026-01..2026-12",
    }),
    false,
  );
  assert.equal(
    isOverdueRentRangeDrill({
      host: true,
      rentOnly: true,
      filter: "Overdue",
      period: "2026-12",
    }),
    false,
  );
  assert.equal(
    isOverdueRentRangeDrill({
      host: true,
      rentOnly: true,
      filter: "Overdue",
      period: "All dates",
    }),
    false,
  );
  assert.equal(
    isOverdueRentRangeDrill({
      host: true,
      rentOnly: true,
      filter: "All",
      period: "2026-01..2026-12",
    }),
    false,
  );
});

test("matchesOverdueRentRange includes resident, agency-only, pending, and partial overdue rent; excludes due-today, paid, cancelled, non-rent, and out-of-range", () => {
  const asOf = "2026-12-22";
  const period = "2026-01..2026-12";
  const opts = { period, asOf, host: true };

  const charges = [
    // Resident-only overdue in range -> INCLUDE ($400 due)
    {
      payment_id: "res-overdue",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-10-01",
      amount: 1200,
      resident_paid: 800,
      resident_due: 400,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
    },
    // Agency-only overdue with pending check -> INCLUDE ($1000 agency due incl pending)
    {
      payment_id: "agency-pending-overdue",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-11-01",
      amount: 1500,
      resident_paid: 500,
      resident_due: 0,
      assistance: 1000,
      agency_paid: 0,
      pending_check: 1000,
    },
    // Partial resident + partial agency overdue -> INCLUDE ($200 resident + $600 agency = $800)
    {
      payment_id: "partial-both-overdue",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-01",
      amount: 1500,
      resident_paid: 300,
      resident_due: 200,
      assistance: 1000,
      agency_paid: 400,
      pending_check: 250,
    },
    // Current-month rent due TODAY (payment_date === asOf) -> EXCLUDE (strictly < today)
    {
      payment_id: "due-today",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-22",
      amount: 1400,
      resident_paid: 0,
      resident_due: 1400,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
    },
    // Future rent in range -> EXCLUDE
    {
      payment_id: "future-in-range",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-28",
      amount: 1400,
      resident_paid: 0,
      resident_due: 1400,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
    },
    // Cancelled overdue rent -> EXCLUDE
    {
      payment_id: "cancelled-rent",
      payment_type: "Rent",
      payment_status: "CANCELLED",
      payment_date: "2026-09-01",
      amount: 1200,
      resident_paid: 0,
      resident_due: 1200,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
    },
    // Non-rent overdue -> EXCLUDE
    {
      payment_id: "deposit-overdue",
      payment_type: "Deposit",
      payment_status: "PENDING",
      payment_date: "2026-09-01",
      amount: 1000,
      resident_paid: 0,
      resident_due: 1000,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
    },
    // Fully paid past-due rent -> EXCLUDE
    {
      payment_id: "paid-rent",
      payment_type: "Rent",
      payment_status: "PAID",
      payment_date: "2026-08-01",
      amount: 1500,
      resident_paid: 500,
      resident_due: 0,
      assistance: 1000,
      agency_paid: 1000,
      pending_check: 0,
    },
    // Overdue rent outside range -> EXCLUDE
    {
      payment_id: "prior-year-overdue",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2025-12-01",
      amount: 1100,
      resident_paid: 0,
      resident_due: 1100,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
    },
  ];

  const matched = charges.filter((c) => matchesOverdueRentRange(c, opts));
  assert.deepEqual(
    matched.map((c) => c.payment_id),
    ["res-overdue", "agency-pending-overdue", "partial-both-overdue"],
  );
  assert.equal(isCancelledCharge(charges[5]), true);

  // Verify outstanding breakdown equals matching outstanding total ($400 + $1000 + $800 = $2200),
  // NOT partially paid billed total ($1200 + $1500 + $1500 = $4200).
  const totalOutstanding = matched.reduce(
    (acc, c) => acc + chargeDueBalance(c, { host: true }),
    0,
  );
  assert.equal(totalOutstanding, 2200);

  const breakdown = buildPaymentSegments(matched, { host: true, aging: true });
  assert.equal(breakdown.headlineLabel, "Total outstanding");
  assert.equal(breakdown.headlineValue, 2200);
  assert.equal(breakdown.totalValue, 2200);
  assert.deepEqual(
    breakdown.segments.map((s) => [s.key, s.amount, s.pending ?? 0]),
    [
      ["resident_due", 600, 0],
      ["agency_due", 1600, 1250],
    ],
  );
  assert.deepEqual(
    filterPaymentRows(matched, "agency_due").map((c) => c.payment_id),
    ["agency-pending-overdue", "partial-both-overdue"],
  );
  assert.deepEqual(
    filterPaymentRows(matched, "resident_due").map((c) => c.payment_id),
    ["res-overdue", "partial-both-overdue"],
  );
});
