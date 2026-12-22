import test from "node:test";
import assert from "node:assert/strict";
import {
  availableKinds,
  buildMonthGrid,
  daysInMonth,
  displayEventStatus,
  endOfWeek,
  filterEventsByKind,
  findNearestEventMonths,
  formatEventAmount,
  formatMonthTitle,
  groupEventsByDate,
  indexEventsByDate,
  isLeapYear,
  monthFilterKinds,
  parseDateKey,
  parseMonthKey,
  pickRelevantDay,
  shiftDate,
  shiftDateByMonths,
  shiftMonth,
  shouldShowAgendaGroupCount,
  startOfWeek,
  HEAT_STEPS,
  buildFixedMonthGrid,
  buildYearMonths,
  chebyshevCellDistance,
  computeMonthDirection,
  computeSelectionHandoff,
  formatDayParts,
  gridCellIndex,
  heatBucket,
  heatFill,
  heatLevel,
  summarizeDayByKind,
} from "./calendarGrid.js";

test("leap years and daysInMonth handle Gregorian century rules", () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2025), false);
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(1900), false);
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2025, 2), 28);
  assert.equal(daysInMonth(2000, 2), 29);
  assert.equal(daysInMonth(1900, 2), 28);
  assert.equal(daysInMonth(2026, 4), 30);
  assert.equal(daysInMonth(2026, 12), 31);
});

test("parseDateKey and parseMonthKey reject invalid calendar dates", () => {
  assert.deepEqual(parseDateKey("2024-02-29"), { year: 2024, month: 2, day: 29 });
  assert.equal(parseDateKey("2025-02-29"), null);
  assert.equal(parseDateKey("2026-04-31"), null);
  assert.equal(parseDateKey("2026-13-01"), null);
  assert.equal(parseDateKey("2026-00-10"), null);
  assert.equal(parseDateKey("not-a-date"), null);

  assert.deepEqual(parseMonthKey("2026-12"), { year: 2026, month: 12 });
  assert.equal(parseMonthKey("2026-00"), null);
  assert.equal(parseMonthKey("2026-13"), null);
});

test("shiftMonth and shiftDate cross year and leap boundaries cleanly", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-03", -15), "2024-12");

  assert.equal(shiftDate("2024-02-28", 1), "2024-02-29");
  assert.equal(shiftDate("2024-02-29", 1), "2024-03-01");
  assert.equal(shiftDate("2025-02-28", 1), "2025-03-01");
  assert.equal(shiftDate("2026-01-01", -1), "2025-12-31");
  assert.equal(shiftDate("2026-12-31", 1), "2027-01-01");
});

