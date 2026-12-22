import test from "node:test";
import assert from "node:assert/strict";
import { forecast } from "./finance.js";
import { debt } from "./investment.js";
import {
  scheduledLoanPaymentForMonth,
  applyProjectionDebt,
  projectionTableSchema,
  formatProjectionAnswer,
} from "./projectionDebt.js";

const fixedLoan = {
  property_id: 1,
  price: 250000,
  financing: "fixed",
  principal: 200000,
  rate: 6,
  months: 360,
  first_due: "2024-01-31",
};

test("scheduledLoanPaymentForMonth includes first and last payment including month-end", () => {
  const expected = debt(fixedLoan, "2024-01-30").monthly;
  assert.equal(expected, 1199.1);

  assert.equal(scheduledLoanPaymentForMonth(fixedLoan, "2023-12"), 0);
  assert.equal(scheduledLoanPaymentForMonth(fixedLoan, "2024-01"), expected);
  assert.equal(scheduledLoanPaymentForMonth(fixedLoan, "2024-02"), expected);
  assert.equal(scheduledLoanPaymentForMonth(fixedLoan, "2053-12"), expected);
  assert.equal(scheduledLoanPaymentForMonth(fixedLoan, "2054-01"), 0);

  // Single-payment loan on the 1st of the month
  const single = {
    ...fixedLoan,
    principal: 10000,
    rate: 0,
    months: 1,
    first_due: "2026-01-01",
  };
  assert.equal(scheduledLoanPaymentForMonth(single, "2025-12"), 0);
  assert.equal(scheduledLoanPaymentForMonth(single, "2026-01"), 10000);
  assert.equal(scheduledLoanPaymentForMonth(single, "2026-02"), 0);

  // Non-leap and leap month-end clamping on final payment
  const twoMonthNonLeap = {
    ...fixedLoan,
    principal: 2400,
    rate: 0,
    months: 2,
    first_due: "2025-01-31",
  };
  assert.equal(scheduledLoanPaymentForMonth(twoMonthNonLeap, "2025-01"), 1200);
  assert.equal(scheduledLoanPaymentForMonth(twoMonthNonLeap, "2025-02"), 1200);
  assert.equal(scheduledLoanPaymentForMonth(twoMonthNonLeap, "2025-03"), 0);
});

test("scheduledLoanPaymentForMonth accepts Go RFC3339 timestamp dates for first_due", () => {
  const goLoan = { ...fixedLoan, first_due: "2024-01-31T00:00:00Z" };
  assert.equal(scheduledLoanPaymentForMonth(goLoan, "2024-01"), 1199.1);
  assert.equal(scheduledLoanPaymentForMonth(goLoan, "2053-12"), 1199.1);
  assert.equal(scheduledLoanPaymentForMonth(goLoan, "2054-01"), 0);
});

test("unknown, cash, matured, and out-of-horizon loans produce no scheduled debt", () => {
  const baseRows = [
    { key: "2027-01", signed: 2000, renewal: 0, spent: 500, net: 1500 },
    { key: "2027-02", signed: 2000, renewal: 0, spent: 500, net: 1500 },
    { key: "2027-03", signed: 2000, renewal: 0, spent: 500, net: 1500 },
  ];
  const props = [
    { property_id: 1 },
    { property_id: 2 },
    { property_id: 3 },
    { property_id: 4 },
  ];
  const investments = [
    { property_id: 1, financing: "unknown" },
    { property_id: 2, financing: "cash" },
    {
      property_id: 3,
      financing: "fixed",
      principal: 50000,
      rate: 5,
      months: 12,
      first_due: "2026-01-01", // matured Dec 2026
    },
    {
      property_id: 4,
      financing: "fixed",
      principal: 50000,
      rate: 5,
      months: 12,
      first_due: "2027-04-01", // starts after 3M horizon
    },
  ];

  const res = applyProjectionDebt(baseRows, { props, investments, groups: [] });
  assert.equal(res.hasScheduledDebt, false);
  assert.equal(res.totals.debt, 0);
  assert.equal(res.totals.net, 4500);
  assert.equal(res.totals.afterDebt, 4500);
});

