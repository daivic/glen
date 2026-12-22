import test from "node:test";
import assert from "node:assert/strict";
import {
  computeNetOccupancy,
  computeRentCollected,
  formatPercent,
  getPeriodKeys,
  overdueRentFilter,
} from "./overviewMetrics.js";

test("overdueRentFilter formats first..last period keys for single, YTD, and cross-year windows", () => {
  assert.equal(
    overdueRentFilter([{ key: "2026-12" }]),
    "Overdue rent:2026-12..2026-12",
  );
  assert.equal(
    overdueRentFilter(["2026-01", "2026-02", "2026-03"]),
    "Overdue rent:2026-01..2026-03",
  );
  assert.equal(
    overdueRentFilter(["2025-04", "2025-12", "2026-01", "2026-03"]),
    "Overdue rent:2025-04..2026-03",
  );
  assert.equal(overdueRentFilter([], "2026-12"), "Overdue rent:2026-12..2026-12");
  assert.equal(overdueRentFilter([]), "Overdue");
});

test("formatPercent trims trailing decimals up to two places and shows em-dash for null", () => {
  assert.equal(formatPercent(null), "—");
  assert.equal(formatPercent(undefined), "—");
  assert.equal(formatPercent(100), "100%");
  assert.equal(formatPercent(98.78), "98.78%");
  assert.equal(formatPercent(99.92), "99.92%");
  assert.equal(formatPercent(98.5), "98.5%");
  assert.equal(formatPercent(0), "0%");
});

test("computeNetOccupancy weights uneven months by unit_days rather than naive averaging", () => {
  const report = {
    selected: "2026-03",
    months: [
      // Feb: 280 unit-days, 28 vacant -> 90%
      { m: "2026-02-01", unit_days: 280, vacant_days: 28 },
      // Mar: 620 unit-days, 0 vacant -> 100%
      { m: "2026-03-01", unit_days: 620, vacant_days: 0 },
    ],
  };

  // Weighted: 100 * (900 - 28) / 900 = 96.8888... -> 96.89% (naive avg would be 95%)
  const res = computeNetOccupancy(report, ["2026-02", "2026-03"], "2026-03");
  assert.equal(res.status, "ready");
  assert.equal(res.unitDays, 900);
  assert.equal(res.vacantDays, 28);
  assert.equal(res.occupiedDays, 872);
  assert.equal(res.rate, 96.89);
  assert.equal(formatPercent(res.rate), "96.89%");
});

test("computeNetOccupancy handles zero-tracked months, empty history, loading, error, and stale reports without fake zero", () => {
  const mixed = {
    selected: "2026-03",
    months: [
      { m: "2026-01-01", unit_days: 0, vacant_days: 0 },
      { m: "2026-02-01", unit_days: 0, vacant_days: 0 },
      { m: "2026-03-01", unit_days: 310, vacant_days: 31 },
    ],
  };
  const mixedRes = computeNetOccupancy(
    mixed,
    ["2026-01", "2026-02", "2026-03"],
    "2026-03",
  );
  assert.equal(mixedRes.status, "ready");
  assert.equal(mixedRes.rate, 90);
  assert.equal(formatPercent(mixedRes.rate), "90%");

  const allZero = {
    selected: "2026-03",
    months: [
      { m: "2026-02-01", unit_days: 0, vacant_days: 0 },
      { m: "2026-03-01", unit_days: 0, vacant_days: 0 },
    ],
  };
  const zeroRes = computeNetOccupancy(allZero, ["2026-02", "2026-03"], "2026-03");
  assert.equal(zeroRes.status, "empty");
  assert.equal(zeroRes.rate, null);
  assert.equal(formatPercent(zeroRes.rate), "—");

  const loadingRes = computeNetOccupancy(null, ["2026-03"], "2026-03");
  assert.equal(loadingRes.status, "loading");
  assert.equal(loadingRes.rate, null);

  const errRes = computeNetOccupancy({ error: true }, ["2026-03"], "2026-03");
  assert.equal(errRes.status, "error");
  assert.equal(errRes.rate, null);

  const staleRes = computeNetOccupancy(mixed, ["2026-04"], "2026-04");
  assert.equal(staleRes.status, "loading");
  assert.equal(staleRes.rate, null);
});

test("computeNetOccupancy guards against false 100% when tiny vacancy exists and handles cross-year series", () => {
  const tinyVacancy = {
    selected: "2026-03",
    months: [
      { m: "2025-04-01", unit_days: 15000, vacant_days: 0 },
      { m: "2025-12-01", unit_days: 15000, vacant_days: 1 },
      { m: "2026-01-01", unit_days: 15000, vacant_days: 0 },
      { m: "2026-03-01", unit_days: 15000, vacant_days: 0 },
    ],
  };
  // 1 vacant day out of 60,000 -> 99.9983% would round to 100, must cap at 99.99
  const res = computeNetOccupancy(
    tinyVacancy,
    ["2025-04", "2025-12", "2026-01", "2026-03"],
    "2026-03",
  );
  assert.equal(res.rate, 99.99);
  assert.equal(formatPercent(res.rate), "99.99%");

  // Full occupancy returns exact 100%
  const full = computeNetOccupancy(tinyVacancy, ["2026-01", "2026-03"], "2026-03");
  assert.equal(full.rate, 100);
  assert.equal(formatPercent(full.rate), "100%");
});

