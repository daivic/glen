import test from "node:test";
import assert from "node:assert/strict";
import { position, debt } from "./investment.js";
const record = {
  price: 250000,
  financing: "fixed",
  principal: 200000,
  rate: 6,
  months: 360,
  first_due: "2024-01-31",
  history: [{ amount: 280000, valued: "2024-02-20" }],
};
test("scheduled payments cap at month end and stop at maturity", () => {
  assert.deepEqual(debt(record, "2024-01-30"), {
    balance: 200000,
    paid: 0,
    monthly: 1199.1,
  });
  assert.equal(debt(record, "2024-02-28").balance, 199800.9);
  assert.equal(debt(record, "2024-02-29").balance, 199600.8);
  assert.equal(debt(record, "2053-12-31").balance, 0);
});
test("equity separates appreciation from debt reduction", () => {
  const a = position(record, "2024-02-28");
  assert.equal(a.change, 30000);
  assert.equal(a.equity, 80199.1);
  assert.equal(position(record, "2024-01-01").change, null);
  assert.equal(
    position({ ...record, financing: "unknown" }, "2024-02-28").equity,
    null,
  );
  assert.equal(
    position({ ...record, financing: "cash" }, "2024-02-28").equity,
    280000,
  );
  assert.equal(
    debt({ ...record, rate: 0, months: 10 }, "2024-01-31").balance,
    180000,
  );
});
