import test from "node:test";
import assert from "node:assert/strict";
import { debt, position } from "./investment.js";
import { appraise } from "./appraisal.js";
import {
  buildGrowthTimeline,
  buildValuationSensitivity,
  capIndexFromPointer,
  formatCapRate,
  monthEndAfter,
  nearestCapIndex,
  stepIndex,
  timelineTicks,
  toggleGrowthSeries,
  visibleGrowthSeries,
} from "./outlook.js";

const fixedRecord = {
  property_id: "p1",
  price: 250000,
  financing: "fixed",
  principal: 200000,
  rate: 6,
  months: 360,
  first_due: "2024-01-31",
  history: [{ amount: 280000, valued: "2024-02-20" }],
};

const unknownRecord = {
  property_id: "p2",
  price: 300000,
  financing: "unknown",
  history: [],
};

const cashRecord = {
  property_id: "p3",
  price: 180000,
  financing: "cash",
  history: [{ amount: 195000, valued: "2025-01-15" }],
};

test("buildGrowthTimeline matches position() and debt() exactly at today and horizon", () => {
  const today = "2026-06-15";
  const timeline = buildGrowthTimeline([fixedRecord, cashRecord], today, 12, 3);
  assert.equal(timeline.complete, true);
  assert.equal(timeline.unknownCount, 0);
  assert.equal(timeline.points.length, 13);

  const p1Today = position(fixedRecord, today);
  const p3Today = position(cashRecord, today);
  assert.equal(
    timeline.today.value,
    Math.round((p1Today.value + p3Today.value) * 100) / 100,
  );
  assert.equal(timeline.today.debt, p1Today.balance);
  assert.equal(
    timeline.today.equity,
    Math.round((p1Today.equity + p3Today.equity) * 100) / 100,
  );

  const targetDay = monthEndAfter(today, 12);
  const p1FutureDebt = debt(fixedRecord, targetDay).balance;
  const expectedTargetVal =
    Math.round((p1Today.value * 1.03 + p3Today.value * 1.03) * 100) / 100;
  const expectedTargetEq =
    Math.round(
      (Math.round((p1Today.value * 1.03 - p1FutureDebt) * 100) / 100 +
        Math.round(p3Today.value * 1.03 * 100) / 100) *
        100,
    ) / 100;

  assert.equal(timeline.target.day, targetDay);
  assert.equal(timeline.target.value, expectedTargetVal);
  assert.equal(timeline.target.debt, p1FutureDebt);
  assert.equal(timeline.target.equity, expectedTargetEq);
});

test("incomplete financing never renders $0 debt or equity", () => {
  const today = "2026-06-15";
  const timeline = buildGrowthTimeline([fixedRecord, unknownRecord], today, 6, 2);
  assert.equal(timeline.complete, false);
  assert.equal(timeline.unknownCount, 1);
  assert.equal(timeline.equityDelta, null);
  assert.equal(timeline.debtDelta, null);
  for (const pt of timeline.points) {
    assert.equal(pt.debt, null);
    assert.equal(pt.equity, null);
    assert(pt.value > 0);
  }
  const unknownRow = timeline.rows.find((r) => r.i.property_id === "p2");
  const fixedRow = timeline.rows.find((r) => r.i.property_id === "p1");
  assert.equal(unknownRow.equity, null);
  assert.equal(unknownRow.debt, null);
  assert(typeof fixedRow.equity === "number");
});

test("negative equity is preserved and extends Y-axis domain below zero", () => {
  const underwater = {
    property_id: "p4",
    price: 200000,
    financing: "fixed",
    principal: 240000,
    rate: 7,
    months: 360,
    first_due: "2026-01-01",
    history: [{ amount: 210000, valued: "2026-05-01" }],
  };
  const timeline = buildGrowthTimeline([underwater], "2026-06-15", 12, -10);
  assert.equal(timeline.complete, true);
  assert.equal(timeline.hasNegativeEquity, true);
  assert(timeline.today.equity < 0);
  assert(timeline.target.equity < timeline.today.equity);
  assert(timeline.domain[0] < 0);
});

