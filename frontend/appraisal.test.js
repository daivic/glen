import { test } from "node:test";
import assert from "node:assert/strict";
import { appraise, rentRoll } from "./appraisal.js";
const now = "2026-06-15";
const roll = Array.from({ length: 6 }, () => ({ rent: 2000 }));
const sale = {
  label: "A",
  units: 6,
  price: 2000000,
  noi: 100000,
  cap: 0,
  sold: "2026-06-01",
  miles: 1,
};
const m = { loss: 5, cost: 40000, other: 3200, fallback: 6, sales: [sale] };
test("direct capitalization, annual loss, comp rate and price per unit", () => {
  const a = appraise(roll, m, now);
  assert.equal(a.noi, 100000);
  assert.equal(a.cap, 5);
  assert.equal(a.value, 2000000);
  assert.equal(a.salesValue, 2000000);
  assert(a.low < a.value && a.high > a.value);
});
test("old, distant, future and dissimilar sales are excluded", () => {
  const sales = [
    { sold: "2024-01-01" },
    { sold: "2027-01-01" },
    { miles: 20 },
    { units: 50 },
  ].map((c) => ({ ...sale, ...c }));
  const a = appraise(roll, { ...m, sales }, now);
  assert.equal(a.cap, 6);
  assert.equal(a.count, 0);
  assert.equal(
    appraise(roll, { ...m, sales, fallback: 0 }, now).value,
    undefined,
  );
  assert.equal(appraise(roll, { ...m, cost: 200000 }, now).value, undefined);
  assert.equal(appraise(roll, { ...m, cost: 0 }, now).value, undefined);
});
test("nearby recent sales weigh more and a reported cap works", () => {
  const sales = [sale, { ...sale, noi: 0, cap: 7 }];
  assert.equal(appraise(roll, { ...m, sales }, now).cap, 6);
  sales[1].miles = 10;
  const a = appraise(roll, { ...m, sales }, now);
  assert(a.cap < 6 && a.cap >= 5);
});
test("contract rent replaces asking rent only for active units in this building", () => {
  const ctx = {
    data: {
      groups: [
        { property_id: 1, building: "A", unit: "2" },
        { property_id: 2, building: "A", unit: "1" },
      ],
    },
    leases: [
      { property_id: 1, start_date: now, end_date: now, rent_amount: 1300 },
    ],
    props: [1, 2, 3].map((property_id) => ({ property_id, rent_amount: 1500 })),
  };
  assert.deepEqual(
    rentRoll(ctx, "A", now).map((r) => r.rent),
    [1500, 1300],
  );
});
import { parseSales, template } from "./comparable.js";
test("broker CSV handles quoted addresses, dollars and percents and rejects bad rows", () => {
  const row = '"124 Main, Austin",2026-06-01,8,2.5,"$1,000,000",,5.25%';
  const data = parseSales(template + row, [], now);
  assert.equal(data[0].price, 1000000);
  assert.equal(data[0].cap, 5.25);
  assert.throws(() => parseSales(template + row, data, now), /already/);
  assert.throws(() =>
    parseSales(
      template + row + "\n" + row.replace("124", "125").replace("2.5,", " ,"),
      [],
      now,
    ),
  );
  assert.throws(() =>
    parseSales(template + row.replace("06-01", "02-31"), [], now),
  );
});
