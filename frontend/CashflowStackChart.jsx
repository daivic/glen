import React, { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  Rectangle,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { chartTicks, formatAxisCurrency } from "./owner";
import { useCompactChart } from "./Analytics.jsx";
import { money } from "./common";
import { label } from "./finance";
import { computeStackDomain, seriesForMode } from "./cashflowStack";
import "./cashflowStack.css";

/**
 * Adapted from EvilCharts (MIT, legions-developer/evilcharts
 * src/registry/charts/recharts-bar-chart.tsx):
 * - Full-height transparent hit Rectangle keeps each column easy to hover/tap
 * - Subtle inter-segment separation gap
 * - Coordinated hover-highlight and period-focus opacity
 * Extended for Recharts stackOffset="sign" negative bar geometry normalization.
 */
function getSegmentOpacity({ inPeriod, activeIndex, index }) {
  if (activeIndex !== null) {
    if (activeIndex === index) return 1;
    return inPeriod ? 0.36 : 0.16;
  }
  return inPeriod ? 1 : 0.26;
}

function CustomStackSegment({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill,
  index = -1,
  payload,
  activeIndex,
  onSelectRow,
}) {
  if (!width || !height) return null;
  const isNeg = height < 0;
  const rawY = isNeg ? y + height : y;
  const rawH = Math.abs(height);
  if (rawH < 0.5) return null;

  const gap = rawH > 4 ? 1.5 : 0;
  const paintY = rawY + gap / 2;
  const paintH = Math.max(1, rawH - gap);
  const radius = isNeg ? [2, 2, 4, 4] : [4, 4, 2, 2];
  const opacity = getSegmentOpacity({
    inPeriod: payload?.inPeriod ?? true,
    activeIndex,
    index,
  });

  return (
    <g
      className="cfSegment"
      data-month={payload?.key}
      style={{ cursor: "pointer" }}
      onClick={(e) => {
        e.stopPropagation();
        if (payload) onSelectRow(payload.key);
      }}
    >
      <Rectangle
        x={x}
        y={rawY}
        width={width}
        height={rawH}
        fill="transparent"
      />
      <Rectangle
        x={x}
        y={paintY}
        width={width}
        height={paintH}
        radius={radius}
        fill={fill}
        fillOpacity={opacity}
        className="cfSegRect"
      />
    </g>
  );
}

function RevenueMarkerDot({ cx, cy, value, payload }) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(cx) ||
    !Number.isFinite(cy)
  ) {
    return null;
  }
  const opacity = payload?.inPeriod ? 0.92 : 0.4;
  return (
    <g key={`rev-${payload?.key}`} opacity={opacity} pointerEvents="none">
      <line
        x1={cx - 12}
        x2={cx + 12}
        y1={cy}
        y2={cy}
        stroke="#fffdf9"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <line
        x1={cx - 11}
        x2={cx + 11}
        y1={cy}
        y2={cy}
        stroke="#322921"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </g>
  );
}