test("shiftDateByMonths clamps end-of-month dates across leap and non-leap years", () => {
  assert.equal(shiftDateByMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(shiftDateByMonths("2024-01-31", 1), "2024-02-29");
  assert.equal(shiftDateByMonths("2024-02-29", 12), "2025-02-28");
  assert.equal(shiftDateByMonths("2024-03-31", -1), "2024-02-29");
  assert.equal(shiftDateByMonths("2026-05-31", -1), "2026-04-30");
});

test("startOfWeek and endOfWeek align to Sunday-Saturday boundaries", () => {
  // 2026-12-22 is a Tuesday
  assert.equal(startOfWeek("2026-12-22"), "2026-12-20");
  assert.equal(endOfWeek("2026-12-22"), "2026-12-26");
  // Year crossing week
  assert.equal(startOfWeek("2027-01-01"), "2026-12-27");
  assert.equal(endOfWeek("2027-01-01"), "2027-01-02");
});

test("buildMonthGrid generates exact 4, 5, or 6 week grids with leading/trailing dates", () => {
  // Feb 2026 starts on Sunday and has 28 days -> exactly 4 weeks
  const feb2026 = buildMonthGrid("2026-02");
  assert.equal(feb2026.length, 4);
  assert.equal(feb2026[0][0].date, "2026-02-01");
  assert.equal(feb2026[3][6].date, "2026-02-28");
  assert.equal(feb2026.flat().every((c) => c.inMonth), true);

  // Aug 2026 starts on Saturday and has 31 days -> 6 weeks
  const aug2026 = buildMonthGrid("2026-08");
  assert.equal(aug2026.length, 6);
  assert.equal(aug2026[0][0].date, "2026-07-26");
  assert.equal(aug2026[0][0].inMonth, false);
  assert.equal(aug2026[0][6].date, "2026-08-01");
  assert.equal(aug2026[0][6].inMonth, true);
  assert.equal(aug2026[5][1].date, "2026-08-31");
  assert.equal(aug2026[5][6].date, "2026-09-05");
  assert.equal(aug2026[5][6].inMonth, false);

  // Feb 2024 leap year includes Feb 29
  const feb2024 = buildMonthGrid("2024-02");
  assert.equal(
    feb2024.flat().some((c) => c.date === "2024-02-29" && c.inMonth),
    true,
  );
});

test("summarizeDayByKind groups busy days by kind and count without summing amounts", () => {
  const summary = summarizeDayByKind([
    { id: "1", date: "2026-12-01", kind: "rent", title: "Unit 1A", amount: 1500 },
    { id: "2", date: "2026-12-01", kind: "rent", title: "Unit 1B", amount: 1600 },
    { id: "3", date: "2026-12-01", kind: "rent", title: "Unit 2A", amount: 1700 },
    { id: "4", date: "2026-12-01", kind: "bill", title: "Water bill", amount: 420, tone: "urgent" },
    { id: "5", date: "2026-12-01", kind: "maintenance", title: "Boiler check" },
  ]);

  assert.equal(summary.total, 5);
  assert.equal(summary.hasUrgent, true);
  assert.deepEqual(
    summary.groups.map((g) => ({ kind: g.kind, count: g.count, label: g.label })),
    [
      { kind: "bill", count: 1, label: "Bill" },
      { kind: "rent", count: 3, label: "Rent ×3" },
      { kind: "maintenance", count: 1, label: "Repair" },
    ],
  );
  // Ensure no summed total field exists on groups or summary
  assert.equal("amount" in summary, false);
  assert.equal("totalAmount" in summary, false);
});

test("pickRelevantDay selects today when busy, next upcoming day when today empty, or first day", () => {
  const events = [
    { id: "a", date: "2026-12-01", kind: "rent", title: "Rent due" },
    { id: "b", date: "2026-12-18", kind: "bill", title: "Electric" },
    { id: "c", date: "2026-12-25", kind: "lease", title: "Lease renewal" },
  ];

  // Today has an event -> picks today
  assert.equal(pickRelevantDay("2026-12", events, "2026-12-18"), "2026-12-18");
  // Today is empty, upcoming event exists -> picks first upcoming
  assert.equal(pickRelevantDay("2026-12", events, "2026-12-22"), "2026-12-25");
  // Today is after all month events -> picks first event day in month
  assert.equal(pickRelevantDay("2026-12", events, "2026-12-29"), "2026-12-01");
  // Different month -> picks first event day in that month
  assert.equal(pickRelevantDay("2026-12", events, "2026-11-10"), "2026-12-01");
  // Empty month containing today -> stays on today
  assert.equal(pickRelevantDay("2026-12", [], "2026-12-22"), "2026-12-22");
  // Empty other month -> falls back to 1st
  assert.equal(pickRelevantDay("2027-01", events, "2026-12-22"), "2027-01-01");
});

test("findNearestEventMonths locates nearest previous and next populated months", () => {
  const events = [
    { id: "1", date: "2026-09-10", kind: "rent", title: "Sep rent" },
    { id: "2", date: "2026-11-01", kind: "rent", title: "Nov rent" },
    { id: "3", date: "2027-02-05", kind: "lease", title: "Feb lease" },
  ];

  assert.deepEqual(findNearestEventMonths("2026-12", events), {
    prev: "2026-11",
    next: "2027-02",
    nearest: "2026-11",
  });
  // Equidistant tie favors upcoming month
  assert.deepEqual(findNearestEventMonths("2026-10", events), {
    prev: "2026-09",
    next: "2026-11",
    nearest: "2026-11",
  });
  // Beyond last event
  assert.deepEqual(findNearestEventMonths("2027-05", events), {
    prev: "2027-02",
    next: null,
    nearest: "2027-02",
  });
  // No events at all
  assert.deepEqual(findNearestEventMonths("2026-12", []), {
    prev: null,
    next: null,
    nearest: null,
  });
});

test("availableKinds, filterEventsByKind, indexEventsByDate, groupEventsByDate, and formatting", () => {
  const events = [
    { id: "2", date: "2026-12-05", kind: "bill", title: "Gas" },
    { id: "1", date: "2026-12-01", kind: "rent", title: "Unit 1A", amount: 1450 },
    { id: "3", date: "2026-12-01", kind: "bill", title: "Water", amount: 92.5, tone: "urgent" },
    { id: "bad", date: "invalid", kind: "rent", title: "Ignored" },
  ];

  assert.deepEqual(availableKinds(events), [
    { kind: "rent", label: "Rent", count: 1 },
    { kind: "bill", label: "Bills", count: 2 },
  ]);
  assert.equal(filterEventsByKind(events, "all").length, 3);
  assert.equal(filterEventsByKind(events, "bill").length, 2);

  const byDate = indexEventsByDate(events);
  // Urgent event sorts first on 2026-12-01
  assert.equal(byDate.get("2026-12-01")[0].id, "3");
  assert.equal(byDate.get("2026-12-01")[1].id, "1");

  const grouped = groupEventsByDate(events, "2026-12");
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].date, "2026-12-01");
  assert.equal(grouped[1].date, "2026-12-05");

  assert.equal(formatMonthTitle("2026-12"), "December 2026");
  assert.equal(formatEventAmount(1450), "$1,450");
  assert.equal(formatEventAmount(92.5), "$92.50");
  assert.equal(formatEventAmount(undefined), "");
  assert.equal(formatEventAmount(Number.NaN), "");
});

