import assert from "node:assert/strict";
import {
  MAX_TRANSITION_AGE_MS,
  ORIENTATION_MS,
  isRectValid,
  isRectInViewport,
  shouldAnimateTransition,
  isTransitionFresh,
  measureIndicator,
} from "./propertyTransition.js";

// Motion envelope stays within orientation budget (<= 280ms)
assert.ok(ORIENTATION_MS >= 140 && ORIENTATION_MS <= 280);

// Rect validation
assert.equal(isRectValid(null), false);
assert.equal(isRectValid({ left: 0, top: 0, width: 0, height: 40 }), false);
assert.equal(isRectValid({ left: 0, top: 0, width: 7, height: 40 }), false);
assert.equal(isRectValid({ left: 10, top: 20, width: 60, height: 44 }), true);

// Viewport intersection
assert.equal(
  isRectInViewport({ left: -200, top: 20, width: 100, height: 80 }, 1440, 900),
  false,
);
assert.equal(
  isRectInViewport({ left: 20, top: 950, width: 100, height: 80 }, 1440, 900),
  false,
);
assert.equal(
  isRectInViewport({ left: 20, top: 850, width: 100, height: 80 }, 1440, 900),
  true,
);

// Should animate only when rects are valid, visible, and meaningfully different
const cardRect = { left: 280, top: 420, width: 460, height: 288 };
const heroRect = { left: 280, top: 156, width: 60, height: 44 };
assert.equal(shouldAnimateTransition(cardRect, heroRect, 1440, 900), true);
assert.equal(shouldAnimateTransition(heroRect, cardRect, 1440, 900), true);
assert.equal(shouldAnimateTransition(heroRect, { ...heroRect }, 1440, 900), false);
assert.equal(
  shouldAnimateTransition(
    { left: 280, top: 1200, width: 460, height: 288 },
    heroRect,
    1440,
    900,
  ),
  false,
);

// Transition freshness & direction matching
const snap = {
  complexId: "cx-1",
  direction: "to-hero",
  rect: cardRect,
  borderRadius: "16px",
  capturedAt: 1000,
};
assert.equal(isTransitionFresh(snap, "cx-1", "to-hero", 1120), true);
assert.equal(isTransitionFresh(snap, "cx-2", "to-hero", 1120), false);
assert.equal(isTransitionFresh(snap, "cx-1", "to-card", 1120), false);
assert.equal(
  isTransitionFresh(snap, "cx-1", "to-hero", 1000 + MAX_TRANSITION_AGE_MS + 1),
  false,
);

// Moving indicator measurement
assert.deepEqual(
  measureIndicator({}, { offsetLeft: 48, offsetTop: 4, offsetWidth: 82, offsetHeight: 38 }),
  { x: 48, y: 4, width: 82, height: 38 },
);
assert.equal(
  measureIndicator({}, { offsetLeft: 0, offsetTop: 0, offsetWidth: 0, offsetHeight: 38 }),
  null,
);

console.log("propertyTransition tests passed");
