/**
 * Adapted from Arc UI `brush-chart` (https://github.com/kuratlielia/uiarc)
 * Upstream path: registry/components/brush-chart/brush-chart.tsx
 * License: MIT — Copyright (c) 2026 Elia Kuratli (see frontend/THIRD_PARTY_LICENSES.md)
 *
 * Glen adaptations:
 * - Zero-dependency React JSX (removed motion/react) with CSS transitions
 * - Clean unfilled monotone cubic SVG line with faint guides and smooth crosshair hover
 * - Click/tap or Enter on a month point to zoom directly into daily granularity
 * - Full pointer + keyboard brush handle navigation (ArrowLeft/Right, Shift, Home/End, +/-, Escape)
 */
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MORPH_DURATION_MS, canMorphCoords, morphCoords } from "./brushMotion.js";

const DAY = 86_400_000;
const TOP = 12;
const BOTTOM = 12;
const GAP = 12;
const GRIP = 14;

const utc = (options) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options });
const dayTick = utc({ month: "short", day: "numeric" });
const monthTick = utc({ month: "short" });
const yearTick = utc({ year: "numeric" });
const shortDate = utc({ month: "short", day: "numeric", year: "numeric" });

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const clean = (value) => Number(value.toPrecision(12));

function niceTop(high, integerOnly = false) {
  const hi = Math.max(high, integerOnly ? 4 : 1);
  const rawMag = 10 ** Math.floor(Math.log10(hi / 4));
  const magnitude = integerOnly ? Math.max(1, rawMag) : rawMag;
  const factors = integerOnly ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  for (const factor of factors) {
    const step = integerOnly ? Math.max(1, Math.round(factor * magnitude)) : factor * magnitude;
    const top = Math.ceil(hi / step) * step;
    if (top / step <= 4 + 1e-9) return { top: clean(top), step: clean(step) };
  }
  const step = integerOnly ? Math.max(1, Math.ceil(hi / 4)) : hi / 4;
  return { top: clean(step * 4), step: clean(step) };
}

function niceRange(minVal, maxVal, integerOnly = false) {
  if (minVal >= 0) {
    const { top, step } = niceTop(Math.max(maxVal, 0) * (integerOnly ? 1 : 1.06), integerOnly);
    return { min: 0, max: top, step };
  }
  const hi = Math.max(0, maxVal * 1.06);
  const lo = Math.min(0, minVal * 1.06);
  const span = Math.max(hi - lo, 1);
  const magnitude = 10 ** Math.floor(Math.log10(span / 4));
  for (const factor of [1, 2, 2.5, 5, 10]) {
    const step = factor * magnitude;
    const max = clean(Math.ceil(hi / step) * step);
    const min = clean(Math.floor(lo / step) * step);
    if ((max - min) / step <= 5 + 1e-9) {
      return { min, max, step: clean(step) };
    }
  }
  const step = clean(span / 4);
  return { min: clean(lo), max: clean(hi), step };
}

function timeTicks(start, end, width) {
  const room = Math.max(2, Math.floor(width / 74));
  const span = Math.max(DAY, end - start);
  for (const days of [1, 2, 7, 14]) {
    if (span / (days * DAY) > room) continue;
    const ticks = [];
    let t = Math.ceil(start / DAY) * DAY;
    if (days >= 7) while (new Date(t).getUTCDay() !== 1) t += DAY;
    for (; t <= end; t += days * DAY) ticks.push({ t, label: dayTick.format(t) });
    return ticks;
  }
  for (const months of [1, 2, 3, 6, 12]) {
    if (span / (months * 30.44 * DAY) > room) continue;
    const ticks = [];
    const first = new Date(start);
    let y = first.getUTCFullYear();
    let m =
      first.getUTCMonth() +
      (first.getUTCDate() > 1 || first.getUTCHours() > 0 ? 1 : 0);
    for (;;) {
      y += Math.floor(m / 12);
      m %= 12;
      const t = Date.UTC(y, m, 1);
      if (t > end) break;
      if (m % months === 0)
        ticks.push({ t, label: m === 0 ? yearTick.format(t) : monthTick.format(t) });
      m += 1;
    }
    return ticks;
  }
  const ticks = [];
  for (let y = new Date(start).getUTCFullYear() + 1; Date.UTC(y, 0, 1) <= end; y++) {
    ticks.push({ t: Date.UTC(y, 0, 1), label: String(y) });
  }
  return ticks;
}

