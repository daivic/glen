import assert from "node:assert/strict";
import test from "node:test";
import { attachBalances, readRoll, reviewRoll } from "./importRoll.js";
const header =
  "Rent roll as of May\nUnit,Tenant,Lease From,Lease To,Rent,Deposit,Subsidy,Authority\n";
const one = '70A,Test Resident,4/1/2025,3/31/2027,"$2,250.00",1000,1500,Demo';
const review = (text) =>
  reviewRoll(readRoll(header + text), "2026-05-01", "2026-04-20");
test("handles statement title, aliases, formatted money and due date", () => {
  const [a] = review(one);
  assert.equal(a.row.rent, "2250.00");
  assert.equal(a.row.start, "2025-04-01");
  assert.equal(a.row.firstDue, "2026-05-01");
  assert.deepEqual(a.problems, []);
});
test("detect duplicates and disallow accidental resident carryover into vacancy", () => {
  const [, b, c, d] = review(
    [
      one,
      one.replace("70A", "70a"),
      "70B,Vacant,,,2100,,,",
      "70C,Vacant,,,2100,850,,",
    ].join("\n"),
  );
  assert.ok(b.problems.length);
  assert.deepEqual(c.problems, []);
  assert.ok(d.problems.length);
});
test("invalid lease and amounts fail review", () => {
  for (const line of [
    one.replace("4/1/2025", "2/29/2025"),
    one.replace("1500", "3500"),
    one.replace("Demo", ""),
    one.replace("1000", "-200"),
  ])
    assert.ok(review(line)[0].problems.length);
});
test("month-to-month is explicit and never inferred from missing dates", () => {
  const monthly = review(one.replace("3/31/2027", "MTM"))[0];
  assert.equal(monthly.row.monthly, true);
  assert.deepEqual(monthly.problems, []);
  assert.ok(review(one.replace("3/31/2027", ""))[0].problems.length);
});

const balancesCSV =
  "Unit,Resident,Due date,Resident due,Agency due,Authority\n";
const carried = '70A,Test Resident,3/1/2026,"$1,000.50",500.25,Demo';
test("prior months retain separate exact balances", () => {
  const units = review(one);
  const rows = attachBalances(units, balancesCSV + carried, "2026-04-20");
  assert.deepEqual(rows, units[0].row.arrears);
  assert.equal(rows[0].residentDue, "1000.50");
  assert.equal(rows[0].agencyDue, "500.25");
  assert.equal(rows[0].due, "2026-03-01");
});
test("reject mismatched, overlapping, invalid and duplicate prior balances", () => {
  for (const line of [
    carried.replace("70A", "70X"),
    carried.replace("Test", "Old"),
    carried.replace("3/1/2026", "3/1/2025"),
    carried.replace("3/1/2026", "5/1/2026"),
    carried.replace("Demo", ""),
    carried.replace("500.25", "-5"),
    carried.replace("500.25", "1300"),
    carried + "\n" + carried.replace("3/1", "3/20"),
    carried.replace("500.25", "1.005"),
  ])
    assert.throws(() =>
      attachBalances(review(one), balancesCSV + line, "2026-05-20"),
    );
});
test("prepaid rent applies to resident shares across month ends", () => {
  const row = (amount, end = "3/31/2026") =>
    reviewRoll(
      readRoll(
        "Unit,Resident,Rent,Assistance,Authority,Lease Start,Lease End,First Due,Prepaid Rent\nA,Test,1500,1000,City,1/1/2026," +
          end +
          ",1/31/2026," +
          amount,
      ),
      "",
      "2026-01-15",
    )[0];
  assert.deepEqual(row("500.01").allocation, {
    count: 2,
    last: "2026-02-28",
    due: 499.99,
  });
  assert.deepEqual(row("1500").allocation, {
    count: 3,
    last: "2026-03-31",
    due: 0,
  });
  assert.ok(row("1500.01").problems.length);
  assert.ok(row("-20").problems.length);
  assert.ok(row("500.01", "2/27/2026").problems.length);
  assert.ok(row("12500.01", "MTM").problems.length);
  assert.equal(row("12500", "MTM").allocation.count, 25);
});
test("a generic balance column is never treated as prepaid rent", () => {
  const csv =
    "Unit,Resident,Rent,Lease Start,Lease End,Balance\nA,Test,1500,1/1/2026,MTM,100";
  assert.equal(
    reviewRoll(readRoll(csv), "2026-05-01", "2026-04-30")[0].row.prepaid,
    "0",
  );
});
