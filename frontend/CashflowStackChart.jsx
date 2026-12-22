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
import {
  RETAINED_COLOR,
  computeStackDomain,
  stackDeductions,
} from "./cashflowStack";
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

function formatSignedDeduction(cents) {
  if (cents > 0) return `−${money(cents / 100)}`;
  if (cents < 0) return `+${money(Math.abs(cents) / 100)}`;
  return money(0);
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
  activeDeductions,
  headlineLabel,
  hidden,
}) {
  if (hidden || !active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const monthDeductions = activeDeductions.filter(
    (d) => (row[d.centsKey] || 0) !== 0,
  );

  const rows =
    monthDeductions.length === 0
      ? [
          {
            key: "revenue",
            label: "Revenue",
            value: money(row.income),
            color: RETAINED_COLOR,
          },
        ]
      : [
          { key: "revenue", label: "Revenue", value: money(row.income) },
          ...monthDeductions.map((d) => ({
            key: d.key,
            label: d.label,
            value: formatSignedDeduction(row[d.centsKey]),
            color: d.color,
          })),
        ];

  const summaryRows =
    monthDeductions.length > 0
      ? [
          {
            key: "retained",
            label: headlineLabel,
            value: money(row.retained),
            color: RETAINED_COLOR,
          },
        ]
      : [];

  return (
    <ChartTooltip
      title={label(row.key, true)}
      badge={!row.inPeriod ? "Outside period" : undefined}
      rows={rows}
      summaryRows={summaryRows}
      note={row.hasMixedSigns ? "Tick marks net revenue" : undefined}
    />
  );
}

export default function CashflowStackChart({
  rows,
  summary,
  ariaLabel,
  onToggleDeduction,
  onNavigate,
  compact: compactProp,
}) {
  const { compact, allowHover, reducedMotion } = useChartInput(compactProp);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [pinnedKey, setPinnedKey] = useState(null);

  const availableDeductions = summary?.availableDeductions ?? [];
  const activeDeductions = summary?.activeDeductions ?? [];
  const activeKeys = summary?.activeKeys ?? [];
  const headlineLabel = summary?.headlineLabel ?? "Revenue";

  const stackedDeductions = useMemo(
    () => stackDeductions(activeDeductions),
    [activeDeductions],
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
      {availableDeductions.length > 0 && (
        <div
          className="cfLegend"
          role="group"
          aria-label="Toggle cash flow deductions"
        >
          {availableDeductions.map((d) => {
            const isDeducted = activeKeys.includes(d.key);
            return (
              <button
                key={d.key}
                type="button"
                className="cfChip"
                aria-pressed={isDeducted}
                title={
                  isDeducted
                    ? `Remove ${d.label.toLowerCase()} deduction`
                    : `Deduct ${d.label.toLowerCase()}`
                }
                style={{ "--swatch-color": d.color }}
                onClick={() => onToggleDeduction(d.key)}
              >
                <span
                  className="cfSwatch"
                  style={{ background: d.color }}
                  aria-hidden="true"
                />
                <span>{d.label}</span>
              </button>
            );
          })}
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
                    activeDeductions={activeDeductions}
                    headlineLabel={headlineLabel}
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
              <Bar
                key="retained"
                dataKey="retained"
                name={headlineLabel}
                stackId="cashflow"
                fill={RETAINED_COLOR}
                maxBarSize={maxBarSize}
                {...chartAnimationProps(reducedMotion)}
                shape={renderSegment}
              />
              {stackedDeductions.map((d) => (
                <Bar
                  key={d.key}
                  dataKey={d.key}
                  name={d.label}
                  stackId="cashflow"
                  fill={d.color}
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
            ? (() => {
                const monthDeds = activeDeductions.filter(
                  (d) => (pinnedRow[d.centsKey] || 0) !== 0,
                );
                if (!monthDeds.length) {
                  return `${label(pinnedRow.key, true)}: Revenue ${money(pinnedRow.income)}.`;
                }
                const parts = monthDeds
                  .map(
                    (d) =>
                      `${d.label} ${formatSignedDeduction(pinnedRow[d.centsKey])}`,
                  )
                  .join(", ");
                return `${label(pinnedRow.key, true)}: Revenue ${money(pinnedRow.income)}, ${parts}, ${headlineLabel} ${money(pinnedRow.retained)}.`;
              })()
            : ""}
        </span>
      </div>

      {pinnedRow &&
        (() => {
          const isSingleMonth = rows.length === 1;
          const monthDeductions = activeDeductions.filter(
            (d) => (pinnedRow[d.centsKey] || 0) !== 0,
          );
          const showMath = !isSingleMonth || monthDeductions.length > 0;
          const showResult = !isSingleMonth && monthDeductions.length > 0;
          const showDebtSplit =
            activeKeys.includes("debt") &&
            pinnedRow.principalCents !== 0 &&
            pinnedRow.interestCents !== 0;

          return (
            <div
              className="cfDetail"
              role="region"
              aria-label={`${label(pinnedRow.key, true)} cash flow details`}
            >
              <div className="cfDetailHead">
                <div className="cfDetailTitle">
                  <strong>{label(pinnedRow.key, true)}</strong>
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

              {showMath && (
                <div className="cfDetailMath">
                  <span className="cfDetailItem">
                    Revenue <b>{money(pinnedRow.income)}</b>
                  </span>
                  {monthDeductions.map((d) => {
                    const cents = pinnedRow[d.centsKey];
                    const op = cents > 0 ? "−" : "+";
                    return (
                      <span className="cfDetailTerm" key={d.key}>
                        <span className="cfDetailOp" aria-hidden="true">
                          {op}
                        </span>
                        <span className="cfDetailItem">
                          <span
                            className="cfSwatch"
                            style={{ background: d.color }}
                            aria-hidden="true"
                          />
                          {d.label} <b>{money(Math.abs(cents) / 100)}</b>
                        </span>
                      </span>
                    );
                  })}
                  {showResult && (
                    <span className="cfDetailTerm">
                      <span className="cfDetailOp" aria-hidden="true">
                        =
                      </span>
                      <span className="cfDetailItem isResult">
                        <span
                          className="cfSwatch"
                          style={{ background: RETAINED_COLOR }}
                          aria-hidden="true"
                        />
                        {headlineLabel} <b>{money(pinnedRow.retained)}</b>
                      </span>
                    </span>
                  )}
                </div>
              )}

              {showDebtSplit && (
                <div className="cfDetailSub">
                  Principal <b>{money(pinnedRow.principal)}</b> · Interest{" "}
                  <b>{money(pinnedRow.interest)}</b>
                </div>
              )}

              {pinnedRow.hasMixedSigns && (
                <div className="cfDetailNote">Tick marks net revenue</div>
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