function lowerBound(points, t) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle].date < t) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Monotone cubic Hermite spline path so the curve stays smooth without overshooting below zero. */
function smoothPath(coords) {
  const n = coords.length;
  if (!n) return "";
  if (n === 1) return `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
  if (n === 2) {
    return `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}L${coords[1][0].toFixed(1)},${coords[1][1].toFixed(1)}`;
  }
  const d = [];
  const dx = [];
  for (let i = 0; i < n - 1; i++) {
    const h = Math.max(0.001, coords[i + 1][0] - coords[i][0]);
    dx.push(h);
    d.push((coords[i + 1][1] - coords[i][1]) / h);
  }
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else m[i] = (d[i - 1] + d[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const s = a * a + b * b;
      if (s > 9) {
        const tau = 3 / Math.sqrt(s);
        m[i] = tau * a * d[i];
        m[i + 1] = tau * b * d[i];
      }
    }
  }
  let path = `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i];
    const [x0, y0] = coords[i];
    const [x1, y1] = coords[i + 1];
    const cx1 = x0 + h / 3;
    const cy1 = y0 + (m[i] * h) / 3;
    const cx2 = x1 - h / 3;
    const cy2 = y1 - (m[i + 1] * h) / 3;
    path += `C${cx1.toFixed(1)},${cy1.toFixed(1)},${cx2.toFixed(1)},${cy2.toFixed(1)},${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return path;
}

function useWidth() {
  const node = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = node.current;
    if (!el) return;
    setWidth(Math.round(el.clientWidth));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (typeof w === "number") {
        const rounded = Math.round(w);
        setWidth((prev) => (prev === rounded ? prev : rounded));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [node, width];
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e) => setReduced(e.matches);
    setReduced(mq.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener?.(onChange);
    return () => mq.removeListener?.(onChange);
  }, []);
  return reduced;
}

function useMorphCoords({
  coords,
  dates,
  width,
  granularity,
  isBrushingRef,
  reducedMotion,
}) {
  const [displayCoords, setDisplayCoords] = useState(coords);
  const renderedRef = useRef(coords);
  const prevSnapRef = useRef(null);
  const rafRef = useRef(null);

  useLayoutEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const nextSnap = { coords, dates, width, granularity };
    const prevSnap = prevSnapRef.current;
    prevSnapRef.current = nextSnap;

    const shouldMorph =
      typeof requestAnimationFrame === "function" &&
      canMorphCoords(prevSnap, nextSnap, {
        isBrushing: Boolean(isBrushingRef?.current),
        reducedMotion,
      });

    if (!shouldMorph) {
      renderedRef.current = coords;
      setDisplayCoords(coords);
      return;
    }

    const from =
      renderedRef.current.length === coords.length
        ? renderedRef.current
        : prevSnap.coords;
    const to = coords;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      if (elapsed >= MORPH_DURATION_MS) {
        renderedRef.current = to;
        setDisplayCoords(to);
        rafRef.current = null;
        return;
      }
      const frame = morphCoords(from, to, elapsed, MORPH_DURATION_MS);
      renderedRef.current = frame;
      setDisplayCoords(frame);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [coords, dates, width, granularity, reducedMotion, isBrushingRef]);

  return displayCoords.length === coords.length ? displayCoords : coords;
}

export default function BrushSeriesChart({
  points = [],
  overviewPoints = [],
  fullBounds,
  windowBounds,
  granularity = "month",
  label = "Spending over time",
  formatValue = (v) => String(v),
  formatTick = (v) => String(v),
  onWindowChange,
  onPointClick,
  onReset,
  integerTicks = false,
  height = 204,
  overviewHeight = 36,
  emptyLabel = "No activity recorded in this period.",
}) {
  const uid = useId();
  const [plot, width] = useWidth();
  const [strip, stripWidth] = useWidth();
  const tipRef = useRef(null);
  const touchActiveRef = useRef(false);
  const isBrushingRef = useRef(false);
  const reducedMotion = useReducedMotion();

  const [first, lastT] = fullBounds;
  const [start, end] = windowBounds;
  const minSpan = DAY;

  const empty = points.length === 0;
  const allZero = empty || points.every((p) => p.value === 0);

  const fit = ([s, e]) => {
    const total = Math.max(DAY, lastT - first);
    const span = clamp(e - s, Math.min(minSpan, total), total);
    const cs = clamp(s, first, lastT - span);
    return [cs, cs + span];
  };

  const commit = (next) => {
    onWindowChange?.(fit(next));
  };

  const span = Math.max(DAY, end - start);
  const minVal = points.reduce((m, p) => Math.min(m, p.value), 0);
  const maxVal = points.reduce((m, p) => Math.max(m, p.value), 0);
  const scale = niceRange(minVal, maxVal, integerTicks);
  const plotH = height;
  const bottomPad = BOTTOM;
  const ySpan = Math.max(1e-9, scale.max - scale.min);

  const x = (t) => {
    if (points.length === 1) return width / 2;
    const pFirst = points[0].date;
    const pLast = points[points.length - 1].date;
    const pSpan = Math.max(DAY, pLast - pFirst);
    return ((t - pFirst) / pSpan) * width;
  };
  const y = (val) => TOP + ((scale.max - val) / ySpan) * (plotH - TOP - bottomPad);
  const zeroY = y(0);

  const targetDates = useMemo(() => points.map((p) => p.date), [points]);
  const coords = useMemo(() => {
    if (!width || empty) return [];
    return points.map((p) => [x(p.date), y(p.value)]);
  }, [points, width, scale.min, scale.max, plotH]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayCoords = useMorphCoords({
    coords,
    dates: targetDates,
    width,
    granularity,
    isBrushingRef,
    reducedMotion,
  });
  const line = displayCoords.length ? smoothPath(displayCoords) : "";
  const endCoord =
    displayCoords.length >= 2 && !allZero
      ? displayCoords[displayCoords.length - 1]
      : null;

  const ticks = useMemo(() => {
    if (scale.step <= 0 || scale.max <= scale.min) return [];
    const count = Math.round((scale.max - scale.min) / scale.step);
    return Array.from({ length: count + 1 }, (_, i) => {
      const v = clean(scale.min + i * scale.step);
      return Object.is(v, -0) ? 0 : v;
    });
  }, [scale.min, scale.max, scale.step]);

  const xTicks = useMemo(() => {
    if (!width || empty) return [];
    const pFirst = points[0].date;
    const pLast = points[points.length - 1].date;
    if (pLast <= pFirst) return [{ t: pFirst, label: points[0].label }];
    return timeTicks(pFirst, pLast, width);
  }, [points, width, empty]);

  // Overview brush strip (always spans fullBounds)
  const ox = (t) => ((t - first) / Math.max(DAY, lastT - first)) * stripWidth;
  const overviewDates = useMemo(
    () => overviewPoints.map((p) => p.date),
    [overviewPoints],
  );
  const overviewTarget = useMemo(() => {
    if (!stripWidth || overviewPoints.length < 2) {
      return { coords: [], zeroY: overviewHeight };
    }
    const oMin = overviewPoints.reduce((m, p) => Math.min(m, p.value), 0);
    const oMax = overviewPoints.reduce((m, p) => Math.max(m, p.value), 0);
    const oScale = niceRange(oMin, oMax);
    const oSpan = Math.max(1e-9, oScale.max - oScale.min);
    const oBottom = oScale.min < 0 ? 4 : 0;
    const oy = (val) =>
      4 + ((oScale.max - val) / oSpan) * (overviewHeight - 4 - oBottom);
    return {
      coords: overviewPoints.map((p) => [ox(p.date), oy(p.value)]),
      zeroY: oy(0),
    };
  }, [overviewPoints, stripWidth, overviewHeight, first, lastT]); // eslint-disable-line react-hooks/exhaustive-deps
  const overviewDisplayCoords = useMorphCoords({
    coords: overviewTarget.coords,
    dates: overviewDates,
    width: stripWidth,
    granularity: "overview",
    isBrushingRef,
    reducedMotion,
  });
  const overview = useMemo(() => {
    if (!stripWidth || overviewDisplayCoords.length < 2) {
      return { line: "", area: "" };
    }
    const path = smoothPath(overviewDisplayCoords);
    const oZeroY = overviewTarget.zeroY;
    return {
      line: path,
      area: `${path}L${stripWidth},${oZeroY.toFixed(1)}L0,${oZeroY.toFixed(1)}Z`,
    };
  }, [overviewDisplayCoords, overviewTarget.zeroY, stripWidth]);

  const wx0 = clamp(ox(start), 0, stripWidth);
  const wx1 = clamp(ox(end), wx0, stripWidth);

  // Crosshair & tooltip
  const [active, setActive] = useState(null);
  useEffect(() => {
    setActive(null);
  }, [points]);
  const index = active !== null && active >= 0 && active < points.length ? active : null;
  const reading = index !== null ? points[index] : null;
  const cx = index !== null && coords[index] ? coords[index][0] : 0;
  const cy = index !== null && coords[index] ? coords[index][1] : 0;
  const scrubSessionRef = useRef({ lastIndex: null, moved: false });
  const isScrubbing =
    index !== null &&
    (scrubSessionRef.current.moved ||
      (scrubSessionRef.current.lastIndex !== null &&
        scrubSessionRef.current.lastIndex !== index));
  useEffect(() => {
    if (index === null) {
      scrubSessionRef.current = { lastIndex: null, moved: false };
    } else {
      const prev = scrubSessionRef.current;
      scrubSessionRef.current = {
        lastIndex: index,
        moved: prev.moved || (prev.lastIndex !== null && prev.lastIndex !== index),
      };
    }
  }, [index]);

  const [tipPos, setTipPos] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const bubble = tipRef.current;
    if (index === null || !bubble || !width) return;
    const tw = bubble.offsetWidth || 140;
    const th = bubble.offsetHeight || 52;
    let left = cx + GAP;
    if (left + tw > width) left = cx - GAP - tw;
    let topY = cy - th - GAP;
    if (topY < 0) topY = cy + GAP;
    setTipPos({
      left: clamp(left, 0, Math.max(0, width - tw)),
      top: clamp(topY, 0, Math.max(0, plotH - th)),
    });
  }, [index, cx, cy, width, plotH]);

  const nearest = (clientX) => {
    const rect = plot.current?.getBoundingClientRect();
    if (!rect?.width || empty) return null;
    if (points.length === 1) return 0;
    const pFirst = points[0].date;
    const pLast = points[points.length - 1].date;
    const t = pFirst + clamp((clientX - rect.left) / rect.width, 0, 1) * (pLast - pFirst);
    const at = clamp(lowerBound(points, t), 1, points.length - 1);
    return t - points[at - 1].date < points[at].date - t ? at - 1 : at;
  };

  const onPlotKey = (event) => {
    if (empty) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (index !== null) setActive(null);
      else onReset?.();
      return;
    }
    if (event.key === "Enter" && reading && granularity === "month") {
      event.preventDefault();
      onPointClick?.(reading);
      return;
    }
    const cur = index ?? points.length - 1;
    const next = {
      ArrowLeft: cur - 1,
      ArrowRight: index === null ? points.length - 1 : cur + 1,
      Home: 0,
      End: points.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(clamp(next, 0, points.length - 1));
  };

  // Overview brush pointer gestures (ported from Arc UI)
  const drag = useRef(null);
  const viewRef = useRef(windowBounds);
  useEffect(() => {
    viewRef.current = windowBounds;
  }, [windowBounds]);

  const toTime = (clientX) => {
    const rect = strip.current?.getBoundingClientRect();
    return rect?.width
      ? first + clamp((clientX - rect.left) / rect.width, 0, 1) * (lastT - first)
      : first;
  };

  const onStripDown = (event) => {
    if (event.button > 0 || lastT <= first) return;
    const rect = strip.current.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const grip = event.pointerType === "touch" ? 22 : GRIP;
    const mode =
      Math.abs(px - wx0) <= grip && px <= (wx0 + wx1) / 2
        ? "start"
        : Math.abs(px - wx1) <= grip
          ? "end"
          : px > wx0 && px < wx1
            ? "pan"
            : "new";
    isBrushingRef.current = true;
    drag.current = {
      mode,
      pointerX: event.clientX,
      from: viewRef.current,
      anchor: toTime(event.clientX),
      moved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onStripMove = (event) => {
    const current = drag.current;
    if (!current) return;
    if (!current.moved && Math.abs(event.clientX - current.pointerX) < 3) return;
    current.moved = true;
    const t = toTime(event.clientX);
    const shift = t - current.anchor;
    const [s, e] = current.from;
    const least = Math.min(minSpan, lastT - first);
    const next =
      current.mode === "pan"
        ? [s + shift, e + shift]
        : current.mode === "start"
          ? [clamp(t, first, e - least), e]
          : current.mode === "end"
            ? [s, clamp(t, s + least, lastT)]
            : [Math.min(current.anchor, t), Math.max(current.anchor, t)];
    if (current.mode === "new" && next[1] - next[0] < least) {
      if (t >= current.anchor) next[1] = next[0] + least;
      else next[0] = next[1] - least;
    }
    commit(next);
  };

  const onStripUp = () => {
    const current = drag.current;
    drag.current = null;
    isBrushingRef.current = false;
    if (!current || current.moved || current.mode !== "new") return;
    const half = (viewRef.current[1] - viewRef.current[0]) / 2;
    commit([current.anchor - half, current.anchor + half]);
  };

  const stepSize = Math.max(DAY, Math.round((lastT - first) / 24));
  const onHandleKey = (event, edge) => {
    const [s, e] = viewRef.current;
    const win = e - s;
    const big = event.shiftKey || event.key.startsWith("Page");
    const delta = {
      ArrowLeft: -1,
      ArrowDown: -1,
      PageDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageUp: 1,
    }[event.key];
    let next = null;
    if (event.key === "Escape" || event.key === "0") {
      event.preventDefault();
      onReset?.();
      return;
    } else if (edge === "window" && (event.key === "+" || event.key === "=")) {
      next = [s + win / 4, e - win / 4];
    } else if (edge === "window" && (event.key === "-" || event.key === "_")) {
      next = [s - win / 2, e + win / 2];
    } else if (event.key === "Home") {
      next =
        edge === "end"
          ? [s, s + Math.min(minSpan, lastT - first)]
          : [first, edge === "window" ? first + win : e];
    } else if (event.key === "End") {
      next =
        edge === "start"
          ? [e - Math.min(minSpan, lastT - first), e]
          : [edge === "window" ? lastT - win : s, lastT];
    } else if (delta) {
      const move =
        delta *
        (edge === "window"
          ? win * (big ? 0.4 : 0.1)
          : stepSize * (big ? 5 : 1));
      next =
        edge === "window"
          ? [s + move, e + move]
          : edge === "start"
            ? [Math.min(s + move, e - minSpan), e]
            : [s, Math.max(e + move, s + minSpan)];
    }
    if (!next) return;
    event.preventDefault();
    commit(next);
  };

  const windowText = `${shortDate.format(start)} to ${shortDate.format(end)}`;
  const canZoomMonth = granularity === "month" && Boolean(onPointClick);

  return (
    <figure className="spBrushFigure" aria-label={label}>
      <div
        className="spBrushChart"
        data-active={reading ? "true" : undefined}
      >
        <div
          ref={plot}
          className="spBrushPlot"
          style={{ height: plotH, cursor: canZoomMonth ? "pointer" : "crosshair" }}
          role="group"
          tabIndex={empty ? -1 : 0}
          aria-roledescription="chart"
          aria-label={`${label}, ${windowText}. Use left and right arrows to inspect${canZoomMonth ? ", Enter or click a month to zoom to days" : ""}.`}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse" || touchActiveRef.current) {
              setActive(nearest(e.clientX));
            }
          }}
          onPointerDown={(e) => {
            if (e.pointerType !== "mouse") {
              touchActiveRef.current = true;
              setActive(nearest(e.clientX));
            }
          }}
          onPointerUp={(e) => {
            if (e.pointerType !== "mouse") {
              touchActiveRef.current = false;
              setActive(null);
            }
          }}
          onPointerCancel={(e) => {
            if (e.pointerType !== "mouse") {
              touchActiveRef.current = false;
              setActive(null);
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
          }}
          onClick={(e) => {
            if (!canZoomMonth) return;
            const idx = nearest(e.clientX);
            if (idx !== null && points[idx]) {
              setActive(null);
              onPointClick(points[idx]);
            }
          }}
          onDoubleClick={() => onReset?.()}
          onKeyDown={onPlotKey}
          onBlur={() => setActive(null)}
          onFocus={(e) => {
            if (e.currentTarget.matches(":focus-visible") && !empty) {
              setActive((c) => c ?? points.length - 1);
            }
          }}
        >
          <svg
            className="spBrushSvg"
            width="100%"
            height={plotH}
            aria-hidden="true"
            focusable="false"
          >
            {ticks
              .filter((val) => val !== 0)
              .map((val) => (
              <line
                key={val}
                className="spBrushGrid"
                x1={0}
                x2="100%"
                y1={Math.round(y(val)) + 0.5}
                y2={Math.round(y(val)) + 0.5}
              />
            ))}
            <line
              className="spBrushBaseline"
              x1={0}
              x2="100%"
              y1={Math.min(plotH - 0.5, Math.round(zeroY) + 0.5)}
              y2={Math.min(plotH - 0.5, Math.round(zeroY) + 0.5)}
            />
            {line && <path className="spBrushLine" d={line} />}
            {displayCoords.length === 1 && points[0].value !== 0 && (
              <circle
                className="spBrushPoint"
                cx={displayCoords[0][0]}
                cy={displayCoords[0][1]}
                r={3.5}
              />
            )}
            {endCoord && (
              <circle
                className="spBrushEndDot"
                data-dim={reading ? "true" : undefined}
                cx={endCoord[0]}
                cy={endCoord[1]}
                r={2.75}
              />
            )}
            {reading && (
              <>
                <g
                  className="spBrushGuideX"
                  data-scrubbing={isScrubbing ? "true" : undefined}
                  style={{ transform: `translateX(${Math.round(cx) + 0.5}px)` }}
                >
                  <line
                    className="spBrushCrosshair"
                    x1={0}
                    x2={0}
                    y1={TOP}
                    y2={plotH - BOTTOM}
                  />
                </g>
                <g
                  className="spBrushGuideDot"
                  data-scrubbing={isScrubbing ? "true" : undefined}
                  style={{ transform: `translate(${cx}px, ${cy}px)` }}
                >
                  <circle className="spBrushDotHalo" cx={0} cy={0} r={9} />
                  <circle className="spBrushDot" cx={0} cy={0} r={4.25} />
                </g>
              </>
            )}
          </svg>

          {allZero && <p className="spBrushEmpty">{emptyLabel}</p>}

          {reading && (
            <div
              ref={tipRef}
              className="spBrushTooltip"
              data-scrubbing={isScrubbing ? "true" : undefined}
              style={{
                transform: `translate(${tipPos.left}px, ${tipPos.top}px)`,
              }}
            >
              <p className="spBrushTipTitle">{reading.label}</p>
              <p className="spBrushTipValue">{formatValue(reading.value)}</p>
              {canZoomMonth && (
                <p className="spBrushTipHint">Click to zoom</p>
              )}
            </div>
          )}
        </div>

        <div className="spBrushGutter" aria-hidden="true">
          {ticks.map((val) => (
            <span
              key={val}
              className="spBrushTick"
              style={{ top: y(val) }}
            >
              {formatTick(val)}
            </span>
          ))}
        </div>

        <div className="spBrushAxis" aria-hidden="true">
          {xTicks.map((tick) => (
            <span
              key={tick.t}
              className="spBrushAxisLabel"
              style={{ left: clamp(x(tick.t), 18, Math.max(18, width - 26)) }}
            >
              {tick.label}
            </span>
          ))}
        </div>

        {/* Interactive overview brush strip */}
        <div
          ref={strip}
          className="spBrushStrip"
          style={{ height: overviewHeight }}
          onPointerDown={onStripDown}
          onPointerMove={onStripMove}
          onPointerUp={onStripUp}
          onPointerCancel={onStripUp}
          onDoubleClick={() => onReset?.()}
        >
          <svg
            className="spBrushSvg"
            width="100%"
            height={overviewHeight}
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <clipPath id={`${uid}-win`}>
                <rect
                  x={wx0}
                  y={0}
                  width={Math.max(0, wx1 - wx0)}
                  height={overviewHeight}
                />
              </clipPath>
            </defs>
            {overview.area && (
              <path className="spBrushOverviewArea" d={overview.area} />
            )}
            {overview.line && (
              <path className="spBrushOverviewLine" d={overview.line} />
            )}
            <g clipPath={`url(#${uid}-win)`}>
              {overview.area && (
                <path className="spBrushOverviewAreaIn" d={overview.area} />
              )}
              {overview.line && (
                <path className="spBrushOverviewLineIn" d={overview.line} />
              )}
            </g>
          </svg>
          <div
            className="spBrushShade"
            data-edge="start"
            style={{ left: 0, width: wx0 }}
          />
          <div
            className="spBrushShade"
            data-edge="end"
            style={{ left: wx1, right: 0 }}
          />
          <div
            className="spBrushWindow"
            role="group"
            tabIndex={0}
            aria-label={`Selected range ${windowText}. Use arrow keys to pan, plus or minus to zoom, Escape to reset.`}
            style={{ left: wx0, width: Math.max(8, wx1 - wx0) }}
            onKeyDown={(e) => onHandleKey(e, "window")}
          />
          <div
            className="spBrushHandle"
            role="slider"
            tabIndex={0}
            aria-label="Range start date"
            aria-valuemin={first}
            aria-valuemax={end - minSpan}
            aria-valuenow={start}
            aria-valuetext={shortDate.format(start)}
            style={{ left: wx0 }}
            onKeyDown={(e) => onHandleKey(e, "start")}
          >
            <span className="spBrushGrip" />
          </div>
          <div
            className="spBrushHandle"
            role="slider"
            tabIndex={0}
            aria-label="Range end date"
            aria-valuemin={start + minSpan}
            aria-valuemax={lastT}
            aria-valuenow={end}
            aria-valuetext={shortDate.format(end)}
            style={{ left: wx1 }}
            onKeyDown={(e) => onHandleKey(e, "end")}
          >
            <span className="spBrushGrip" />
          </div>
        </div>
      </div>

      <span className="spSrOnly" aria-live="polite">
        {reading ? `${reading.label}, ${formatValue(reading.value)}` : ""}
      </span>
    </figure>
  );
}
