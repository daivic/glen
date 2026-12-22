import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveTrayTransition,
  recordTrayState,
  consumeTrayTransition,
  resetTrayState,
  computeHighlightRect,
} from "./dialogCraft.js";

test("resolveTrayTransition detects forward and back shifts between Account and Settings", () => {
  const t0 = 10000;
  assert.deepEqual(
    resolveTrayTransition({ title: "Account", height: 210, at: t0 }, "Settings", t0 + 40),
    { dir: "forward", fromHeight: 210 },
  );
  assert.deepEqual(
    resolveTrayTransition({ title: "Settings", height: 420, at: t0 }, "Account", t0 + 80),
    { dir: "back", fromHeight: 420 },
  );
  assert.deepEqual(
    resolveTrayTransition({ title: "Settings", height: 420, at: t0 }, "Change password", t0 + 50),
    { dir: "forward", fromHeight: 420 },
  );
});

test("resolveTrayTransition falls back to enter when stale, same title, or unrelated dialog", () => {
  const t0 = 10000;
  assert.deepEqual(
    resolveTrayTransition({ title: "Account", height: 210, at: t0 }, "Settings", t0 + 900),
    { dir: "enter", fromHeight: 0 },
  );
  assert.deepEqual(
    resolveTrayTransition({ title: "Account", height: 210, at: t0 }, "Account", t0 + 20),
    { dir: "enter", fromHeight: 0 },
  );
  assert.deepEqual(
    resolveTrayTransition({ title: "Account", height: 210, at: t0 }, "Notifications", t0 + 20),
    { dir: "enter", fromHeight: 0 },
  );
});

test("recordTrayState and consumeTrayTransition hand off once and clear", () => {
  resetTrayState();
  recordTrayState("Account", 224.6, 5000);
  assert.deepEqual(consumeTrayTransition("Settings", 5050), {
    dir: "forward",
    fromHeight: 225,
  });
  assert.deepEqual(consumeTrayTransition("Settings", 5060), {
    dir: "enter",
    fromHeight: 0,
  });
});

test("computeHighlightRect accounts for container scroll offset", () => {
  const listEl = {
    scrollTop: 48,
    scrollLeft: 0,
    getBoundingClientRect: () => ({ top: 100, left: 200, width: 500, height: 300 }),
  };
  const itemEl = {
    getBoundingClientRect: () => ({ top: 152.5, left: 208, width: 484, height: 46 }),
  };
  assert.deepEqual(computeHighlightRect(listEl, itemEl), {
    top: 100.5,
    left: 8,
    width: 484,
    height: 46,
  });
  assert.equal(computeHighlightRect(null, itemEl), null);
});
