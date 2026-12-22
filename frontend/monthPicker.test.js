import test from "node:test";
import assert from "node:assert/strict";
import {
  parseMonth,
  shiftMonth,
  formatMonthLabel,
  monthBounds,
  canStepMonth,
  buildYearGrid,
} from "./monthPickerModel.js";

test("parseMonth validates YYYY-MM strings", () => {
  assert.deepEqual(parseMonth("2026-12"), { year: 2026, monthIndex: 11 });
  assert.deepEqual(parseMonth("2026-01"), { year: 2026, monthIndex: 0 });
  assert.equal(parseMonth("2026-13"), null);
  assert.equal(parseMonth("2026-00"), null);
  assert.equal(parseMonth("invalid"), null);
});

test("shiftMonth steps cleanly across year boundaries", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2025-12", 1), "2026-01");
  assert.equal(shiftMonth("2026-06", -12), "2025-06");
});

test("formatMonthLabel formats long and short UTC month labels", () => {
  assert.equal(formatMonthLabel("2026-12", "long"), "December 2026");
  assert.equal(formatMonthLabel("2026-12", "short"), "Dec 2026");
  assert.equal(formatMonthLabel("2026-01", "long"), "January 2026");
});

test("monthBounds and canStepMonth enforce maxMonth and lookback floor", () => {
  const b = monthBounds("2026-04", 5);
  assert.equal(b.minYear, 2021);
  assert.equal(b.maxYear, 2026);
  assert.equal(b.minMonth, "2021-01");
  assert.equal(b.maxMonth, "2026-04");
  assert.equal(canStepMonth("2026-04", 1, b), false);
  assert.equal(canStepMonth("2026-04", -1, b), true);
  assert.equal(canStepMonth("2021-01", -1, b), false);
  assert.equal(canStepMonth("2021-01", 1, b), true);
});

test("buildYearGrid marks selected and disables months after maxMonth", () => {
  const grid = buildYearGrid(2026, {
    selected: "2026-03",
    minMonth: "2021-01",
    maxMonth: "2026-04",
  });
  assert.equal(grid.length, 12);
  assert.equal(grid[2].value, "2026-03");
  assert.equal(grid[2].selected, true);
  assert.equal(grid[2].disabled, false);
  assert.equal(grid[3].value, "2026-04");
  assert.equal(grid[3].disabled, false);
  assert.equal(grid[4].value, "2026-05");
  assert.equal(grid[4].disabled, true);
});
