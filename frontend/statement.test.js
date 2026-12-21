import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBank } from "./statement.js";
test("Bank of America preamble, balances, repeated deposits and debit", () => {
  const lines = parseBank(
    'Description,,Summary Amt.\nBeginning balance,,0\nDate,Description,Amount,Running Bal.\n01/01/2026,Beginning balance as of 01/01/2026,,0\n1/3/2026,"Deposit, mobile","1,200.00",1200\n1/3/2026,"Deposit, mobile","1,200.00",2400\n1/4/2026,Service fee,($4.50),2395.50',
  );
  assert.deepEqual(
    lines.map((l) => l.amount),
    ["1200.00", "1200.00", "-4.50"],
  );
  assert.equal(lines[0].date, "2026-01-03");
});
test("Chase posting date with optional transaction ID", () => {
  assert.equal(
    parseBank(
      "Details,Posting Date,Description,Amount,Type,Transaction ID\nCREDIT,03/02/2026,Transfer,1.25,ACH,X1",
    )[0].external,
    "X1",
  );
});
test("invalid CSV fails without partial import", () => {
  for (const row of [
    "2/29/2025,Fee,-2",
    "2026-01-01,Fee,1.001",
    "1/2/2026,Fee,",
    "1/2/2026,Fee,abc",
  ])
    assert.throws(() =>
      parseBank("Date,Description,Amount\n1/1/2026,Rent,10\n" + row),
    );
});