test("displayEventStatus suppresses redundant paid and same-word statuses while keeping informative ones", () => {
  assert.equal(displayEventStatus({ title: "Payment received", status: "paid" }), "");
  assert.equal(displayEventStatus({ title: "Agency payment received", status: "Paid" }), "");
  assert.equal(displayEventStatus({ title: "Payment received", status: "Partial" }), "Partial");
  assert.equal(displayEventStatus({ title: "Payment received", status: "Reversal" }), "Reversal");
  assert.equal(displayEventStatus({ title: "Payment received", status: "pending" }), "pending");
  assert.equal(displayEventStatus({ title: "Agency rent due", status: "check pending" }), "check pending");
  assert.equal(displayEventStatus({ title: "Resident rent due", status: "overdue" }), "overdue");
  assert.equal(displayEventStatus({ title: "Work order resolved", status: "resolved" }), "");
  assert.equal(displayEventStatus({ title: "Resolved", status: "Resolved" }), "");
  assert.equal(displayEventStatus({ title: "Rent due", status: "past due" }), "past due");
  assert.equal(displayEventStatus({ title: "Unpaid rent", status: "paid" }), "paid");
  assert.equal(displayEventStatus({ title: "Rent due", status: "" }), "");
  assert.equal(displayEventStatus({ title: "Rent due" }), "");
});

test("monthFilterKinds scopes filters to current month and preserves missing activeKind to escape empty state", () => {
  const events = [
    { id: "1", date: "2026-11-01", kind: "lease", title: "Lease renewal" },
    { id: "2", date: "2026-11-05", kind: "maintenance", title: "HVAC" },
    { id: "3", date: "2026-12-01", kind: "rent", title: "Resident rent due" },
    { id: "4", date: "2026-12-01", kind: "payment", title: "Payment received" },
    { id: "5", date: "2027-01-01", kind: "rent", title: "Resident rent due" },
  ];

  // December only shows types present in December (all events before filter)
  assert.deepEqual(monthFilterKinds(events, "2026-12", "all"), [
    { kind: "rent", label: "Rent", count: 1 },
    { kind: "payment", label: "Payments", count: 1 },
  ]);
  // Active filter still keeps all types present in December
  assert.deepEqual(monthFilterKinds(events, "2026-12", "rent"), [
    { kind: "rent", label: "Rent", count: 1 },
    { kind: "payment", label: "Payments", count: 1 },
  ]);
  // Missing activeKind in December stays available alongside December's types
  assert.deepEqual(monthFilterKinds(events, "2026-12", "lease"), [
    { kind: "rent", label: "Rent", count: 1 },
    { kind: "payment", label: "Payments", count: 1 },
    { kind: "lease", label: "Leases", count: 0 },
  ]);
  // Empty month with activeKind keeps activeKind available so All + active can escape
  assert.deepEqual(monthFilterKinds(events, "2027-02", "lease"), [
    { kind: "lease", label: "Leases", count: 0 },
  ]);
  // Single-type month with no active filter returns length 1 (row hidden by caller)
  assert.deepEqual(monthFilterKinds(events, "2027-01", "all"), [
    { kind: "rent", label: "Rent", count: 1 },
  ]);
});

test("shouldShowAgendaGroupCount omits count when a single date group equals the whole month", () => {
  assert.equal(shouldShowAgendaGroupCount(11, 1, 11), false);
  assert.equal(shouldShowAgendaGroupCount(1, 1, 1), false);
  assert.equal(shouldShowAgendaGroupCount(8, 2, 11), true);
  assert.equal(shouldShowAgendaGroupCount(1, 2, 9), false);
});