test("buildValuationSensitivity matches appraise() at low, base, high and marks saved cap", () => {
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
  const model = { loss: 5, cost: 40000, other: 3200, fallback: 6, sales: [sale] };
  const savedModel = { ...model, sales: [], fallback: 5.5 };

  const a = appraise(roll, model, now);
  const savedA = appraise(roll, savedModel, now);
  const curve = buildValuationSensitivity(a, savedA);

  assert.equal(curve.ready, true);
  assert.equal(curve.points[curve.baseIndex].value, Math.round(a.value));
  assert.equal(curve.points[curve.lowIndex].value, Math.round(a.high));
  assert.equal(curve.points[curve.highIndex].value, Math.round(a.low));
  assert(curve.savedIndex >= 0);
  assert.equal(curve.points[curve.savedIndex].cap, 5.5);

  // Higher cap rate strictly produces lower value
  for (let i = 1; i < curve.points.length; i++) {
    assert(curve.points[i].cap > curve.points[i - 1].cap);
    assert(curve.points[i].value < curve.points[i - 1].value);
  }

  // Incomplete valuation returns ready: false
  const incomplete = appraise(roll, { ...model, cost: 0 }, now);
  assert.equal(buildValuationSensitivity(incomplete).ready, false);
});

test("timelineTicks keeps first and last ticks evenly spaced", () => {
  const timeline = buildGrowthTimeline([cashRecord], "2026-06-15", 24, 0);
  const compactTicks = timelineTicks(timeline.points, true);
  const desktopTicks = timelineTicks(timeline.points, false);
  assert.equal(compactTicks[0], "today");
  assert.equal(compactTicks.at(-1), timeline.target.key);
  assert(compactTicks.length <= 4);
  assert.equal(desktopTicks[0], "today");
  assert.equal(desktopTicks.at(-1), timeline.target.key);
  assert(desktopTicks.length <= 6);
});

test("stepIndex handles keyboard scrubbing and escape", () => {
  assert.equal(stepIndex(null, "ArrowLeft", 12, 12), 11);
  assert.equal(stepIndex(0, "ArrowLeft", 12, 12), 0);
  assert.equal(stepIndex(5, "ArrowRight", 12, 12), 6);
  assert.equal(stepIndex(5, "Home", 12, 12), 0);
  assert.equal(stepIndex(5, "End", 12, 12), 12);
  assert.equal(stepIndex(5, "Escape", 12, 12), null);
  assert.equal(stepIndex(5, "Tab", 12, 12), undefined);
});

test("buildValuationSensitivity preserves exact non-rounded rates and handles very low positive rates", () => {
  const fractional = {
    noi: 123456,
    cap: 5.3742857,
    lowRate: 4.8742857,
    highRate: 5.8742857,
    value: (123456 * 100) / 5.3742857,
    low: (123456 * 100) / 5.8742857,
    high: (123456 * 100) / 4.8742857,
  };
  const savedFractional = {
    ...fractional,
    cap: 5.3791,
    value: (123456 * 100) / 5.3791,
  };
  const curve = buildValuationSensitivity(fractional, savedFractional);
  assert.equal(curve.ready, true);
  assert.equal(curve.points[curve.baseIndex].cap, fractional.cap);
  assert.equal(curve.points[curve.lowIndex].cap, fractional.lowRate);
  assert.equal(curve.points[curve.highIndex].cap, fractional.highRate);
  assert.equal(curve.points[curve.savedIndex].cap, savedFractional.cap);
  assert.equal(curve.points[curve.baseIndex].value, Math.round(fractional.value));
  assert.equal(curve.points[curve.lowIndex].value, Math.round(fractional.high));
  assert.equal(curve.points[curve.highIndex].value, Math.round(fractional.low));

  // Very low positive rates must never produce NaN, Infinity, or <= 0 caps
  const tiny = {
    noi: 50000,
    cap: 0.004,
    lowRate: 0.002,
    highRate: 0.006,
    value: (50000 * 100) / 0.004,
    low: (50000 * 100) / 0.006,
    high: (50000 * 100) / 0.002,
  };
  const tinyCurve = buildValuationSensitivity(tiny);
  assert.equal(tinyCurve.ready, true);
  assert.equal(tinyCurve.points[tinyCurve.baseIndex].cap, 0.004);
  assert.equal(tinyCurve.points[tinyCurve.lowIndex].cap, 0.002);
  assert.equal(tinyCurve.points[tinyCurve.highIndex].cap, 0.006);
  assert.notEqual(tinyCurve.baseIndex, tinyCurve.lowIndex);
  assert.notEqual(tinyCurve.baseIndex, tinyCurve.highIndex);
  for (const pt of tinyCurve.points) {
    assert(pt.cap > 0 && Number.isFinite(pt.cap));
    assert(Number.isFinite(pt.value) && pt.value > 0);
  }
  assert.equal(formatCapRate(0.004), "0.004%");
  assert.equal(formatCapRate(5.25), "5.25%");
});

