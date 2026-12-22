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
  chartGridProps,
  chartTooltipProps,
  resolveTooltipIndex,
  useChartInput,
} from "./chartTheme";
import ChartTooltip from "./ChartTooltip.jsx";
import { money } from "./common";
import { label } from "./finance";
import {
  CASHFLOW_COLOR,
  DEBT_COLOR,
  EXPENSES_COLOR,
  REVENUE_COLOR,
  computeStackAxis,
} from "./cashflowStack";
import "./cashflowStack.css";
import "./charts.css";

const AXIS_TICK_INK = "#4f4338";

function getSegmentOpacity({
  seriesKey,
  inPeriod,
  activeIndex,
  index,
  highlightedSeries,
}) {
  let base = inPeriod ? 1 : 0.3;
  if (activeIndex !== null) {
    base = activeIndex === index ? 1 : inPeriod ? 0.48 : 0.2;
  }
  if (
    highlightedSeries === "cashflow" ||
    highlightedSeries === "expenses" ||
    highlightedSeries === "debt"
  ) {
    return seriesKey === highlightedSeries ? base : base * 0.24;
  }
  return base;
}

function CustomStackSegment({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill,
  index = -1,
  payload,
  seriesKey,
  activeIndex,
  highlightedSeries,
  onSelectRow,
  onHoverSegment,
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
    seriesKey,
    inPeriod: payload?.inPeriod ?? true,
    activeIndex,
    index,
    highlightedSeries,
  });

  return (
    <g
      className="cfSegment"
      data-month={payload?.key}
      data-series={seriesKey}
      style={{ cursor: "pointer" }}
      onMouseEnter={() => {
        if (payload && onHoverSegment) onHoverSegment(index, seriesKey);
      }}
      onMouseLeave={() => {
        if (onHoverSegment) onHoverSegment(index, null);
      }}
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

function RevenueMarkerDot({
  cx,
  cy,
  value,
  payload,
  halfWidth = 12,
  highlightedSeries,
}) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(cx) ||
    !Number.isFinite(cy)
  ) {
    return null;
  }
  const showForRevenueHover = highlightedSeries === "revenue";
  const showForMixed = Boolean(payload?.hasMixedSigns);
  if (!showForRevenueHover && !showForMixed) return null;

  const opacity =
    highlightedSeries === "cashflow" ||
    highlightedSeries === "expenses" ||
    highlightedSeries === "debt"
      ? 0.35
      : payload?.inPeriod
        ? 0.96
        : 0.4;
  const strokeWidth = showForRevenueHover ? 2.5 : 2;
  const haloWidth = showForRevenueHover ? 4.5 : 4;

  return (
    <g
      key={`rev-${payload?.key}`}
      className="cfRevenueMarker"
      data-month={payload?.key}
      data-mode={showForRevenueHover ? "revenue-edge" : "mixed-sign"}
      opacity={opacity}
      pointerEvents="none"
    >
      <line
        x1={cx - halfWidth}
        x2={cx + halfWidth}
        y1={cy}
        y2={cy}
        stroke="#fffdf9"
        strokeWidth={haloWidth}
        strokeLinecap="round"
      />
      <line
        x1={cx - (halfWidth - 1)}
        x2={cx + (halfWidth - 1)}
        y1={cy}
        y2={cy}
        stroke={REVENUE_COLOR}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </g>
  );
}

