import test from "node:test";
import assert from "node:assert/strict";
import { rentAging } from "./aging.js";
test("rent aging uses original due dates and counts pending checks within agency balances", () => {
  const day = "2026-05-01";
  const charges = [-1, 0, 1, 30, 31, 60, 61, 90, 91, 150].map((d) => ({
    payment_date: new Date(Date.parse(day) - 86400000 * d)
      .toISOString()
      .slice(0, 10),
    payment_type: "Rent",
    resident_due: 10.15,
    assistance: 110.2,
    agency_paid: 10.1,
    pending_check: 80,
  }));
  const amounts = rentAging(
    [...charges, { ...charges[3], payment_type: "Deposit" }],
    day,
  );
  assert.equal(amounts.length, 4);
  for (const b of amounts) {
    assert.equal(b.resident, 20.3);
    assert.equal(b.agency, 200.2);
    assert.equal(b.pending, 160);
  }
});
