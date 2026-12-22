/**
 * Adapted from Bencho `BudgetDonut` (https://github.com/cabralorenzo/bencho)
 * Upstream path: blocks/budget-donut/BudgetDonut.tsx
 * License: MIT — Copyright (c) 2026 Lorenzo Cabra (see frontend/THIRD_PARTY_LICENSES.md)
 *
 * Glen adaptations:
 * - Zero-dependency React JSX (removed framer-motion) preserving Bencho's plain-SVG
 *   rounded-corner arc generator (`outline`) and custom rAF spring physics (`Spring`)
 * - Generalized to dynamic grouped slices (spend or request counts)
 * - Styled in Glen's warm earthy palette with sorted interactive legend rows
 */
import React, { useEffect, useMemo, useRef, useState } from "react";

const PALETTE = [
  "#ab4826", // terracotta
  "#627251", // sage
  "#c68b3c", // ochre
  "#7c5e4b", // warm umber
  "#4d6b7a", // muted slate
  "#a66858", // dusty clay
  "#887d6d", // stone
];

const SIZE = 200;
const CX = SIZE / 2;
const CY = SIZE / 2;
const OUTER_R = 82;
const HOLE_PCT = 64;
const ROUND = 6;
const GAP = 4;
const SWELL = 6;

const rad = (a) => ((a - 90) * Math.PI) / 180;
const line = (pts) =>
  pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(" L ");

/**
 * Rounded-corner ring slice path (ported from Bencho BudgetDonut `outline`).
 * Handles full-circle (single slice) and very narrow slivers safely.
 */
