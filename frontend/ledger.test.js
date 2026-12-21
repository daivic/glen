import { test } from "node:test";
import assert from "node:assert/strict";
import { balances, periodEnd } from "./ledger.js";
const chart = ["Asset", "Liability", "Equity", "Income", "Expense"].map(
  (c, i) => ({ code: String(i), class: c }),
);
const entry = (debit, credit, amount) => ({ debit, credit, amount });
test("deposit receipts and external refunds remain liabilities and do not change income", () => {
  const b = balances(chart, [entry("0", "1", 2400), entry("1", "0", 2100.01)]);
  assert.equal(b.assets, 299.99);
  assert.equal(b.right, 299.99);
  assert.equal(b.profit, 0);
});
test("opening balances, loan principal, expenses and returns tie to cash", () => {
  const b = balances(chart, [
    entry("0", "2", 10000),
    entry("0", "1", 5000),
    entry("1", "0", 500),
    entry("0", "3", 1200.35),
    entry("3", "0", 100),
    entry("4", "0", 200.12),
  ]);
  assert.equal(b.assets, 15400.23);
  assert.equal(b.profit, 900.23);
  assert.equal(b.right, b.assets);
  assert.equal(b.credits, b.debits);
});
test("invalid account cannot silently disappear", () =>
  assert.throws(() => balances(chart, [entry("0", "9", 1)])));
test("end of February follows calendar year", () => {
  assert.equal(periodEnd("2024-02"), "2024-02-29");
  assert.equal(periodEnd("2025-02"), "2025-02-28");
});
