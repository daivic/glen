import test from "node:test";
import assert from "node:assert/strict";
import {
  cashFlowAnswer,
  cashHistory,
  chartTicks,
  formatAxisCurrency,
  externalLiveLabel,
  inListingsQueue,
  leaseTradeoff,
  listingAlert,
  uniformCheckedDate,
} from "./owner.js";
test("cash bridge excludes deposits and loan proceeds, counts interest once and reverses principal", () => {
  const entry = (debit, credit, amount) => ({
    debit,
    credit,
    amount,
    posted: "2026-01-05",
  });
  const rows = cashHistory(
    [
      entry("1000", "4000", 1200),
      entry("1000", "2100", 500),
      entry("1000", "2300", 90000),
      entry("5000", "1000", 100),
      entry("6000", "1000", 250),
      { ...entry("2300", "1000", 320), id: "p" },
      { ...entry("1000", "2300", 320), posted: "2026-02-01", reversal_of: "p" },
    ],
    "2026-02",
  );
  assert.equal(rows.at(-2).net, 1100);
  assert.equal(rows.at(-2).cash, 530);
  assert.equal(rows.at(-1).cash, 320);
});
test("compares equal time windows", () => {
  assert.equal(leaseTradeoff(1000, 950, 0), -600);
  assert.equal(leaseTradeoff(1000, 950, 30), 386.3);
});

import { forecast } from "./finance.js";
test("forecast is before debt", () => {
  const rows = forecast(
    {
      expenses: [{ account: "6000", amount: 600, incurred: "2026-06-01" }],
      props: [],
      payments: [],
    },
    "2026-07",
  );
  assert.equal(rows[0].spent, 0);
});

test("mobile chart ticks stay evenly spaced and end on the latest month", () => {
  const history = cashHistory([], "2026-12");
  assert.equal(chartTicks(history, false).length, 12);
  assert.deepEqual(chartTicks(history, true), [
    "2026-02",
    "2026-04",
    "2026-06",
    "2026-08",
    "2026-10",
    "2026-12",
  ]);
});

test("listings default queue includes open units and live-ad exceptions only", () => {
  const vacant = { occupied: false, booked: false };
  const bookedVacant = { occupied: false, booked: true };
  const occupiedClean = { occupied: true, booked: true };
  assert.equal(inListingsQueue(vacant, []), true);
  assert.equal(inListingsQueue(bookedVacant, []), true);
  assert.equal(inListingsQueue(occupiedClean, []), false);
  assert.equal(
    inListingsQueue(occupiedClean, [{ status: "Paused", stale: false }]),
    false,
  );
  assert.equal(
    listingAlert(occupiedClean, { status: "Live", stale: false }),
    "Withdraw",
  );
  assert.equal(
    inListingsQueue(occupiedClean, [{ status: "Live", stale: false }]),
    true,
  );
  assert.equal(
    listingAlert(vacant, { status: "Live", stale: true }),
    "Update",
  );
});

test("uniformCheckedDate requires every channel to share a non-empty checked date", () => {
  assert.equal(uniformCheckedDate([]), null);
  assert.equal(uniformCheckedDate([{ checked: "2026-12-22" }]), "2026-12-22");
  assert.equal(
    uniformCheckedDate([{ checked: "2026-12-22" }, { checked: "2026-12-22" }]),
    "2026-12-22",
  );
  assert.equal(
    uniformCheckedDate([{ checked: "2026-12-22" }, { checked: "2026-12-20" }]),
    null,
  );
  assert.equal(
    uniformCheckedDate([{ checked: "2026-12-22" }, { checked: "" }]),
    null,
  );
  assert.equal(
    uniformCheckedDate([{ checked: "2026-12-22" }, {}]),
    null,
  );
  assert.equal(externalLiveLabel(0), "0 external ads live");
  assert.equal(externalLiveLabel(1), "1 external ad live");
  assert.equal(externalLiveLabel(3), "3 external ads live");
});

