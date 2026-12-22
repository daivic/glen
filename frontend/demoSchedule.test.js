import test from "node:test";
import assert from "node:assert/strict";
import {
  clampAutopayDay,
  clearAutopayConfig,
  defaultAutopayDay,
  formatOrdinalDay,
  loadAutopayConfig,
  nextRecurringDateOnOrAfter,
  previewNextAutopay,
  saveAutopayConfig,
  storageKey,
} from "./demoSchedule.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("previewNextAutopay uses resident_due from upcoming unpaid Rent charges only", () => {
  const charges = [
    { payment_id: "c1", payment_type: "Rent", payment_date: "2026-04-01", amount: 1800, resident_due: 600, payment_status: "PENDING" },
    { payment_id: "c2", payment_type: "Deposit", payment_date: "2026-05-01", amount: 500, resident_due: 500, payment_status: "PENDING" },
    { payment_id: "c3", payment_type: "Rent", payment_date: "2026-05-01", amount: 1800, resident_due: 0, payment_status: "PAID" },
    { payment_id: "c4", payment_type: "Rent", payment_date: "2026-06-01", amount: 1800, resident_due: 625.5, payment_status: "PENDING" },
  ];

  const preview = previewNextAutopay({
    charges,
    recurringDay: 5,
    today: "2026-04-15",
  });

  assert.equal(preview.hasUpcomingCharge, true);
  assert.equal(preview.amount, 625.5);
  assert.equal(preview.scheduledDate, "2026-06-05");
  assert.equal(preview.dueDate, "2026-06-01");
  assert.equal(preview.afterDueDate, true);
  assert.equal(preview.chargeCount, 1);
});

test("previewNextAutopay sums multiple unpaid Rent charges in the same month and ignores processing ACH", () => {
  const charges = [
    { payment_id: "c1", payment_type: "Rent", payment_date: "2026-05-01", resident_due: 400.1, payment_status: "PENDING" },
    { payment_id: "c2", payment_type: "Rent", payment_date: "2026-05-01", resident_due: 200.2, payment_status: "PENDING" },
    { payment_id: "c3", payment_type: "Rent", payment_date: "2026-05-01", resident_due: 999, payment_status: "CHECKOUT", ach_state: "processing" },
  ];

  const preview = previewNextAutopay({
    charges,
    recurringDay: 1,
    today: "2026-05-01",
  });

  assert.equal(preview.hasUpcomingCharge, true);
  assert.equal(preview.amount, 600.3);
  assert.equal(preview.scheduledDate, "2026-05-01");
  assert.equal(preview.afterDueDate, false);
  assert.equal(preview.chargeCount, 2);
});

test("previewNextAutopay handles no upcoming unpaid Rent charge", () => {
  const charges = [
    { payment_id: "c1", payment_type: "Rent", payment_date: "2026-04-01", resident_due: 1200 },
    { payment_id: "c2", payment_type: "Fee", payment_date: "2026-05-01", resident_due: 50 },
  ];

  const preview = previewNextAutopay({
    charges,
    recurringDay: 1,
    today: "2026-04-15",
  });

  assert.equal(preview.hasUpcomingCharge, false);
  assert.equal(preview.amount, null);
  assert.equal(preview.dueDate, null);
  assert.equal(preview.scheduledDate, "2026-05-01");
});

test("previewNextAutopay skips an upcoming month when the chosen recurring day already passed", () => {
  const charges = [
    { payment_id: "c1", payment_type: "Rent", payment_date: "2026-04-20", resident_due: 950 },
    { payment_id: "c2", payment_type: "Rent", payment_date: "2026-05-01", resident_due: 950 },
  ];

  const preview = previewNextAutopay({
    charges,
    recurringDay: 5,
    today: "2026-04-10",
  });

  assert.equal(preview.hasUpcomingCharge, true);
  assert.equal(preview.scheduledDate, "2026-05-05");
  assert.equal(preview.dueDate, "2026-05-01");
});

test("nextRecurringDateOnOrAfter rolls over December to January", () => {
  assert.equal(nextRecurringDateOnOrAfter("2026-12-20", 3), "2027-01-03");
  assert.equal(nextRecurringDateOnOrAfter("2026-12-03", 3), "2026-12-03");
});

test("localStorage helpers isolate config per user and lease and ignore corrupt values", () => {
  const store = memoryStorage();
  assert.equal(storageKey("u1", "l1"), "glen:demo-autopay:v1:u1:l1");
  assert.equal(storageKey("", "l1"), null);

  saveAutopayConfig("u1", "l1", { day: 3, updatedAt: "2026-04-15" }, store);
  saveAutopayConfig("u1", "l2", { day: 15, updatedAt: "2026-04-15" }, store);
  saveAutopayConfig("u2", "l1", { day: 28, updatedAt: "2026-04-15" }, store);

  assert.deepEqual(loadAutopayConfig("u1", "l1", store), { day: 3, updatedAt: "2026-04-15" });
  assert.deepEqual(loadAutopayConfig("u1", "l2", store), { day: 15, updatedAt: "2026-04-15" });
  assert.deepEqual(loadAutopayConfig("u2", "l1", store), { day: 28, updatedAt: "2026-04-15" });

  clearAutopayConfig("u1", "l1", store);
  assert.equal(loadAutopayConfig("u1", "l1", store), null);
  assert.deepEqual(loadAutopayConfig("u1", "l2", store), { day: 15, updatedAt: "2026-04-15" });

  store.setItem("glen:demo-autopay:v1:u1:l3", "{not-json");
  assert.equal(loadAutopayConfig("u1", "l3", store), null);
  store.setItem("glen:demo-autopay:v1:u1:l4", JSON.stringify({ day: 31 }));
  assert.equal(loadAutopayConfig("u1", "l4", store), null);
});

test("day formatting and defaultAutopayDay clamping", () => {
  assert.equal(clampAutopayDay(0), 1);
  assert.equal(clampAutopayDay(31), 28);
  assert.equal(formatOrdinalDay(1), "1st");
  assert.equal(formatOrdinalDay(2), "2nd");
  assert.equal(formatOrdinalDay(3), "3rd");
  assert.equal(formatOrdinalDay(11), "11th");
  assert.equal(formatOrdinalDay(22), "22nd");
  assert.equal(
    defaultAutopayDay([{ payment_type: "Rent", payment_date: "2026-05-15", resident_due: 500 }], "2026-04-15"),
    15,
  );
  assert.equal(defaultAutopayDay([], "2026-04-15"), 1);
});