function slicePath(a0, a1, ri, ro) {
  const span = a1 - a0;
  if (span >= 359.5) {
    // Full ring via two semicircles
    return [
      `M ${CX} ${CY - ro}`,
      `A ${ro} ${ro} 0 1 1 ${CX} ${CY + ro}`,
      `A ${ro} ${ro} 0 1 1 ${CX} ${CY - ro}`,
      `M ${CX} ${CY - ri}`,
      `A ${ri} ${ri} 0 1 0 ${CX} ${CY + ri}`,
      `A ${ri} ${ri} 0 1 0 ${CX} ${CY - ri}`,
      "Z",
    ].join(" ");
  }

  // Clamp corner radius & gap for narrow slices so asin stays in [-1, 1]
  const halfRad = (span * Math.PI) / 360;
  const maxOff = Math.sin(halfRad * 0.85) * ri;
  const gap = Math.min(GAP, Math.max(0.6, maxOff * 0.6));
  const c = Math.min(ROUND, Math.max(0.5, maxOff - gap / 2));
  const off = gap / 2 + c;
  const sinO = Math.min(0.95, off / Math.max(1, ro - c));
  const sinI = Math.min(0.95, off / Math.max(1, ri + c));

  const A = rad(a0);
  const B = rad(a1);
  const Q = Math.PI / 2;
  const go = Math.asin(sinO);
  const gi = Math.asin(sinI);

  if (B - A <= go * 2 + 0.02 || B - A <= gi * 2 + 0.02) {
    // Simple sharp arc fallback for ultra-thin slices
    const large = span > 180 ? 1 : 0;
    const x0 = CX + ro * Math.cos(A);
    const y0 = CY + ro * Math.sin(A);
    const x1 = CX + ro * Math.cos(B);
    const y1 = CY + ro * Math.sin(B);
    const x2 = CX + ri * Math.cos(B);
    const y2 = CY + ri * Math.sin(B);
    const x3 = CX + ri * Math.cos(A);
    const y3 = CY + ri * Math.sin(A);
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${ro} ${ro} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)} A ${ri} ${ri} 0 ${large} 0 ${x3.toFixed(2)} ${y3.toFixed(2)} Z`;
  }

  const out = [];
  const bend = (x, y, rr, from, to, n) => {
    const steps = Math.max(2, n);
    for (let k = 0; k <= steps; k++) {
      const t = from + ((to - from) * k) / steps;
      out.push([CX + x + rr * Math.cos(t), CY + y + rr * Math.sin(t)]);
    }
  };
  const at = (t, rr) => [rr * Math.cos(t), rr * Math.sin(t)];

  bend(...at(A + go, ro - c), c, A - Q, A + go, 5);
  bend(0, 0, ro, A + go, B - go, Math.ceil(span / 4));
  bend(...at(B - go, ro - c), c, B - go, B + Q, 5);
  bend(...at(B - gi, ri + c), c, B + Q, B - gi + Math.PI, 5);
  bend(0, 0, ri, B - gi, A + gi, Math.ceil(span / 4));
  bend(...at(A + gi, ri + c), c, A + gi - Math.PI, A - Q, 5);

  return `M ${line(out)} Z`;
}

const settle = (s) => Math.abs(s.x - s.to) < 0.001 && Math.abs(s.v) < 0.001;

export default function DonutBreakdown({
  slices = [],
  selectedKey = null,
  onSelect,
  totalLabel = "Selected",
  formatCenter,
  formatRowValue,
  formatRowMeta,
  emptyLabel = "No breakdown available for this selection.",
}) {
  const [hotKey, setHotKey] = useState(null);
  const [, setFrame] = useState(0);
  const liftMap = useRef(new Map());
  const hovMap = useRef(new Map());
  const raf = useRef(0);

  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const ensureSpring = (map, key, target) => {
    let s = map.get(key);
    if (!s) {
      s = { x: reduced ? target : 0, v: 0, to: target };
      map.set(key, s);
    } else {
      s.to = target;
      if (reduced) {
        s.x = target;
        s.v = 0;
      }
    }
    return s;
  };

  const kick = () => {
    if (reduced || raf.current) return;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      let moving = false;
      const run = (s, k, c) => {
        for (let n = 0; n < 2; n++) {
          const a = -k * (s.x - s.to) - c * s.v;
          s.v += a * (dt / 2);
          s.x += s.v * (dt / 2);
        }
        if (settle(s)) {
          s.x = s.to;
          s.v = 0;
        } else {
          moving = true;
        }
      };
      liftMap.current.forEach((s) => run(s, 320, 22));
      hovMap.current.forEach((s) => run(s, 500, 40));
      setFrame((f) => f + 1);
      raf.current = moving ? requestAnimationFrame(step) : 0;
    };
    raf.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    for (const s of slices) {
      ensureSpring(liftMap.current, s.key, selectedKey === s.key ? 1 : 0);
      ensureSpring(hovMap.current, s.key, hotKey === s.key ? 1 : 0);
    }
    kick();
  }, [slices, selectedKey, hotKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const spans = useMemo(() => {
    let angle = 0;
    return slices.map((s) => {
      const start = angle;
      angle += s.share * 360;
      return [start, angle];
    });
  }, [slices]);

  if (!slices.length) {
    return <p className="spDonutEmpty">{emptyLabel}</p>;
  }

  const selectedSlice = slices.find((s) => s.key === selectedKey) || null;
  const centerPrimary = formatCenter
    ? formatCenter(selectedSlice)
    : selectedSlice
      ? selectedSlice.label
      : totalLabel;
  const centerSub = selectedSlice ? selectedSlice.label : totalLabel;

  const toggle = (key) => {
    onSelect?.(selectedKey === key ? null : key);
  };

  return (
    <div className="spDonutLayout">
      <div
        className="spDonutPlot"
        onPointerLeave={() => setHotKey(null)}
        onClick={() => selectedKey && onSelect?.(null)}
      >
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={
            selectedSlice
              ? `${selectedSlice.label}: ${centerPrimary}`
              : `${totalLabel}: ${centerPrimary}`
          }
        >
          {slices.map((s, i) => {
            const [a0, a1] = spans[i];
            const L = liftMap.current.get(s.key)?.x || 0;
            const H = (hovMap.current.get(s.key)?.x || 0) * (1 - Math.min(1, Math.max(0, L)));
            const ro = OUTER_R + L * SWELL + H * 2.5;
            const ri = (OUTER_R * HOLE_PCT) / 100;
            const color = PALETTE[i % PALETTE.length];
            const dim = selectedKey !== null && selectedKey !== s.key;
            return (
              <path
                key={s.key}
                className="spDonutSlice"
                d={slicePath(a0, a1, ri, ro)}
                style={{ "--slice-color": color }}
                data-dim={dim ? "true" : undefined}
                onPointerEnter={() => setHotKey(s.key)}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(s.key);
                }}
              />
            );
          })}
        </svg>
        <div className="spDonutCenter">
          <strong className="spDonutFigure">{centerPrimary}</strong>
          <span className="spDonutCaption" title={centerSub}>
            {centerSub}
          </span>
        </div>
      </div>

      <div className="spDonutLegend" role="listbox" aria-label="Breakdown categories">
        {slices.map((s, i) => {
          const color = PALETTE[i % PALETTE.length];
          const isSelected = selectedKey === s.key;
          const dim = selectedKey !== null && !isSelected;
          const pct = Math.round(s.share * 100);
          return (
            <button
              key={s.key}
              type="button"
              role="option"
              aria-selected={isSelected}
              className="spLegendRow"
              data-dim={dim ? "true" : undefined}
              style={{ "--slice-color": color }}
              onClick={() => toggle(s.key)}
              onPointerEnter={() => setHotKey(s.key)}
              onPointerLeave={() => setHotKey(null)}
            >
              <span className="spLegendDot" aria-hidden="true" />
              <span className="spLegendName">
                <span>{s.label}</span>
                {s.hasRepeat && <em className="spRepeatTag">Repeat</em>}
              </span>
              <span className="spLegendMeta">
                {formatRowMeta ? formatRowMeta(s, pct) : `${pct}%`}
              </span>
              <b className="spLegendVal">
                {formatRowValue ? formatRowValue(s) : s.amount}
              </b>
            </button>
          );
        })}
      </div>
    </div>
  );
}
