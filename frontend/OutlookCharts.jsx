import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  ReferenceArea,
  ReferenceDot,
} from "recharts";
import { RotateCcw } from "lucide-react";
import { money, date } from "./common";
import { formatAxisCurrency } from "./owner";
import { useCompactChart } from "./Analytics.jsx";
import {
  buildValuationSensitivity,
  capIndexFromPointer,
  formatCapRate,
  stepIndex,
  timelineTicks,
  toggleGrowthSeries,
  visibleGrowthSeries,
} from "./outlook";
import "./investment.css";

const usd = (n) => money(Math.round(n));
const signedMoney = (n) =>
  n === null || n === undefined
    ? "—"
    : `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n))}`;
const signedUsd = (n) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${usd(Math.abs(n))}`;

function clampIndex(clientX, rect, last, leftInset, rightInset) {
  if (last <= 0) return 0;
  const usable = Math.max(1, rect.width - leftInset - rightInset);
  const ratio = (clientX - rect.left - leftInset) / usable;
  return Math.max(0, Math.min(last, Math.round(ratio * last)));
}

/**
 * Interactive Property Value & Equity timeline.
 * Adapted from:
 * - kuratlielia/uiarc (MIT): role="slider" keyboard/pointer scrubber & series toggle pattern
 * - legions-developer/evilcharts (MIT): Recharts Area gradient fills & dashed comparison stroke
 */
export function GrowthTimelineChart({ timeline, horizon }) {
  const id = useId().replace(/:/g, "");
  const compact = useCompactChart();
  const plotRef = useRef(null);

  const { points, complete, unknownCount, hasNegativeEquity, domain } = timeline;
  const last = Math.max(0, points.length - 1);

  const [pinned, setPinned] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [hiddenSeries, setHiddenSeries] = useState([]);

  useEffect(() => {
    setPinned(null);
    setHovered(null);
  }, [horizon, points.length]);

  const activeIdx =
    hovered !== null
      ? Math.min(hovered, last)
      : pinned !== null
        ? Math.min(pinned, last)
        : last;
  const active = points[activeIdx] || points[last];
  const todayPt = points[0];

  useEffect(() => {
    if (!complete) {
      setHiddenSeries((prev) => prev.filter((k) => k !== "value"));
    }
  }, [complete]);

  const visibleSeries = useMemo(
    () => visibleGrowthSeries(hiddenSeries, complete),
    [hiddenSeries, complete],
  );
  const isVisible = (key) => visibleSeries.includes(key);
  const toggleSeries = (key) => {
    setHiddenSeries((prev) => toggleGrowthSeries(prev, key, complete));
  };

  const ticks = useMemo(
    () => timelineTicks(points, compact),
    [points, compact],
  );
  const tickMap = useMemo(
    () => new Map(points.map((p) => [p.key, p.shortLabel])),
    [points],
  );

  const leftInset = compact ? 44 : 52;
  const rightInset = 10;

  const pointFromClientX = (clientX) => {
    const el = plotRef.current;
    if (!el) return last;
    return clampIndex(
      clientX,
      el.getBoundingClientRect(),
      last,
      leftInset,
      rightInset,
    );
  };

  const handleKeyDown = (e) => {
    const next = stepIndex(pinned, e.key, last, last);
    if (next === undefined) return;
    e.preventDefault();
    setHovered(null);
    setPinned(next);
  };

  const handlePointerDown = (e) => {
    if (e.pointerType !== "mouse") {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const idx = pointFromClientX(e.clientX);
    setPinned(idx);
    setHovered(null);
  };

  const handlePointerMove = (e) => {
    if (e.pointerType !== "mouse" && !e.buttons) return;
    const idx = pointFromClientX(e.clientX);
    if (e.pointerType === "mouse") {
      setHovered(idx);
    } else {
      setPinned(idx);
    }
  };

  const valDelta = Math.round((active.value - todayPt.value) * 100) / 100;
  const eqDelta =
    complete && active.equity !== null && todayPt.equity !== null
      ? Math.round((active.equity - todayPt.equity) * 100) / 100
      : null;
  const debtDelta =
    complete && active.debt !== null && todayPt.debt !== null
      ? Math.round((active.debt - todayPt.debt) * 100) / 100
      : null;

  const valueText = complete
    ? `${active.fullLabel}: Value ${money(active.value)}, Equity ${money(active.equity)}, Debt ${money(active.debt)}`
    : `${active.fullLabel}: Value ${money(active.value)}, Debt and equity unavailable until financing is added`;

  const seriesMeta = [
    {
      key: "value",
      label: "Value",
      color: "#b6552d",
      dashed: false,
      available: true,
      valueText: money(active.value),
      deltaText: active.isToday || valDelta === 0 ? null : signedMoney(valDelta),
      negative: false,
    },
    {
      key: "equity",
      label: "Equity",
      color: hasNegativeEquity && active.equity < 0 ? "#a3371c" : "#5b6e49",
      dashed: false,
      available: complete,
      valueText: complete ? money(active.equity) : "—",
      deltaText:
        complete && !active.isToday && eqDelta !== 0
          ? signedMoney(eqDelta)
          : null,
      negative: Boolean(complete && active.equity < 0),
    },
    {
      key: "debt",
      label: "Debt",
      color: "#7c6d5f",
      dashed: true,
      available: complete,
      valueText: complete ? money(active.debt) : "—",
      deltaText: complete
        ? todayPt.debt === 0 && active.debt === 0
          ? "No loan"
          : active.isToday || debtDelta === 0
            ? null
            : signedMoney(debtDelta)
        : null,
      negative: false,
    },
  ];

  return (
    <div className="outlookTimeline">
      <div className="outlookHead">
        <div className="outlookPeriod">
          <div className="outlookPeriodMeta">
            <span className="outlookPill">
              {active.isToday
                ? "Today"
                : active.isTarget
                  ? `In ${horizon} mo · ${date(active.day)}`
                  : `${active.fullLabel} · ${date(active.day)}`}
            </span>
            {!complete && (
              <span className="outlookNote">
                Add financing for {unknownCount}{" "}
                {unknownCount === 1 ? "property" : "properties"} for equity
                &amp; debt
              </span>
            )}
          </div>
          {pinned !== null && pinned !== last && (
            <button
              type="button"
              className="outlookReset"
              onClick={() => {
                setPinned(null);
                setHovered(null);
              }}
            >
              <RotateCcw size={12} aria-hidden="true" />
              Horizon
            </button>
          )}
        </div>

        <div
          className="outlookLegend"
          role="group"
          aria-label="Property growth series"
          aria-live="polite"
        >
          {seriesMeta.map((s) => (
            <button
              key={s.key}
              type="button"
              className="outlookToggle outlookMetric"
              aria-pressed={s.available ? isVisible(s.key) : false}
              disabled={!s.available}
              onClick={() => toggleSeries(s.key)}
            >
              <span className="outlookToggleHead">
                <span
                  className="outlookSwatch"
                  data-dashed={s.dashed ? "" : undefined}
                  style={{ "--series": s.color }}
                  aria-hidden="true"
                />
                <span className="outlookToggleLabel">{s.label}</span>
              </span>
              <strong className={s.negative ? "neg" : ""}>{s.valueText}</strong>
              {s.deltaText && <small>{s.deltaText}</small>}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={plotRef}
        className="outlookPlot"
        role="slider"
        tabIndex={0}
        aria-label="Property value and equity timeline. Use Left and Right arrows to inspect each month."
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={activeIdx + 1}
        aria-valuetext={valueText}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHovered(null)}
        onBlur={() => setHovered(null)}
      >
        <ResponsiveContainer width="100%" height={compact ? 196 : 224}>
          <AreaChart
            data={points}
            margin={{ left: 0, right: rightInset, top: 10, bottom: 2 }}
          >
            <defs>
              <linearGradient id={`${id}-val`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b6552d" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#b6552d" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id={`${id}-eq`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5b6e49" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#5b6e49" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#ece6dd"
              strokeDasharray="2 4"
            />
            <XAxis
              dataKey="key"
              ticks={ticks}
              interval={0}
              tickFormatter={(k) => tickMap.get(k) || k}
              tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
              tickLine={false}
              axisLine={false}
              dy={4}
            />
            <YAxis
              width={leftInset}
              domain={domain}
              tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatAxisCurrency}
            />
            <ReferenceLine
              y={0}
              stroke={hasNegativeEquity ? "#b88a78" : "#d8cfc3"}
              strokeWidth={hasNegativeEquity ? 1.25 : 1}
            />
            <ReferenceLine
              x={active.key}
              stroke="#9b8b7c"
              strokeDasharray="3 3"
            />
            {isVisible("value") && (
              <Area
                type="monotone"
                dataKey="value"
                name="Value"
                stroke="#b6552d"
                strokeWidth={2.2}
                fill={`url(#${id}-val)`}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {complete && isVisible("equity") && (
              <Area
                type="monotone"
                dataKey="equity"
                name="Equity"
                stroke="#5b6e49"
                strokeWidth={2.2}
                fill={`url(#${id}-eq)`}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {complete && isVisible("debt") && (
              <Area
                type="monotone"
                dataKey="debt"
                name="Debt"
                stroke="#7c6d5f"
                strokeWidth={1.75}
                strokeDasharray="5 4"
                fill="none"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {isVisible("value") && (
              <ReferenceDot
                x={active.key}
                y={active.value}
                r={4.5}
                fill="#fffdf9"
                stroke="#b6552d"
                strokeWidth={2.2}
                isFront
              />
            )}
            {complete && isVisible("equity") && active.equity !== null && (
              <ReferenceDot
                x={active.key}
                y={active.equity}
                r={4.5}
                fill="#fffdf9"
                stroke={active.equity < 0 ? "#a3371c" : "#5b6e49"}
                strokeWidth={2.2}
                isFront
              />
            )}
            {complete && isVisible("debt") && active.debt !== null && (
              <ReferenceDot
                x={active.key}
                y={active.debt}
                r={3.5}
                fill="#fffdf9"
                stroke="#7c6d5f"
                strokeWidth={2}
                isFront
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Interactive Valuation Cap-Rate Sensitivity Range visual.
 * Replaces separate estimate/NOI/cap tiles + repeated sensitivity prose with
 * one dominant value and an interactive cap-rate sensitivity curve.
 * Exploring cap rates is strictly illustrative and never mutates saved models.
 */
export function ValuationRangeChart({
  appraisal: a,
  savedAppraisal,
  model,
  saved,
  dirty,
}) {
  const id = useId().replace(/:/g, "");
  const compact = useCompactChart();
  const plotRef = useRef(null);

  const curve = useMemo(
    () => buildValuationSensitivity(a, savedAppraisal),
    [a, savedAppraisal],
  );

  const [explored, setExplored] = useState(null);
  const [hovered, setHovered] = useState(null);

  // Reset illustrative exploration whenever underlying model inputs change
  const modelKey = `${a.cap ?? ""}:${a.noi ?? ""}:${a.lowRate ?? ""}:${a.highRate ?? ""}`;
  useEffect(() => {
    setExplored(null);
    setHovered(null);
  }, [modelKey]);

  const last = Math.max(0, curve.points.length - 1);
  const activeIdx = curve.ready
    ? hovered !== null
      ? Math.min(hovered, last)
      : explored !== null
        ? Math.min(explored, last)
        : curve.baseIndex
    : 0;
  const active = curve.ready ? curve.points[activeIdx] : null;
  const isIllustrative = Boolean(active && !active.isBase);

  const leftInset = compact ? 44 : 52;
  const rightInset = 12;

  const pointFromClientX = (clientX) => {
    const el = plotRef.current;
    if (!el || !curve.ready) return 0;
    return capIndexFromPointer(
      curve.points,
      clientX,
      el.getBoundingClientRect(),
      leftInset,
      rightInset,
    );
  };

  const handleKeyDown = (e) => {
    if (!curve.ready) return;
    const next = stepIndex(explored, e.key, last, curve.baseIndex);
    if (next === undefined) return;
    e.preventDefault();
    setHovered(null);
    setExplored(next === curve.baseIndex ? null : next);
  };

  const handlePointerDown = (e) => {
    if (!curve.ready) return;
    if (e.pointerType !== "mouse") {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const idx = pointFromClientX(e.clientX);
    setExplored(idx === curve.baseIndex ? null : idx);
    setHovered(null);
  };

  const handlePointerMove = (e) => {
    if (!curve.ready) return;
    if (e.pointerType !== "mouse" && !e.buttons) return;
    const idx = pointFromClientX(e.clientX);
    if (e.pointerType === "mouse") {
      setHovered(idx);
    } else {
      setExplored(idx === curve.baseIndex ? null : idx);
    }
  };

  const displayValue = active ? active.value : a.value ? Math.round(a.value) : null;
  const emptyReason = !model.cost
    ? "Enter annual operating costs."
    : a.noi <= 0
      ? "A positive NOI is needed."
      : "Add comparable sales or a market cap rate.";

  const statusText = isIllustrative
    ? "Illustrative"
    : dirty
      ? "Unsaved"
      : saved?.updated
        ? `Saved · ${date(saved.updated)}`
        : "Base estimate";

  const showSavedMarker =
    curve.ready &&
    dirty &&
    curve.savedIndex >= 0 &&
    curve.savedIndex !== curve.baseIndex;

  return (
    <section className="estimate valCard">
      <div className="valHero">
        <div className="valHeroTop">
          <span>Estimated value</span>
          <div className="valBadges">
            <span
              className={
                isIllustrative
                  ? "valBadge illustrative"
                  : dirty
                    ? "valBadge draft"
                    : "valBadge saved"
              }
            >
              {statusText}
            </span>
            {isIllustrative && (
              <button
                type="button"
                className="outlookReset"
                onClick={() => {
                  setExplored(null);
                  setHovered(null);
                }}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Reset to base
              </button>
            )}
          </div>
        </div>
        <strong>{displayValue ? usd(displayValue) : "—"}</strong>
        <p className="valMeta">
          {curve.ready ? (
            <>
              {isIllustrative ? (
                <>
                  {active.capLabel} cap · {signedUsd(active.deltaFromBase)} vs
                  base
                </>
              ) : (
                <>
                  NOI {usd(a.noi)}/yr
                  {a.salesValue ? ` · Comps ${usd(a.salesValue)}` : ""}
                </>
              )}
            </>
          ) : (
            <>
              {emptyReason}
              {a.noi !== 0 ? ` NOI ${usd(a.noi)}/yr.` : ""}
            </>
          )}
        </p>
      </div>

      {curve.ready && (
        <div className="valChartWrap">
          <div
            ref={plotRef}
            className="outlookPlot valPlot"
            role="slider"
            tabIndex={0}
            aria-label="Cap-rate valuation sensitivity. Use Left and Right arrows to test illustrative cap rates without saving."
            aria-orientation="horizontal"
            aria-valuemin={1}
            aria-valuemax={curve.points.length}
            aria-valuenow={activeIdx + 1}
            aria-valuetext={`${active.capLabel} cap rate: ${usd(active.value)}${active.isBase ? " (base model)" : " (illustrative)"}`}
            onKeyDown={handleKeyDown}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHovered(null)}
            onBlur={() => setHovered(null)}
          >
            <ResponsiveContainer width="100%" height={compact ? 168 : 186}>
              <AreaChart
                data={curve.points}
                margin={{ left: 0, right: rightInset, top: 10, bottom: 2 }}
              >
                <defs>
                  <linearGradient id={`${id}-valRange`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#914122" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#914122" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#e8dfd3"
                  strokeDasharray="2 4"
                />
                <ReferenceArea
                  x1={curve.points[curve.lowIndex].cap}
                  x2={curve.points[curve.highIndex].cap}
                  fill="#b6552d"
                  fillOpacity={0.08}
                />
                <XAxis
                  dataKey="cap"
                  type="number"
                  scale="linear"
                  domain={[curve.minCap, curve.maxCap]}
                  ticks={[...new Set([curve.lowRate, curve.baseCap, curve.highRate])]}
                  interval={0}
                  tickFormatter={(v) => formatCapRate(Number(v))}
                  tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
                  tickLine={false}
                  axisLine={false}
                  dy={4}
                />
                <YAxis
                  width={leftInset}
                  domain={["auto", "auto"]}
                  tickCount={4}
                  tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatAxisCurrency}
                />
                <ReferenceLine
                  x={curve.points[curve.baseIndex].cap}
                  stroke="#914122"
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                />
                {showSavedMarker && (
                  <ReferenceLine
                    x={curve.points[curve.savedIndex].cap}
                    stroke="#7c6d5f"
                    strokeDasharray="2 3"
                    strokeWidth={1.2}
                  />
                )}
                {isIllustrative && (
                  <ReferenceLine
                    x={active.cap}
                    stroke="#5b6e49"
                    strokeWidth={1.6}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="value"
                  name="Implied value"
                  stroke="#914122"
                  strokeWidth={2.2}
                  fill={`url(#${id}-valRange)`}
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
                <ReferenceDot
                  x={curve.points[curve.baseIndex].cap}
                  y={curve.points[curve.baseIndex].value}
                  r={4}
                  fill="#fffdf9"
                  stroke="#914122"
                  strokeWidth={2}
                  isFront
                />
                {isIllustrative && (
                  <ReferenceDot
                    x={active.cap}
                    y={active.value}
                    r={5}
                    fill="#fffdf9"
                    stroke="#5b6e49"
                    strokeWidth={2.4}
                    isFront
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="valStops" role="group" aria-label="Sensitivity range points">
            {[
              {
                key: "high",
                idx: curve.lowIndex,
                label: "High",
                rate: formatCapRate(curve.lowRate),
              },
              {
                key: "base",
                idx: curve.baseIndex,
                label: "Base",
                rate: formatCapRate(curve.baseCap),
              },
              {
                key: "low",
                idx: curve.highIndex,
                label: "Low",
                rate: formatCapRate(curve.highRate),
              },
            ].map((stop) => {
              const selected = activeIdx === stop.idx;
              return (
                <button
                  key={stop.key}
                  type="button"
                  className={selected ? "valStop active" : "valStop"}
                  aria-pressed={selected}
                  onClick={() => {
                    setHovered(null);
                    setExplored(
                      stop.idx === curve.baseIndex ? null : stop.idx,
                    );
                  }}
                >
                  <span>{stop.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