test("computeRentCollected handles partial payments, agency, prepayments, and excludes pending checks from collected", () => {
  const charges = [
    // Partial resident payment: $1500 billed, $500 still due -> $1000 collected
    {
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-03-01",
      amount: 1500,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
      prepaid: 0,
      resident_paid: 1000,
      resident_due: 500,
    },
    // Agency + prepayment + pending check:
    // $2000 billed, $1200 assistance ($800 cleared, $400 pending check -> NOT collected),
    // $300 prepaid + $500 resident_paid -> resident_due = 0.
    // Remaining overdue = $400 agency due; collected = $1600.
    {
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-03-01",
      amount: 2000,
      assistance: 1200,
      agency_paid: 800,
      pending_check: 400,
      prepaid: 300,
      resident_paid: 500,
      resident_due: 0,
    },
  ];

  const res = computeRentCollected(charges, ["2026-03"], "2026-03-15");
  assert.equal(res.billedCents, 350000);
  assert.equal(res.overdueCents, 90000);
  assert.equal(res.collectedCents, 260000);
  assert.equal(res.overdue, 900);
  // 2600 / 3500 = 74.2857... -> 74.29%
  assert.equal(res.rate, 74.29);
  assert.equal(formatPercent(res.rate), "74.29%");
  assert.equal(res.chargeCount, 2);
  assert.equal(res.overdueCount, 2);
});

test("computeRentCollected excludes due-today, future, non-rent, and cancelled charges", () => {
  const charges = [
    // Included: strictly before today
    {
      payment_type: "Rent",
      payment_status: "PAID",
      payment_date: "2026-03-01",
      amount: 1200,
      assistance: 0,
      agency_paid: 0,
      resident_due: 0,
    },
    // Excluded: due today
    {
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-03-15",
      amount: 1200,
      assistance: 0,
      agency_paid: 0,
      resident_due: 1200,
    },
    // Excluded: future due date in same month
    {
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-03-25",
      amount: 1200,
      assistance: 0,
      agency_paid: 0,
      resident_due: 1200,
    },
    // Excluded: non-rent (Deposit)
    {
      payment_type: "Deposit",
      payment_status: "PENDING",
      payment_date: "2026-03-01",
      amount: 2000,
      assistance: 0,
      agency_paid: 0,
      resident_due: 2000,
    },
    // Excluded: cancelled rent charge
    {
      payment_type: "Rent",
      payment_status: "CANCELLED",
      payment_date: "2026-03-01",
      amount: 1500,
      assistance: 0,
      agency_paid: 0,
      resident_due: 1500,
    },
  ];

  const res = computeRentCollected(charges, ["2026-03"], "2026-03-15");
  assert.equal(res.billedCents, 120000);
  assert.equal(res.overdueCents, 0);
  assert.equal(res.rate, 100);
  assert.equal(res.chargeCount, 1);
});

test("computeRentCollected guards no denominator, tiny overdue rounding, exact cents, and cross-year windows", () => {
  // No denominator when only due-today or empty
  const noneRes = computeRentCollected(
    [
      {
        payment_type: "Rent",
        payment_status: "PENDING",
        payment_date: "2026-03-15",
        amount: 1500,
        resident_due: 1500,
      },
    ],
    ["2026-03"],
    "2026-03-15",
  );
  assert.equal(noneRes.rate, null);
  assert.equal(noneRes.billedCents, 0);
  assert.equal(formatPercent(noneRes.rate), "—");

  // Tiny overdue ($0.01 on $100,000) must not round to 100%
  const tinyRes = computeRentCollected(
    [
      {
        payment_type: "Rent",
        payment_status: "PENDING",
        payment_date: "2026-02-01",
        amount: 100000,
        assistance: 0,
        agency_paid: 0,
        resident_due: 0.01,
      },
    ],
    ["2026-02"],
    "2026-03-15",
  );
  assert.equal(tinyRes.overdueCents, 1);
  assert.equal(tinyRes.rate, 99.99);

  // Cross-year Last 12 months with fractional cents
  const crossYearKeys = getPeriodKeys([
    { key: "2025-04" },
    { key: "2025-12" },
    { key: "2026-01" },
    { key: "2026-03" },
  ]);
  const crossYearCharges = [
    {
      payment_type: "Rent",
      payment_status: "PAID",
      payment_date: "2025-04-01",
      amount: 1000.1,
      resident_due: 0,
    },
    {
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2025-12-01",
      amount: 1000.2,
      assistance: 500.1,
      agency_paid: 500.1,
      resident_due: 250.05,
    },
    {
      payment_type: "Rent",
      payment_status: "PAID",
      payment_date: "2026-01-01",
      amount: 1000.3,
      prepaid: 1000.3,
      resident_due: 0,
    },
    // Outside window (2025-03) -> excluded
    {
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2025-03-01",
      amount: 5000,
      resident_due: 5000,
    },
  ];
  const crossRes = computeRentCollected(
    crossYearCharges,
    crossYearKeys,
    "2026-03-15",
  );
  assert.equal(crossRes.billedCents, 300060);
  assert.equal(crossRes.overdueCents, 25005);
  assert.equal(crossRes.collectedCents, 275055);
  assert.equal(crossRes.overdue, 250.05);
  assert.equal(crossRes.rate, 91.67);
  assert.equal(
    overdueRentFilter(crossYearKeys),
    "Overdue rent:2025-04..2026-03",
  );
});