test("partial-period loans apply only in due months and exclude grouped unit legacy loans", () => {
  const baseRows = [
    { key: "2027-01", signed: 3000, renewal: 0, spent: 500, net: 2500 },
    { key: "2027-02", signed: 3000, renewal: 0, spent: 500, net: 2500 },
    { key: "2027-03", signed: 3000, renewal: 0, spent: 500, net: 2500 },
    { key: "2027-04", signed: 3000, renewal: 0, spent: 500, net: 2500 },
  ];
  const props = [{ property_id: 1 }, { property_id: 2 }];
  const investments = [
    {
      property_id: 1,
      financing: "fixed",
      principal: 2400,
      rate: 0,
      months: 2,
      first_due: "2027-02-15", // due Feb & Mar only
    },
    {
      property_id: 2,
      financing: "fixed",
      principal: 120000,
      rate: 6,
      months: 360,
      first_due: "2024-01-01", // grouped unit legacy loan — must be excluded
    },
  ];
  const groups = [{ property_id: 2, building: "Cypress Court", unit: "101" }];

  const portfolio = applyProjectionDebt(baseRows, {
    props,
    investments,
    groups,
  });
  assert.equal(portfolio.hasScheduledDebt, true);
  assert.deepEqual(
    portfolio.rows.map((r) => [r.key, r.debt, r.afterDebt]),
    [
      ["2027-01", 0, 2500],
      ["2027-02", 1200, 1300],
      ["2027-03", 1200, 1300],
      ["2027-04", 0, 2500],
    ],
  );
  assert.equal(portfolio.totals.net, 10000);
  assert.equal(portfolio.totals.debt, 2400);
  assert.equal(portfolio.totals.afterDebt, 7600);

  // Scoped to grouped unit 2 only => no scheduled debt
  const groupedOnly = applyProjectionDebt(baseRows, {
    props: [{ property_id: 2 }],
    investments,
    groups,
  });
  assert.equal(groupedOnly.hasScheduledDebt, false);
  assert.equal(groupedOnly.totals.debt, 0);
});

test("forecast plus applyProjectionDebt does not double count mortgage interest (6000)", () => {
  const ctx = {
    props: [{ property_id: 1 }],
    leases: [
      {
        property_id: 1,
        rent_amount: 2500,
        start_date: "2026-01-01",
        end_date: "2027-12-31",
      },
    ],
    payments: [
      {
        property_id: 1,
        payment_type: "Rent",
        payment_date: "2027-01-01",
        paid_on: null,
        amount: 2500,
      },
    ],
    expenses: [
      // Operating expense: $600 over 6 months -> $100/mo baseline
      { property_id: 1, account: "5000", amount: 600, incurred: "2026-11-10" },
      // Mortgage interest (6000): must be excluded from operating expenses so P&I is not double counted
      { property_id: 1, account: "6000", amount: 6000, incurred: "2026-11-10" },
    ],
  };
  const baseRows = forecast(ctx, "2026-12", { horizon: 1 });
  assert.equal(baseRows[0].spent, 100);
  assert.equal(baseRows[0].net, 2400);

  const res = applyProjectionDebt(baseRows, {
    props: ctx.props,
    investments: [fixedLoan],
    groups: [],
  });
  assert.equal(res.hasScheduledDebt, true);
  assert.equal(res.rows[0].debt, 1199.1);
  assert.equal(res.rows[0].afterDebt, 1200.9);
});

test("table schema and assistant answer omit debt when absent and stay free of before-debt boilerplate", () => {
  const noDebtSchema = projectionTableSchema(false);
  assert.deepEqual(noDebtSchema.columns, ["signed", "renewal", "spent", "net"]);
  assert.deepEqual(noDebtSchema.headings, [
    "Period",
    "Scheduled rent",
    "Renewal estimate",
    "Expenses",
    "Projected net",
  ]);

  const withDebtSchema = projectionTableSchema(true);
  assert.deepEqual(withDebtSchema.columns, [
    "signed",
    "renewal",
    "spent",
    "net",
    "debt",
    "afterDebt",
  ]);
  assert.deepEqual(withDebtSchema.headings, [
    "Period",
    "Scheduled rent",
    "Renewal estimate",
    "Expenses",
    "Operating net",
    "Scheduled debt",
    "Net cash",
  ]);

  const fmt = (n) =>
    (n < 0 ? "-$" : "$") +
    Math.abs(n).toLocaleString("en-US", {
      minimumFractionDigits: n % 1 ? 2 : 0,
      maximumFractionDigits: 2,
    });

  const ansNoDebt = formatProjectionAnswer({
    hasScheduledDebt: false,
    totals: { net: 4500, debt: 0, afterDebt: 4500 },
    span: "12 months",
    money: fmt,
  });
  assert.equal(ansNoDebt, "Projected operating net over 12 months: $4,500.");
  assert.equal(/before debt|debt-free|\$0/i.test(ansNoDebt), false);

  const ansWithDebt = formatProjectionAnswer({
    hasScheduledDebt: true,
    totals: { net: 4500, debt: 1200, afterDebt: 3300 },
    span: "next month",
    money: fmt,
  });
  assert.equal(
    ansWithDebt,
    "Projected net cash over next month: $3,300 ($4,500 operating net less $1,200 scheduled debt).",
  );
  assert.equal(/before debt/i.test(ansWithDebt), false);
});
