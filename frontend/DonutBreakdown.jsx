/**
 * Adapted from Bencho `BudgetDonut` (https://github.com/cabralorenzo/bencho)
 * Upstream path: blocks/budget-donut/BudgetDonut.tsx
 * License: MIT — Copyright (c) 2026 Lorenzo Cabra (see frontend/THIRD_PARTY_LICENSES.md)
 *
 * Glen adaptations:
 * - Zero-dependency React JSX (removed framer-motion) preserving Bencho's plain-SVG
 *   rounded-corner arc generator (`outline`) and custom rAF spring physics (`Spring`)
 * - Critically-damped spring interpolation when regrouping dimensions (no jitter, reduced motion)
 * - Compact single-group summary (avoids 1-slice rings) and signed diverging bars for net credits
 * - Styled in Glen's warm earthy palette with compact interactive legend rows
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const PALETTE = [
  "#ab4826", // terracotta
  "#627251", // sage
  "#c68b3c", // ochre
  "#7c5e4b", // warm umber
  "#4d6b7a", // muted slate
  "#a66858", // dusty clay
  "#887d6d", // stone
];

const SIZE = 168;
const CX = SIZE / 2;
const CY = SIZE / 2;
const OUTER_R = 68;
const HOLE_PCT = 64;
const ROUND = 5;
const GAP = 3.5;
const SWELL = 5;

const rad = (a) => ((a - 90) * Math.PI) / 180;
const line = (pts) =>
  pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(" L ");

/**
 * Rounded-corner ring slice path (ported from Bencho BudgetDonut `outline`).
 * Handles full-circle and very narrow slivers safely.
 */
