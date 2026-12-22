import test from "node:test";
import assert from "node:assert/strict";
import { residentStatement } from "./residentStatement.js";
const bill = (day, due, extra = {}) => ({
  lease_id: 1,
  payment_date: `2026-12-${day}`,
  resident_due: due,
  payment_status: "PENDING",
  ...extra,
});
const summary = (rows) => residentStatement(rows, 1, "2026-12-10");
test("current balance excludes future, assistance and other leases; groups next charges", () => {
  const s = summary([
    bill(15, 4),
    bill(10, 0.1, { amount: 1200 }),
    bill("01", 0.2),
    bill(15, 5),
    bill(16, 7),
    bill("02", 90, { lease_id: 2 }),
  ]);
  assert.equal(s.balance, 0.3);
  assert.equal(s.upcoming.length, 2);
  assert.equal(s.payable.payment_date, "2026-12-01");
});
test("processing stays in balance but cannot be paid twice", () => {
  const s = summary([
    bill("01", 500, { payment_status: "CHECKOUT", ach_state: "processing" }),
  ]);
  assert.equal(s.balance, 500);
  assert.equal(s.payable, undefined);
});
test("paid resident sees receipt and no invented next bill", () => {
  const paid = bill("01", 0, { resident_paid: 900 });
  assert.equal(summary([paid]).receipt, paid);
  assert.equal(summary([paid]).next, undefined);
  assert.equal(summary([]).balance, 0);
});