test("formatAxisCurrency formats zero without k suffix and compacts thousands cleanly", () => {
  assert.equal(formatAxisCurrency(0), "$0");
  assert.equal(formatAxisCurrency(500), "$500");
  assert.equal(formatAxisCurrency(4500), "$4.5k");
  assert.equal(formatAxisCurrency(18000), "$18k");
  assert.equal(formatAxisCurrency(-4500), "-$4.5k");
  assert.equal(formatAxisCurrency(1250000), "$1.3M");
});

test("cashFlowAnswer answers recorded NOI, revenue and after-debt across periods with renter isolation", () => {
  const journal = [
    { id: "1", debit: "1000", credit: "4000", amount: 5000, posted: "2025-11-10" },
    { id: "2", debit: "1000", credit: "4000", amount: 3000, posted: "2026-01-10" },
    { id: "3", debit: "5000", credit: "1000", amount: 600, posted: "2026-01-15" },
    { id: "4", debit: "1000", credit: "4000", amount: 4000, posted: "2026-02-10" },
    { id: "5", debit: "5000", credit: "1000", amount: 400, posted: "2026-02-15" },
  ];
  const ytd = cashFlowAnswer("What is my net operating income this year?", {
    host: true,
    journal,
    end: "2026-02",
  });
  assert.equal(ytd.page, "Overview");
  assert.match(ytd.body, /year to date \(Jan 2026 – Feb 2026\)/);
  assert.match(ytd.body, /\$6,000/);

  const t12 = cashFlowAnswer("What is my revenue over the last 12 months?", {
    host: true,
    journal,
    end: "2026-02",
  });
  assert.match(t12.body, /last 12 months \(Mar 2025 – Feb 2026\)/);
  assert.match(t12.body, /\$12,000/);

  const lastMonth = cashFlowAnswer("What was my NOI last month?", {
    host: true,
    journal,
    end: "2026-02",
  });
  assert.match(lastMonth.body, /last month \(Jan 2026\)/);
  assert.match(lastMonth.body, /\$2,400/);

  const thisMonth = cashFlowAnswer("What is my NOI this month?", {
    host: true,
    journal,
    end: "2026-02",
  });
  assert.match(thisMonth.body, /this month \(Feb 2026\)/);
  assert.match(thisMonth.body, /\$3,600/);

  const noDebt = cashFlowAnswer("What is my cash flow after debt service this year?", {
    host: true,
    journal,
    end: "2026-02",
    scope: "Cypress Court",
  });
  assert.match(noDebt.body, /^Cypress Court · /);
  assert.match(noDebt.body, /No loan payments are recorded/);
  assert.match(noDebt.body, /\$6,000/);

  const withDebt = cashFlowAnswer("What is my cash flow after debt service this year?", {
    host: true,
    journal: [
      ...journal,
      { id: "6", debit: "6000", credit: "1000", amount: 500, posted: "2026-02-20" },
      { id: "7", debit: "2300", credit: "1000", amount: 700, posted: "2026-02-20" },
    ],
    end: "2026-02",
  });
  assert.match(withDebt.body, /Cash flow after debt service/);
  assert.match(withDebt.body, /\$4,800/);
  assert.match(withDebt.body, /\$1,200 in recorded loan payments/);
  assert.doesNotMatch(noDebt.body, /not separately reduced/i);
  for (const reply of [ytd, t12, lastMonth, thisMonth, noDebt, withDebt]) {
    assert.doesNotMatch(reply.body, /Posted Books cash entries only/i);
  }

  // Renter isolation and non-cash-flow exclusions
  assert.equal(cashFlowAnswer("What is my net operating income this year?", { host: false, journal, end: "2026-02" }), null);
  assert.equal(cashFlowAnswer("Forecast my net income next 12 months", { host: true, journal, end: "2026-02" }), null);
  assert.equal(cashFlowAnswer("What is my complex valuation cap rate?", { host: true, journal, end: "2026-02" }), null);
  assert.equal(cashFlowAnswer("What bills are overdue?", { host: true, journal, end: "2026-02" }), null);
});