test("buildFixedMonthGrid always returns 6 weeks (42 cells) and gridCellIndex locates cells accurately", () => {
  // Feb 2026 starts on Sunday (4 natural weeks) -> fixed grid still has 6 rows / 42 cells
  const feb2026 = buildFixedMonthGrid("2026-02");
  assert.equal(feb2026.length, 6);
  assert.equal(feb2026.flat().length, 42);
  assert.equal(feb2026[0][0].date, "2026-02-01");
  assert.equal(feb2026[0][0].inMonth, true);
  assert.equal(feb2026[4][0].date, "2026-03-01");
  assert.equal(feb2026[4][0].inMonth, false);
  assert.equal(gridCellIndex("2026-02", "2026-02-01"), 0);
  assert.equal(gridCellIndex("2026-02", "2026-02-28"), 27);
  assert.equal(gridCellIndex("2026-02", "2026-03-01"), 28);
  assert.equal(gridCellIndex("2026-02", "2026-01-15"), -1);

  // Leap year Feb 2024 includes Feb 29 inside fixed 6-week grid
  const feb2024 = buildFixedMonthGrid("2024-02");
  assert.equal(feb2024.length, 6);
  assert.equal(feb2024.flat().some((c) => c.date === "2024-02-29" && c.inMonth), true);
  assert.equal(gridCellIndex("2024-02", "2024-02-29"), 32);
});

test("computeSelectionHandoff and computeMonthDirection mirror uiarc motion math", () => {
  const same = computeSelectionHandoff("2026-12-22", "2026-12-22");
  assert.equal(same.distance, 0);
  assert.equal(same.toDelayMs, 0);

  const adjacent = computeSelectionHandoff("2026-12-22", "2026-12-23");
  assert.equal(adjacent.distance, 1);
  assert.equal(adjacent.toDelayMs, 95);
  assert.equal(adjacent.fromDelayMs, 130);

  const far = computeSelectionHandoff("2026-12-01", "2026-12-31");
  assert.ok(far.distance > 4);
  assert.ok(far.toDelayMs > adjacent.toDelayMs && far.toDelayMs <= 260);
  assert.ok(far.fromDelayMs < adjacent.fromDelayMs && far.fromDelayMs >= 20);

  assert.equal(computeMonthDirection("2026-12", "2027-01"), 1);
  assert.equal(computeMonthDirection("2026-01", "2025-12"), -1);
  assert.equal(computeMonthDirection("2026-12", "2026-12"), 0);
});

test("beUI heat calendar intensity buckets, fill mixing, neighbor distance, and year month summaries", () => {
  assert.deepEqual(HEAT_STEPS, [0, 24, 46, 70, 94]);
  assert.equal(heatLevel(0, 8), 0);
  assert.equal(heatLevel(4, 8), 0.5);
  assert.equal(heatLevel(12, 8), 1);
  assert.equal(heatBucket(0, 8), 0);
  assert.equal(heatBucket(1, 8), 1);
  assert.equal(heatBucket(8, 8), 4);
  assert.equal(heatFill(0), "transparent");
  assert.equal(heatFill(2, "#b6552d"), "color-mix(in srgb, #b6552d 46%, transparent)");
  assert.equal(chebyshevCellDistance({ row: 2, col: 3 }, { row: 2, col: 3 }), 0);
  assert.equal(chebyshevCellDistance({ row: 2, col: 3 }, { row: 3, col: 4 }), 1);
  assert.equal(chebyshevCellDistance({ row: 0, col: 0 }, { row: 2, col: 5 }), 5);

  const yearMonths = buildYearMonths(2026, [
    { id: "1", date: "2026-01-01", kind: "rent", title: "Jan rent" },
    { id: "2", date: "2026-12-01", kind: "rent", title: "Dec rent" },
    { id: "3", date: "2026-12-22", kind: "maintenance", title: "Faucet", tone: "urgent" },
    { id: "4", date: "2027-01-01", kind: "rent", title: "Next year" },
  ]);
  assert.equal(yearMonths.length, 12);
  assert.equal(yearMonths[0].monthKey, "2026-01");
  assert.equal(yearMonths[0].count, 1);
  assert.equal(yearMonths[0].bucket, 1);
  assert.equal(yearMonths[11].monthKey, "2026-12");
  assert.equal(yearMonths[11].count, 2);
  assert.equal(yearMonths[11].hasUrgent, true);
  assert.equal(yearMonths[5].count, 0);
  assert.equal(yearMonths[5].bucket, 0);

  assert.deepEqual(formatDayParts("2026-12-22"), {
    weekday: "Tuesday",
    month: "December",
    shortMonth: "Dec",
    day: "22",
    year: "2026",
  });
});