function CashflowTooltip({ active, payload, hidden, hasDebt }) {
  if (hidden || !active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const rows = [
    {
      key: "revenue",
      label: "Revenue",
      value: money(row.income),
    },
    {
      key: "expenses",
      label: "Expenses",
      value: money(row.expenses),
      color: EXPENSES_COLOR,
    },
  ];

  if (
    hasDebt &&
    (row.debtCents !== 0 || row.principalCents !== 0 || row.interestCents !== 0)
  ) {
    rows.push({
      key: "debt",
      label: "Debt service",
      value: money(row.debt),
      color: DEBT_COLOR,
    });
  }

  const summaryRows = [
    {
      key: "cashflow",
      label: "Cash flow",
      value: money(row.cashflow),
    },
  ];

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
  hasDebt = false,
  ariaLabel,
  highlightedSeries = null,
  onHoverBar,
  onNavigate,
  compact: compactProp,
}) {
  const { compact, allowHover, reducedMotion } = useChartInput(compactProp);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [hoveredSegment, setHoveredSegment] = useState(null);
  const [pinnedKey, setPinnedKey] = useState(null);

  const ticks = useMemo(() => chartTicks(rows, compact), [rows, compact]);
  const axis = useMemo(() => computeStackAxis(rows), [rows]);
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
  const markerHalf = rows.length === 1 ? (compact ? 22 : 28) : 14;
  const axisTick = useMemo(
    () => ({ fontSize: compact ? 11 : 11.5, fill: AXIS_TICK_INK }),
    [compact],
  );

  useEffect(() => {
    setHoveredIdx(null);
    setHoveredSegment(null);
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

  useEffect(() => {
    if (!onHoverBar) return;
    if (allowHover && hoveredIdx !== null && !pinnedRow && rows[hoveredIdx]) {
      onHoverBar({ row: rows[hoveredIdx], segment: hoveredSegment });
    } else {
      onHoverBar(null);
    }
  }, [onHoverBar, allowHover, hoveredIdx, hoveredSegment, pinnedRow, rows]);

  const togglePin = useCallback((key) => {
    setHoveredIdx(null);
    setHoveredSegment(null);
    setPinnedKey((prev) => (prev === key ? null : key));
  }, []);

  const clearPin = useCallback(() => {
    setHoveredIdx(null);
    setHoveredSegment(null);
    setPinnedKey(null);
  }, []);

  const handleHoverSegment = useCallback(
    (idx, seg) => {
      if (!allowHover || pinnedRow) return;
      if (seg) {
        setHoveredIdx(idx);
        setHoveredSegment(seg);
      } else {
        setHoveredSegment((prev) => (prev ? null : prev));
      }
    },
    [allowHover, pinnedRow],
  );

  const renderCashflowSegment = useCallback(
    (props) => (
      <CustomStackSegment
        {...props}
        seriesKey="cashflow"
        activeIndex={activeIndex}
        highlightedSeries={highlightedSeries}
        onSelectRow={togglePin}
        onHoverSegment={handleHoverSegment}
      />
    ),
    [activeIndex, highlightedSeries, togglePin, handleHoverSegment],
  );

  const renderExpensesSegment = useCallback(
    (props) => (
      <CustomStackSegment
        {...props}
        seriesKey="expenses"
        activeIndex={activeIndex}
        highlightedSeries={highlightedSeries}
        onSelectRow={togglePin}
        onHoverSegment={handleHoverSegment}
      />
    ),
    [activeIndex, highlightedSeries, togglePin, handleHoverSegment],
  );

  const renderDebtSegment = useCallback(
    (props) => (
      <CustomStackSegment
        {...props}
        seriesKey="debt"
        activeIndex={activeIndex}
        highlightedSeries={highlightedSeries}
        onSelectRow={togglePin}
        onHoverSegment={handleHoverSegment}
      />
    ),
    [activeIndex, highlightedSeries, togglePin, handleHoverSegment],
  );

  const renderRevenueMarker = useCallback(
    (props) => (
      <RevenueMarkerDot
        {...props}
        halfWidth={markerHalf}
        highlightedSeries={highlightedSeries}
      />
    ),
    [markerHalf, highlightedSeries],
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
      setHoveredSegment(null);
      setPinnedKey(rows[nextIdx].key);
    }
  };

  return (
    <div
      className="cfModule"
      data-highlight={highlightedSeries || ""}
    >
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
        <div className="cfAxisHeader" aria-hidden="true">
          <span
            className={`cfAxisLabel${highlightedSeries === "revenue" ? " isEmphasized" : ""}`}
          >
            Revenue
          </span>
        </div>

        <div className="cfChart glenChartFrame">
          <ResponsiveContainer>
            <ComposedChart
              data={rows}
              stackOffset="sign"
              margin={{ left: 0, right: 6, top: 8, bottom: 0 }}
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
                  ? () => {
                      setHoveredIdx((prev) => (prev === null ? prev : null));
                      setHoveredSegment((prev) =>
                        prev === null ? prev : null,
                      );
                    }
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
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                dy={5}
              />
              <YAxis
                width={compact ? 46 : 54}
                domain={axis.domain}
                ticks={axis.ticks}
                allowDataOverflow={false}
                tick={axisTick}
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
                  <CashflowTooltip hidden={Boolean(pinnedRow)} hasDebt={hasDebt} />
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
                key="cashflow"
                dataKey="cashflow"
                name="Cash flow"
                stackId="cashflow"
                fill={CASHFLOW_COLOR}
                maxBarSize={maxBarSize}
                {...chartAnimationProps(reducedMotion)}
                shape={renderCashflowSegment}
              />
              <Bar
                key="expenses"
                dataKey="expenses"
                name="Expenses"
                stackId="cashflow"
                fill={EXPENSES_COLOR}
                maxBarSize={maxBarSize}
                {...chartAnimationProps(reducedMotion)}
                shape={renderExpensesSegment}
              />
              {hasDebt && (
                <Bar
                  key="debt"
                  dataKey="debt"
                  name="Debt service"
                  stackId="cashflow"
                  fill={DEBT_COLOR}
                  maxBarSize={maxBarSize}
                  {...chartAnimationProps(reducedMotion)}
                  shape={renderDebtSegment}
                />
              )}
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
            ? `${label(pinnedRow.key, true)}: Revenue ${money(pinnedRow.income)}, Expenses ${money(pinnedRow.expenses)}${pinnedRow.debtCents !== 0 ? `, Debt service ${money(pinnedRow.debt)}` : ""}, Cash flow ${money(pinnedRow.cashflow)}.`
            : ""}
        </span>
      </div>

      {pinnedRow &&
        (() => {
          const isSingleMonth = rows.length === 1;
          const rowHasDebt =
            pinnedRow.debtCents !== 0 ||
            pinnedRow.principalCents !== 0 ||
            pinnedRow.interestCents !== 0;
          const hasOpsSplit =
            pinnedRow.maintenanceCents !== 0 && pinnedRow.otherOpsCents !== 0;
          const hasDebtSplit =
            pinnedRow.principalCents !== 0 && pinnedRow.interestCents !== 0;
          const debtTermLabel = hasDebtSplit
            ? "Debt service"
            : pinnedRow.principalCents !== 0
              ? "Debt principal"
              : "Debt interest";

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

              <div className="cfDetailMath">
                <span className="cfDetailItem">
                  Revenue <b>{money(pinnedRow.income)}</b>
                </span>
                <span className="cfDetailTerm">
                  <span className="cfDetailOp" aria-hidden="true">
                    {pinnedRow.expensesCents < 0 ? "+" : "−"}
                  </span>
                  <span className="cfDetailItem">
                    <span
                      className="cfSwatch"
                      style={{ background: EXPENSES_COLOR }}
                      aria-hidden="true"
                    />
                    Expenses{" "}
                    <b>{money(Math.abs(pinnedRow.expensesCents) / 100)}</b>
                  </span>
                </span>
                {rowHasDebt && (
                  <span className="cfDetailTerm">
                    <span className="cfDetailOp" aria-hidden="true">
                      {pinnedRow.debtCents < 0 ? "+" : "−"}
                    </span>
                    <span className="cfDetailItem">
                      <span
                        className="cfSwatch"
                        style={{ background: DEBT_COLOR }}
                        aria-hidden="true"
                      />
                      {debtTermLabel}{" "}
                      <b>{money(Math.abs(pinnedRow.debtCents) / 100)}</b>
                    </span>
                  </span>
                )}
                {!isSingleMonth && (
                  <span className="cfDetailTerm">
                    <span className="cfDetailOp" aria-hidden="true">
                      =
                    </span>
                    <span className="cfDetailItem isResult">
                      Cash flow <b>{money(pinnedRow.cashflow)}</b>
                    </span>
                  </span>
                )}
              </div>

              {(hasOpsSplit || hasDebtSplit) && (
                <div className="cfDetailSub">
                  {hasOpsSplit && (
                    <span>
                      Operation <b>{money(pinnedRow.otherOps)}</b>
                    </span>
                  )}
                  {hasOpsSplit && (
                    <span>
                      Maintenance <b>{money(pinnedRow.maintenance)}</b>
                    </span>
                  )}
                  {hasDebtSplit && (
                    <span>
                      Principal <b>{money(pinnedRow.principal)}</b>
                    </span>
                  )}
                  {hasDebtSplit && (
                    <span>
                      Interest <b>{money(pinnedRow.interest)}</b>
                    </span>
                  )}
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