test("capIndexFromPointer maps pointer X linearly to nearest actual numeric cap", () => {
  const points = [
    { cap: 3.0 },
    { cap: 4.98 },
    { cap: 5.0 },
    { cap: 5.02 },
    { cap: 7.0 },
  ];
  const rect = { left: 100, width: 460 };
  const leftInset = 50;
  const rightInset = 10;
  // Plot X spans [150, 550] (width 400) for cap [3.0, 7.0]
  assert.equal(capIndexFromPointer(points, 150, rect, leftInset, rightInset), 0);
  assert.equal(capIndexFromPointer(points, 550, rect, leftInset, rightInset), 4);
  // 25% across -> target cap = 4.0 -> nearest is 4.98 (dist 0.98) vs 3.0 (dist 1.0)
  assert.equal(capIndexFromPointer(points, 250, rect, leftInset, rightInset), 1);
  // 15% across -> target cap = 3.6 -> nearest is 3.0 (index 0, NOT index 1)
  assert.equal(capIndexFromPointer(points, 210, rect, leftInset, rightInset), 0);
  // 50% across -> target cap = 5.0 -> exact index 2
  assert.equal(capIndexFromPointer(points, 350, rect, leftInset, rightInset), 2);
  // 85% across -> target cap = 6.4 -> nearest is 7.0 (index 4)
  assert.equal(capIndexFromPointer(points, 490, rect, leftInset, rightInset), 4);
  // Clamps outside plot area
  assert.equal(capIndexFromPointer(points, 0, rect, leftInset, rightInset), 0);
  assert.equal(capIndexFromPointer(points, 999, rect, leftInset, rightInset), 4);
  assert.equal(nearestCapIndex(points, 5.015), 3);
});

test("stepIndex advances from default base on ArrowRight/ArrowUp instead of sticking", () => {
  // Default base at index 6 of 12 (current === null)
  assert.equal(stepIndex(null, "ArrowRight", 12, 6), 7);
  assert.equal(stepIndex(null, "ArrowUp", 12, 6), 7);
  assert.equal(stepIndex(null, "ArrowLeft", 12, 6), 5);
  assert.equal(stepIndex(null, "ArrowDown", 12, 6), 5);
  // Clamps at end when fallback === last
  assert.equal(stepIndex(null, "ArrowRight", 12, 12), 12);
});

test("visibleGrowthSeries and toggleGrowthSeries never leave incomplete financing blank", () => {
  // Value hidden when complete, then switching to incomplete financing
  const hidden = toggleGrowthSeries([], "value", true);
  assert.deepEqual(hidden, ["value"]);
  assert.deepEqual(visibleGrowthSeries(hidden, true), ["equity", "debt"]);
  assert.deepEqual(visibleGrowthSeries(hidden, false), ["value"]);

  // Cannot hide the sole available series when incomplete
  assert.deepEqual(toggleGrowthSeries([], "value", false), []);
  // Toggling unavailable series when incomplete is a no-op
  assert.deepEqual(toggleGrowthSeries([], "debt", false), []);
  // Cannot hide the last remaining series when complete
  const twoHidden = toggleGrowthSeries(["value"], "debt", true);
  assert.deepEqual(twoHidden, ["value", "debt"]);
  assert.deepEqual(toggleGrowthSeries(twoHidden, "equity", true), ["value", "debt"]);
});

test("buildGrowthTimeline and visibleGrowthSeries omit debt series when no loans are outstanding", () => {
  const cashOnly = buildGrowthTimeline([cashRecord], "2026-06-15", 12, 2);
  assert.equal(cashOnly.complete, true);
  assert.equal(cashOnly.hasDebt, false);
  assert.deepEqual(visibleGrowthSeries([], true, cashOnly.hasDebt), [
    "value",
    "equity",
  ]);
  assert.deepEqual(toggleGrowthSeries([], "debt", true, cashOnly.hasDebt), []);

  const withLoan = buildGrowthTimeline(
    [fixedRecord, cashRecord],
    "2026-06-15",
    12,
    2,
  );
  assert.equal(withLoan.complete, true);
  assert.equal(withLoan.hasDebt, true);
  assert.deepEqual(visibleGrowthSeries([], true, withLoan.hasDebt), [
    "value",
    "equity",
    "debt",
  ]);

  const unknownOnly = buildGrowthTimeline([unknownRecord], "2026-06-15", 12, 2);
  assert.equal(unknownOnly.complete, false);
  assert.equal(unknownOnly.hasDebt, false);
  assert.deepEqual(visibleGrowthSeries([], false, unknownOnly.hasDebt), [
    "value",
  ]);
});
