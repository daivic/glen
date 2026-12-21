import test from "node:test";
import assert from "node:assert/strict";
import { parseFields } from "./parseFields.js";

test("prioritizes the invoice balance over line items and subtotals", () => {
  const { amount, date } = parseFields(
    "Amount: 300\nSubtotal: $1000\nTax: 50\nTotal due: $1,050.00\nInvoice date: 2/25/2026",
  );
  assert.equal(amount, "1050.00");
  assert.equal(date, "2026-02-25");
  assert.equal(parseFields("Subtotal $500\nTotal $545").amount, "545");
  assert.equal(parseFields("Sub-total: $500").amount, undefined);
  assert.equal(parseFields("Sub total: $500").amount, undefined);
});

test("handles lease values and rejects impossible dates", () => {
  const fields = parseFields(
    "Rent amount: $2,500\nDeposit is $800.50\nLease start date: 2026-03-01\nEnd: 02/30/2027",
  );
  assert.equal(fields.amount, undefined);
  assert.equal(fields.rent, "2500");
  assert.equal(fields.deposit, "800.50");
  assert.equal(fields.start, "2026-03-01");
  assert.equal(fields.end, undefined);
});
test("invoice reference and deadline are separate from issue date", () => {
  const f = parseFields(
    "Invoice # BAY-41\nInvoice date 1/3/2026\nDue date 2/03/2026\nBalance due $230.55",
  );
  assert.equal(f.invoice, "BAY-41");
  assert.equal(f.due, "2026-02-03");
  assert.equal(f.date, "2026-01-03");
  assert.equal(f.amount, "230.55");
});
