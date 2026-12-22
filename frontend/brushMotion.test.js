import test from "node:test";
import assert from "node:assert/strict";
import {
  MORPH_DURATION_MS,
  easeOutCubic,
  coordsEqual,
  canMorphCoords,
  interpolateCoords,
  morphCoords,
} from "./brushMotion.js";

test("easeOutCubic is monotonic, clamped, and has no overshoot", () => {
  assert.equal(easeOutCubic(-0.5), 0);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(1.5), 1);
  const quarter = easeOutCubic(0.25);
  const half = easeOutCubic(0.5);
  const threeQuarter = easeOutCubic(0.75);
  assert.ok(quarter > 0.25 && quarter < half);
  assert.ok(half > 0.5 && half < threeQuarter);
  assert.ok(threeQuarter > 0.75 && threeQuarter < 1);
});

test("canMorphCoords allows same-domain filter changes and blocks brushing, reduced motion, resize, and domain shifts", () => {
  const dates = [1000, 2000, 3000];
  const prev = {
    width: 600,
    granularity: "month",
    dates,
    coords: [
      [0, 120],
      [300, 80],
      [600, 100],
    ],
  };
  const next = {
    width: 600,
    granularity: "month",
    dates: [...dates],
    coords: [
      [0, 150],
      [300, 60],
      [600, 140],
    ],
  };

  assert.equal(canMorphCoords(prev, next), true);
  assert.equal(canMorphCoords(prev, next, { isBrushing: true }), false);
  assert.equal(canMorphCoords(prev, next, { reducedMotion: true }), false);
  assert.equal(canMorphCoords(prev, { ...next, width: 620 }), false);
  assert.equal(canMorphCoords(prev, { ...next, granularity: "day" }), false);
  assert.equal(canMorphCoords(prev, { ...next, dates: [1000, 2000, 4000] }), false);
  assert.equal(canMorphCoords(prev, { ...next, coords: prev.coords }), false);
  assert.equal(
    canMorphCoords(
      { ...prev, dates: [1000], coords: [[300, 100]] },
      { ...next, dates: [1000], coords: [[300, 140]] },
    ),
    false,
  );
});

test("morphCoords supports smooth mid-flight interruption without jumping", () => {
  const a = [
    [0, 100],
    [100, 200],
  ];
  const b = [
    [0, 0],
    [100, 100],
  ];
  const c = [
    [0, 60],
    [100, 160],
  ];

  // Mid-flight from A -> B at 50% duration
  const mid = morphCoords(a, b, MORPH_DURATION_MS / 2, MORPH_DURATION_MS);
  assert.equal(coordsEqual(mid, a), false);
  assert.equal(coordsEqual(mid, b), false);
  assert.ok(mid[0][1] > 0 && mid[0][1] < 100);
  assert.ok(mid[1][1] > 100 && mid[1][1] < 200);

  // Interrupt and start new morph from exact mid-flight state to C
  const startOfSecond = morphCoords(mid, c, 0, MORPH_DURATION_MS);
  assert.deepEqual(startOfSecond, mid);
  const endOfSecond = morphCoords(mid, c, MORPH_DURATION_MS, MORPH_DURATION_MS);
  assert.deepEqual(endOfSecond, c);
});

test("interpolateCoords handles boundary values cleanly", () => {
  const from = [
    [0, 10],
    [50, 20],
  ];
  const to = [
    [0, 30],
    [50, 60],
  ];
  assert.equal(interpolateCoords(from, to, 0), from);
  assert.equal(interpolateCoords(from, to, 1), to);
  assert.deepEqual(interpolateCoords(from, to, 0.5), [
    [0, 20],
    [50, 40],
  ]);
});
