/**
 * Pure geometry-morph helpers for BrushSeriesChart financial motion.
 * Zero dependencies; keeps exact data and labels immediate while smoothly
 * interpolating SVG line coordinates across same-domain filter changes.
 */

export const MORPH_DURATION_MS = 240;

const MOVE_EPSILON = 0.25;

export function easeOutCubic(t) {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

export function coordsEqual(a, b, epsilon = MOVE_EPSILON) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    if (
      Math.abs(a[i][0] - b[i][0]) > epsilon ||
      Math.abs(a[i][1] - b[i][1]) > epsilon
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Returns true only when prev and next represent the exact same time domain,
 * granularity, and layout width, with at least one coordinate moving visibly,
 * and neither pointer brushing nor reduced motion is active.
 */
export function canMorphCoords(prev, next, options = {}) {
  const { isBrushing = false, reducedMotion = false } = options;
  if (isBrushing || reducedMotion) return false;
  if (!prev || !next) return false;
  if (!(prev.width > 0) || prev.width !== next.width) return false;
  if (prev.granularity !== next.granularity) return false;
  if (!Array.isArray(prev.coords) || !Array.isArray(next.coords)) return false;
  if (prev.coords.length < 2 || prev.coords.length !== next.coords.length) {
    return false;
  }
  if (
    !Array.isArray(prev.dates) ||
    !Array.isArray(next.dates) ||
    prev.dates.length !== next.dates.length ||
    prev.dates.length !== next.coords.length
  ) {
    return false;
  }
  for (let i = 0; i < prev.dates.length; i++) {
    if (prev.dates[i] !== next.dates[i]) return false;
  }
  return !coordsEqual(prev.coords, next.coords, MOVE_EPSILON);
}

/** Linearly interpolate two equal-length [x, y] coordinate arrays at k in [0, 1]. */
export function interpolateCoords(fromCoords, toCoords, k) {
  if (k <= 0) return fromCoords;
  if (k >= 1) return toCoords;
  const n = Math.min(fromCoords.length, toCoords.length);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const [fx, fy] = fromCoords[i];
    const [tx, ty] = toCoords[i];
    out[i] = [fx + (tx - fx) * k, fy + (ty - fy) * k];
  }
  return out;
}

/** Compute eased mid-flight coordinates at elapsedMs of durationMs. */
export function morphCoords(
  fromCoords,
  toCoords,
  elapsedMs,
  durationMs = MORPH_DURATION_MS,
) {
  if (durationMs <= 0 || elapsedMs >= durationMs) return toCoords;
  if (elapsedMs <= 0) return fromCoords;
  return interpolateCoords(
    fromCoords,
    toCoords,
    easeOutCubic(elapsedMs / durationMs),
  );
}