function slicePath(a0, a1, ri, ro) {
  const span = a1 - a0;
  if (span <= 0.25) return "";
  if (span >= 359.5) {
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
  const gap = Math.min(GAP, Math.max(0.5, maxOff * 0.6));
  const c = Math.min(ROUND, Math.max(0.4, maxOff - gap / 2));
  const off = gap / 2 + c;
  const sinO = Math.min(0.95, off / Math.max(1, ro - c));
  const sinI = Math.min(0.95, off / Math.max(1, ri + c));

  const A = rad(a0);
  const B = rad(a1);
  const Q = Math.PI / 2;
  const go = Math.asin(sinO);
  const gi = Math.asin(sinI);

  if (B - A <= go * 2 + 0.02 || B - A <= gi * 2 + 0.02) {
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

function computeSpans(slices) {
  let angle = 0;
  return slices.map((s) => {
    const start = angle;
    angle += s.share * 360;
    return [start, angle];
  });
}

export default function DonutBreakdown({
  slices = [],
  adjustments = [],
  signedRows = [],
  maxAbsCents = 0,
  selectedKey = null,
  onSelect,
  dimensionPlural = "groups",
  formatRowValue,
  formatRowMeta,
  formatSignedValue,
  formatSingleMeta,
  emptyLabel = "No breakdown available for this period.",
  maxVisibleRows = 5,
}) {
  const [hotKey, setHotKey] = useState(null);
  const [showAllRows, setShowAllRows] = useState(false);
  const [, setFrame] = useState(0);
  const liftMap = useRef(new Map());
  const hovMap = useRef(new Map());
  const morphSpring = useRef({ x: 1, v: 0, to: 1 });
  const prevSpansRef = useRef([]);
  const currSpansRef = useRef([]);
  const prevSigRef = useRef("");
  const raf = useRef(0);

  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const hasNetCredits = adjustments.length > 0 && signedRows.length > 0;
  const targetSpans = useMemo(() => computeSpans(slices), [slices]);

  const spansSignature = useMemo(
    () =>
      slices
        .map((s) => `${s.key}:${Math.round(s.share * 10000)}`)
        .join("|"),
    [slices],
  );

  // Reset legend expansion when grouping changes
  useEffect(() => {
    setShowAllRows(false);
    setHotKey(null);
  }, [spansSignature]);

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
      // Critically damped morph spring for smooth regrouping without overshoot/jitter
      run(morphSpring.current, 260, 32);
      liftMap.current.forEach((s) => run(s, 320, 28));
      hovMap.current.forEach((s) => run(s, 480, 40));
      setFrame((f) => f + 1);
      raf.current = moving ? requestAnimationFrame(step) : 0;
    };
    raf.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (prevSigRef.current && prevSigRef.current !== spansSignature) {
      prevSpansRef.current = currSpansRef.current.length
        ? currSpansRef.current
        : targetSpans;
      if (reduced) {
        morphSpring.current = { x: 1, v: 0, to: 1 };
      } else {
        morphSpring.current = { x: 0, v: 0, to: 1 };
      }
    } else if (!prevSigRef.current) {
      prevSpansRef.current = targetSpans;
      morphSpring.current = { x: 1, v: 0, to: 1 };
    }
    prevSigRef.current = spansSignature;

    for (const s of slices) {
      ensureSpring(liftMap.current, s.key, selectedKey === s.key ? 1 : 0);
      ensureSpring(hovMap.current, s.key, hotKey === s.key ? 1 : 0);
    }
    kick();
  }, [spansSignature, slices, selectedKey, hotKey, targetSpans]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const toggle = (key) => {
    onSelect?.(selectedKey === key ? null : key);
  };

  // 1. Signed breakdown bars when net credits/reversals exist (no "excluded from ring" prose)
  if (hasNetCredits) {
    const scaleMax = Math.max(1, maxAbsCents);
    const visibleSigned = showAllRows
      ? signedRows
      : signedRows.slice(0, maxVisibleRows);
    const hiddenCount = Math.max(0, signedRows.length - visibleSigned.length);

    return (
      <div className="spSignedWrap">
        <div
          className="spSignedBars"
          role="listbox"
          aria-label="Signed spending breakdown"
        >
          {visibleSigned.map((row) => {
            const isCredit = row.cents < 0;
            const isSelected = selectedKey === row.key;
            const dim = selectedKey !== null && !isSelected;
            const pctWidth = Math.max(
              4,
              Math.round((Math.abs(row.cents) / scaleMax) * 100),
            );
            return (
              <button
                key={row.key}
                type="button"
                role="option"
                aria-selected={isSelected}
                className="spSignedRow"
                data-credit={isCredit ? "true" : undefined}
                data-dim={dim ? "true" : undefined}
                onClick={() => toggle(row.key)}
              >
                <span className="spSignedHead">
                  <span className="spSignedLabel" title={row.label}>
                    {row.label}
                  </span>
                  <b className="spSignedVal">
                    {formatSignedValue ? formatSignedValue(row) : row.amount}
                  </b>
                </span>
                <span className="spSignedTrack" aria-hidden="true">
                  <span className="spSignedHalf spSignedNeg">
                    {isCredit && (
                      <span
                        className="spSignedFill spSignedFillNeg"
                        style={{ width: `${pctWidth}%` }}
                      />
                    )}
                  </span>
                  <span className="spSignedZero" />
                  <span className="spSignedHalf spSignedPos">
                    {!isCredit && (
                      <span
                        className="spSignedFill spSignedFillPos"
                        style={{ width: `${pctWidth}%` }}
                      />
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {signedRows.length > maxVisibleRows && (
          <button
            type="button"
            className="spMoreToggle"
            onClick={() => setShowAllRows((v) => !v)}
          >
            {showAllRows ? (
              <>
                Show fewer <ChevronUp size={13} />
              </>
            ) : (
              <>
                Show {hiddenCount} more{" "}
                <ChevronDown size={13} />
              </>
            )}
          </button>
        )}
      </div>
    );
  }

  // 2. Empty state
  if (!slices.length) {
    return <p className="spDonutEmpty">{emptyLabel}</p>;
  }

  // 3. Single-group summary (never render a pointless 1-slice donut or repeat the headline total)
  if (slices.length === 1) {
    const only = slices[0];
    const isSelected = selectedKey === only.key;
    const singleMeta = formatSingleMeta
      ? formatSingleMeta(only)
      : formatRowMeta
        ? formatRowMeta(only, 100)
        : "100%";
    return (
      <div className="spSingleWrap">
        <button
          type="button"
          className="spSingleCard"
          aria-pressed={isSelected}
          style={{ "--slice-color": PALETTE[0] }}
          onClick={() => toggle(only.key)}
        >
          <span className="spLegendDot" aria-hidden="true" />
          <span className="spSingleBody">
            <span className="spSingleName" title={only.label}>
              {only.label}
            </span>
            {singleMeta && <span className="spSingleMeta">{singleMeta}</span>}
          </span>
        </button>
      </div>
    );
  }

  // 4. Multi-slice Bencho Donut + compact legend
  const t = morphSpring.current.x;
  const renderedSpans = targetSpans.map(([to0, to1], i) => {
    const prev = prevSpansRef.current[i];
    if (!prev) {
      const mid = (to0 + to1) / 2;
      return [mid + (to0 - mid) * t, mid + (to1 - mid) * t];
    }
    return [prev[0] + (to0 - prev[0]) * t, prev[1] + (to1 - prev[1]) * t];
  });
  currSpansRef.current = renderedSpans;

  const activeSlice =
    slices.find((s) => s.key === hotKey) ||
    slices.find((s) => s.key === selectedKey) ||
    null;

  // Center readout never repeats the top-level headline total
  const centerPrimary = activeSlice
    ? `${Math.round(activeSlice.share * 100)}%`
    : String(slices.length);
  const centerSub = activeSlice ? activeSlice.label : dimensionPlural;

  // Ensure selected row stays visible even when legend is collapsed
  const visibleSlices = showAllRows
    ? slices
    : slices.filter((s, idx) => idx < maxVisibleRows || s.key === selectedKey);
  const hiddenCount = Math.max(0, slices.length - visibleSlices.length);

  return (
    <div className="spDonutLayout">
      <div className="spDonutStage">
        <div
          className="spDonutPlot"
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setHotKey(null);
          }}
          onClick={() => selectedKey && onSelect?.(null)}
        >
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={
            activeSlice
              ? `${activeSlice.label}: ${Math.round(activeSlice.share * 100)}%`
              : `${slices.length} ${dimensionPlural}`
          }
        >
          {slices.map((s, i) => {
            const [a0, a1] = renderedSpans[i] || targetSpans[i];
            const L = liftMap.current.get(s.key)?.x || 0;
            const H =
              (hovMap.current.get(s.key)?.x || 0) *
              (1 - Math.min(1, Math.max(0, L)));
            const ro = OUTER_R + L * SWELL + H * 2.2;
            const ri = (OUTER_R * HOLE_PCT) / 100;
            const color = PALETTE[i % PALETTE.length];
            const dim = selectedKey !== null && selectedKey !== s.key;
            const d = slicePath(a0, a1, ri, ro);
            if (!d) return null;
            return (
              <path
                key={s.key}
                className="spDonutSlice"
                d={d}
                style={{ "--slice-color": color }}
                data-dim={dim ? "true" : undefined}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHotKey(s.key);
                }}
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
      </div>

      <div className="spLegendWrap">
        <div
          className="spDonutLegend"
          role="listbox"
          aria-label={`Breakdown by ${dimensionPlural}`}
        >
          {visibleSlices.map((s) => {
            const origIndex = slices.findIndex((item) => item.key === s.key);
            const color = PALETTE[origIndex % PALETTE.length];
            const isSelected = selectedKey === s.key;
            const dim = selectedKey !== null && !isSelected;
            const pct = Math.round(s.share * 100);
            const metaText = formatRowMeta ? formatRowMeta(s, pct) : `${pct}%`;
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
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHotKey(s.key);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") setHotKey(null);
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible")) setHotKey(s.key);
                }}
                onBlur={() => setHotKey(null)}
              >
                <span className="spLegendDot" aria-hidden="true" />
                <span className="spLegendName" title={s.label}>
                  {s.label}
                </span>
                {metaText && <span className="spLegendMeta">{metaText}</span>}
                <b className="spLegendVal">
                  {formatRowValue ? formatRowValue(s) : s.amount}
                </b>
              </button>
            );
          })}
        </div>

        {slices.length > maxVisibleRows && (
          <button
            type="button"
            className="spMoreToggle"
            onClick={() => setShowAllRows((v) => !v)}
          >
            {showAllRows ? (
              <>
                Show fewer <ChevronUp size={13} />
              </>
            ) : (
              <>
                Show {hiddenCount} more{" "}
                <ChevronDown size={13} />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
