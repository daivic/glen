import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import {
  CHART_PALETTE,
  chartAnimationProps,
  chartAxisTick,
  chartGridProps,
  chartTooltipProps,
  resolveTooltipIndex,
  useChartInput,
} from "./chartTheme";
import ChartTooltip from "./ChartTooltip.jsx";
import { money } from "./common";
import { label } from "./finance";
import { computeStackDomain, seriesForMode } from "./cashflowStack";
import "./cashflowStack.css";
import "./charts.css";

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
    return inPeriod ? 0.54 : 0.2;
  }
  return inPeriod ? 1 : 0.3;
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
        className="cfSegRect glenBarShape"
      />
    </g>
  );
}

function RevenueMarkerDot({ cx, cy, value, payload, halfWidth = 12 }) {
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
        x1={cx - halfWidth}
        x2={cx + halfWidth}
        y1={cy}
        y2={cy}
        stroke="#fffdf9"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <line
        x1={cx - (halfWidth - 1)}
        x2={cx + (halfWidth - 1)}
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
  availableSeries,
  visibleKeys,
  isFullStack,
  visibleLabel,
  hidden,
}) {
  if (hidden || !active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const series = availableSeries ?? seriesForMode(mode);
  const activeSeries = series.filter((s) => visibleKeys.includes(s.key));
  const hasLoan = row.principalCents !== 0 || row.interestCents !== 0;

  const rows = activeSeries.map((s) => ({
    key: s.key,
    label: s.label,
    value: money(row[s.key]),
    color: s.color,
  }));

  const summaryRows = [
    ...(!isFullStack && activeSeries.length > 1
      ? [{ key: "visible", label: visibleLabel, value: money(row.visibleSum) }]
      : []),
    { key: "revenue", label: "Revenue", value: money(row.income) },
    ...(mode === "operating" &&
    series.some((s) => s.key === "noi") &&
    !visibleKeys.includes("noi")
      ? [{ key: "noi-op", label: "NOI", value: money(row.noi), muted: true }]
      : []),
    ...(mode === "afterDebt"
      ? [{ key: "noi-ad", label: "NOI", value: money(row.noi), muted: true }]
      : []),
    ...(hasLoan
      ? [
          {
            key: "loan",
            label: "Loan (P&I)",
            value: `${money(row.principal)} + ${money(row.interest)}`,
            muted: true,
          },
          ...(mode === "operating"
            ? [
                {
                  key: "afterDebt",
                  label: "After debt",
                  value: money(row.afterDebt),
                  muted: true,
                },
              ]
            : []),
        ]
      : []),
  ];

  return (
    <ChartTooltip
      title={label(row.key, true)}
      badge={!row.inPeriod ? "Outside period" : undefined}
      rows={rows}
      summaryRows={summaryRows}
      note={
        row.hasMixedSigns && isFullStack ? "Tick marks net revenue" : undefined
      }
    />
  );
}

export default function CashflowStackChart({
  rows,
  mode,
  availableSeries: availableSeriesProp,
  visibleKeys,
  summary,
  ariaLabel,
  onToggleSeries,
  onResetSeries,
  onNavigate,
  compact: compactProp,
}) {
  const { compact, allowHover, reducedMotion } = useChartInput(compactProp);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [pinnedKey, setPinnedKey] = useState(null);

  const availableSeries = useMemo(
    () => availableSeriesProp ?? summary?.availableSeries ?? seriesForMode(mode),
    [availableSeriesProp, summary?.availableSeries, mode],
  );
  const activeSeries = useMemo(
    () => availableSeries.filter((s) => visibleKeys.includes(s.key)),
    [availableSeries, visibleKeys],
  );
  const ticks = useMemo(() => chartTicks(rows, compact), [rows, compact]);
  const domain = useMemo(() => computeStackDomain(rows), [rows]);
  const maxBarSize =
    rows.length === 1
      ? compact
        ? 56
        : 76
      : rows.length <= 4
        ? compact
          ? 42
          : 52
        : 36;
  const markerHalf = rows.length === 1 ? (compact ? 22 : 28) : 12;

  useEffect(() => {
    setHoveredIdx(null);
    setPinnedKey((prev) =>
      prev && rows.some((r) => r.key === prev) ? prev : null,
    );
  }, [rows]);

  const pinnedIndex = useMemo(
    () => (pinnedKey ? rows.findIndex((r) => r.key === pinnedKey) : -1),
    [rows, pinnedKey],
  );
  const pinnedRow = pinnedIndex >= 0 ? rows[pinnedIndex] : null;
  const activeIndex =
    pinnedIndex >= 0 ? pinnedIndex : allowHover ? hoveredIdx : null;

  const togglePin = useCallback((key) => {
    setHoveredIdx(null);
    setPinnedKey((prev) => (prev === key ? null : key));
  }, []);

  const clearPin = useCallback(() => {
    setHoveredIdx(null);
    setPinnedKey(null);
  }, []);

  const renderSegment = useCallback(
    (props) => (
      <CustomStackSegment
        {...props}
        activeIndex={activeIndex}
        onSelectRow={togglePin}
      />
    ),
    [activeIndex, togglePin],
  );

  const renderRevenueMarker = useCallback(
    (props) => <RevenueMarkerDot {...props} halfWidth={markerHalf} />,
    [markerHalf],
  );

  const handleKeyDown = (e) => {
    if (!rows.length) return;
    if (e.key === "Escape") {
      if (pinnedRow) {
        e.preventDefault();
        clearPin();
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const target = rows[pinnedIndex >= 0 ? pinnedIndex : rows.length - 1];
      togglePin(target.key);
      return;
    }
    if (
      e.key === "ArrowRight" ||
      e.key === "ArrowLeft" ||
      e.key === "Home" ||
      e.key === "End"
    ) {
      e.preventDefault();
      let nextIdx;
      if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = rows.length - 1;
      else if (pinnedIndex < 0) nextIdx = rows.length - 1;
      else if (e.key === "ArrowRight")
        nextIdx = Math.min(rows.length - 1, pinnedIndex + 1);
      else nextIdx = Math.max(0, pinnedIndex - 1);
      setHoveredIdx(null);
      setPinnedKey(rows[nextIdx].key);
    }
  };

  return (
    <div className="cfModule">
      {availableSeries.length > 0 && (
        <div
          className="cfLegend"
          role="group"
          aria-label="Filter cash flow components"
        >
          {availableSeries.map((s) => {
            const isVisible = visibleKeys.includes(s.key);
            const isOnlyVisible = isVisible && activeSeries.length <= 1;
            const isPrimary =
              s.key === (mode === "afterDebt" ? "afterDebt" : "noi");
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
                  <span className="cfChipVal">
                    {money(summary.totals[s.key])}
                  </span>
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
      )}

      <div
        className="cfChartWrap"
        tabIndex={0}
        role="region"
        aria-label={
          rows.length > 1
            ? `${ariaLabel} Use left and right arrow keys to inspect individual months.`
            : `${ariaLabel} Press Enter or Space to inspect month details.`
        }
        onKeyDown={handleKeyDown}
      >
        <div className="cfChart glenChartFrame">
          <ResponsiveContainer>
            <ComposedChart
              key={mode}
              data={rows}
              stackOffset="sign"
              margin={{ left: 0, right: 6, top: 10, bottom: 0 }}
              onMouseMove={
                allowHover
                  ? (state) => {
                      if (!pinnedRow) {
                        const idx = resolveTooltipIndex(state);
                        if (idx !== null) {
                          setHoveredIdx((prev) => (prev === idx ? prev : idx));
                        }
                      }
                    }
                  : undefined
              }
              onMouseLeave={
                allowHover
                  ? () => setHoveredIdx((prev) => (prev === null ? prev : null))
                  : undefined
              }
              onClick={(state) => {
                if (state && state.activeLabel) {
                  togglePin(String(state.activeLabel));
                }
              }}
            >
              <CartesianGrid {...chartGridProps()} />
              <XAxis
                dataKey="key"
                ticks={ticks}
                interval={0}
                tickFormatter={(k) => label(k, rows.length === 1)}
                tick={chartAxisTick(compact)}
                tickLine={false}
                axisLine={false}
                dy={5}
              />
              <YAxis
                width={compact ? 46 : 54}
                domain={domain}
                allowDataOverflow={false}
                tick={chartAxisTick(compact)}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatAxisCurrency}
              />
              <Tooltip
                {...chartTooltipProps({
                  allowHover,
                  disabled: Boolean(pinnedRow),
                  cursor: {
                    stroke: CHART_PALETTE.cursorStroke,
                    strokeDasharray: "3 3",
                    strokeWidth: 1,
                  },
                })}
                content={
                  <CashflowTooltip
                    mode={mode}
                    availableSeries={availableSeries}
                    visibleKeys={visibleKeys}
                    isFullStack={summary.isFullStack}
                    visibleLabel={summary.visibleLabel}
                    hidden={Boolean(pinnedRow)}
                  />
                }
              />
              <ReferenceLine
                y={0}
                stroke={CHART_PALETTE.zeroLine}
                strokeWidth={1}
              />
              {pinnedRow && (
                <ReferenceLine
                  x={pinnedRow.key}
                  stroke={CHART_PALETTE.activeGuide}
                  strokeDasharray="3 3"
                  strokeWidth={1.25}
                  className="glenRefGuide"
                />
              )}
              {activeSeries.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  stackId="cashflow"
                  fill={s.color}
                  maxBarSize={maxBarSize}
                  {...chartAnimationProps(reducedMotion)}
                  shape={renderSegment}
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
                dot={renderRevenueMarker}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <span className="cfSrOnly" aria-live="polite">
          {pinnedRow
            ? `${label(pinnedRow.key, true)}: Revenue ${money(pinnedRow.income)}${availableSeries.length ? `, ${availableSeries.map((s) => `${s.label} ${money(pinnedRow[s.key])}`).join(", ")}` : ""}.`
            : ""}
        </span>
      </div>

      {pinnedRow && (() => {
        const isSingleMonth = rows.length === 1;
        const hasDebtSplit =
          pinnedRow.principalCents !== 0 || pinnedRow.interestCents !== 0;
        const showVisibleSum =
          !isSingleMonth &&
          !summary.isFullStack &&
          summary.activeKeys.length > 1;
        return (
          <div
            className="cfDetail"
            role="region"
            aria-label={`${label(pinnedRow.key, true)} cash flow details`}
          >
            <div className="cfDetailHead">
              <div className="cfDetailTitle">
                <strong>{label(pinnedRow.key, true)}</strong>
                {!isSingleMonth && (
                  <span>Revenue {money(pinnedRow.income)}</span>
                )}
                {showVisibleSum && (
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
            {(!isSingleMonth || hasDebtSplit) && (
              <div className="cfDetailGrid">
                {!isSingleMonth &&
                  availableSeries.map((s) => (
                    <span className="cfDetailItem" key={s.key}>
                      <span
                        className="cfSwatch"
                        style={{ background: s.color }}
                      />
                      {s.label} <b>{money(pinnedRow[s.key])}</b>
                    </span>
                  ))}
                {hasDebtSplit && (
                  <span className="cfDetailItem">
                    {pinnedRow.principalCents !== 0 && (
                      <>
                        Principal <b>{money(pinnedRow.principal)}</b>
                      </>
                    )}
                    {pinnedRow.principalCents !== 0 &&
                      pinnedRow.interestCents !== 0 && " · "}
                    {pinnedRow.interestCents !== 0 && (
                      <>
                        Interest <b>{money(pinnedRow.interest)}</b>
                      </>
                    )}
                  </span>
                )}
              </div>
            )}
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
        );
      })()}
    </div>
  );
}