function CashflowTooltip({
  active,
  payload,
  mode,
  visibleKeys,
  isFullStack,
  visibleLabel,
  hidden,
}) {
  if (hidden || !active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const series = seriesForMode(mode);
  const activeSeries = series.filter((s) => visibleKeys.includes(s.key));
  const hasLoan = row.principalCents !== 0 || row.interestCents !== 0;

  return (
    <div className="cfTip">
      <div className="cfTipHead">
        <strong>{label(row.key, true)}</strong>
        {!row.inPeriod && <span className="cfTipTag">Outside period</span>}
      </div>
      <div className="cfTipRows">
        {activeSeries.map((s) => (
          <div className="cfTipRow" key={s.key}>
            <span className="cfTipLabel">
              <span className="cfSwatch" style={{ background: s.color }} />
              {s.label}
            </span>
            <b>{money(row[s.key])}</b>
          </div>
        ))}
      </div>
      <div className="cfTipDivider" />
      <div className="cfTipRows">
        {!isFullStack && activeSeries.length > 1 && (
          <div className="cfTipRow">
            <span>{visibleLabel}</span>
            <b>{money(row.visibleSum)}</b>
          </div>
        )}
        <div className="cfTipRow">
          <span>Revenue</span>
          <b>{money(row.income)}</b>
        </div>
        {mode === "operating" && !visibleKeys.includes("noi") && (
          <div className="cfTipRow isMuted">
            <span>NOI</span>
            <b>{money(row.noi)}</b>
          </div>
        )}
        {mode === "afterDebt" && (
          <div className="cfTipRow isMuted">
            <span>NOI</span>
            <b>{money(row.noi)}</b>
          </div>
        )}
        {hasLoan && (
          <>
            <div className="cfTipRow isMuted">
              <span>Loan (P&amp;I)</span>
              <b>
                {money(row.principal)} + {money(row.interest)}
              </b>
            </div>
            {mode === "operating" && (
              <div className="cfTipRow isMuted">
                <span>After debt</span>
                <b>{money(row.afterDebt)}</b>
              </div>
            )}
          </>
        )}
      </div>
      {row.hasMixedSigns && isFullStack && (
        <div className="cfTipNote">Tick marks net revenue</div>
      )}
    </div>
  );
}

export default function CashflowStackChart({
  rows,
  mode,
  visibleKeys,
  summary,
  ariaLabel,
  onToggleSeries,
  onResetSeries,
  onNavigate,
  compact: compactProp,
}) {
  const detectedCompact = useCompactChart();
  const compact = compactProp ?? detectedCompact;
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [pinnedKey, setPinnedKey] = useState(null);

  const series = seriesForMode(mode);
  const activeSeries = useMemo(
    () => series.filter((s) => visibleKeys.includes(s.key)),
    [series, visibleKeys],
  );
  const ticks = useMemo(() => chartTicks(rows, compact), [rows, compact]);
  const domain = useMemo(() => computeStackDomain(rows), [rows]);

  const pinnedIndex = useMemo(
    () => (pinnedKey ? rows.findIndex((r) => r.key === pinnedKey) : -1),
    [rows, pinnedKey],
  );
  const pinnedRow = pinnedIndex >= 0 ? rows[pinnedIndex] : null;
  const activeIndex = pinnedIndex >= 0 ? pinnedIndex : hoveredIdx;

  const togglePin = (key) => {
    setHoveredIdx(null);
    setPinnedKey((prev) => (prev === key ? null : key));
  };

  const clearPin = () => {
    setHoveredIdx(null);
    setPinnedKey(null);
  };

  const handleKeyDown = (e) => {
    if (!rows.length) return;
    if (e.key === "Escape") {
      if (pinnedKey) {
        e.preventDefault();
        clearPin();
      }
      return;
    }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      let nextIdx;
      if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = rows.length - 1;
      else if (pinnedIndex < 0) nextIdx = rows.length - 1;
      else if (e.key === "ArrowRight") nextIdx = Math.min(rows.length - 1, pinnedIndex + 1);
      else nextIdx = Math.max(0, pinnedIndex - 1);
      setHoveredIdx(null);
      setPinnedKey(rows[nextIdx].key);
    }
  };

  return (
    <div className="cfModule">
      <div
        className="cfLegend"
        role="group"
        aria-label="Filter cash flow components"
      >
        {series.map((s) => {
          const isVisible = visibleKeys.includes(s.key);
          const isOnlyVisible = isVisible && visibleKeys.length <= 1;
          const isPrimary = s.key === (mode === "afterDebt" ? "afterDebt" : "noi");
          return (
            <button
              key={s.key}
              type="button"
              className="cfChip"
              aria-pressed={isVisible}
              data-locked={isOnlyVisible ? "true" : undefined}
              title={
                isOnlyVisible
                  ? "At least one component must stay visible"
                  : isVisible
                    ? `Hide ${s.fullLabel}`
                    : `Show ${s.fullLabel}`
              }
              style={{ "--swatch-color": s.color }}
              onClick={() => onToggleSeries(s.key)}
            >
              <span className="cfSwatch" style={{ background: s.color }} />
              <span>{s.label}</span>
              {summary.hasActivity && !isPrimary && (
                <span className="cfChipVal">{money(summary.totals[s.key])}</span>
              )}
            </button>
          );
        })}
        {!summary.isFullStack && (
          <button type="button" className="cfReset" onClick={onResetSeries}>
            Reset
          </button>
        )}
      </div>

      <div
        className="cfChartWrap"
        tabIndex={0}
        role="region"
        aria-label={`${ariaLabel} Use left and right arrow keys to inspect individual months.`}
        onKeyDown={handleKeyDown}
      >
        <div className="cfChart">
          <ResponsiveContainer>
            <ComposedChart
              key={mode}
              data={rows}
              stackOffset="sign"
              margin={{ left: 0, right: 6, top: 10, bottom: 0 }}
              onMouseMove={(state) => {
                if (!pinnedRow && state && typeof state.activeTooltipIndex === "number") {
                  setHoveredIdx(state.activeTooltipIndex);
                }
              }}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={(state) => {
                if (state && state.activeLabel) {
                  togglePin(String(state.activeLabel));
                }
              }}
            >
              <CartesianGrid
                vertical={false}
                stroke="#ece6dd"
                strokeDasharray="2 4"
              />
              <XAxis
                dataKey="key"
                ticks={ticks}
                interval={0}
                tickFormatter={(k) => label(k)}
                tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
                tickLine={false}
                axisLine={false}
                dy={4}
              />
              <YAxis
                width={compact ? 46 : 54}
                domain={domain}
                allowDataOverflow={false}
                tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatAxisCurrency}
              />
              <Tooltip
                active={pinnedRow ? false : undefined}
                cursor={pinnedRow ? false : { fill: "#f4efe7", radius: 6 }}
                isAnimationActive={false}
                content={
                  <CashflowTooltip
                    mode={mode}
                    visibleKeys={visibleKeys}
                    isFullStack={summary.isFullStack}
                    visibleLabel={summary.visibleLabel}
                    hidden={Boolean(pinnedRow)}
                  />
                }
              />
              <ReferenceLine y={0} stroke="#c8bdb0" strokeWidth={1.2} />
              {activeSeries.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  stackId="cashflow"
                  fill={s.color}
                  maxBarSize={36}
                  isAnimationActive={false}
                  shape={(props) => (
                    <CustomStackSegment
                      {...props}
                      activeIndex={activeIndex}
                      onSelectRow={togglePin}
                    />
                  )}
                />
              ))}
              <Line
                type="monotone"
                dataKey="mixedRevenueMarker"
                stroke="none"
                isAnimationActive={false}
                connectNulls={false}
                activeDot={false}
                legendType="none"
                dot={RevenueMarkerDot}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <span className="cfSrOnly" aria-live="polite">
          {pinnedRow
            ? `${label(pinnedRow.key, true)}: Revenue ${money(pinnedRow.income)}, ${series.map((s) => `${s.label} ${money(pinnedRow[s.key])}`).join(", ")}.`
            : ""}
        </span>
      </div>

      {pinnedRow && (
        <div
          className="cfDetail"
          role="region"
          aria-label={`${label(pinnedRow.key, true)} cash flow details`}
        >
          <div className="cfDetailHead">
            <div className="cfDetailTitle">
              <strong>{label(pinnedRow.key, true)}</strong>
              <span>Revenue {money(pinnedRow.income)}</span>
              {!summary.isFullStack && summary.activeKeys.length > 1 && (
                <span>
                  {summary.visibleLabel} {money(pinnedRow.visibleSum)}
                </span>
              )}
            </div>
            <button
              type="button"
              className="cfDetailClose"
              aria-label="Close month details"
              onClick={clearPin}
            >
              ×
            </button>
          </div>
          <div className="cfDetailGrid">
            {series.map((s) => (
              <span className="cfDetailItem" key={s.key}>
                <span className="cfSwatch" style={{ background: s.color }} />
                {s.label} <b>{money(pinnedRow[s.key])}</b>
              </span>
            ))}
            {(pinnedRow.principalCents !== 0 || pinnedRow.interestCents !== 0) && (
              <span className="cfDetailItem">
                Principal <b>{money(pinnedRow.principal)}</b> · Interest{" "}
                <b>{money(pinnedRow.interest)}</b>
              </span>
            )}
          </div>
          {pinnedRow.hasMixedSigns && summary.isFullStack && (
            <div className="cfTipNote">Tick marks net revenue</div>
          )}
          <div className="cfDetailActions">
            <button
              type="button"
              onClick={() => onNavigate("Maintenance", pinnedRow.key)}
            >
              Maintenance →
            </button>
            <button
              type="button"
              onClick={() => onNavigate("Expenses", pinnedRow.key)}
            >
              Expenses →
            </button>
            <button type="button" onClick={() => onNavigate("Books")}>
              Books →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
