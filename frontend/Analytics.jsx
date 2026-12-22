import React, { useEffect, useId, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  ComposedChart,
  Bar,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  Cell,
} from "recharts";
import { chartTicks, formatAxisCurrency } from "./owner";
import { money } from "./common";
import { label } from "./finance";
import {
  CHART_PALETTE,
  barFocusOpacity,
  chartAnimationProps,
  chartAxisTick,
  chartGridProps,
  chartTooltipProps,
  resolveTooltipIndex,
  useChartInput,
  useCompactChart,
} from "./chartTheme";
import ChartTooltip from "./ChartTooltip.jsx";
import "./charts.css";

export { useCompactChart };

function OperatingNetMarker({ cx, cy, index, payload, activeIdx, halfWidth }) {
  if (!payload || !Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const debtVal = Number(payload.debt ?? 0);
  const afterDebt = Number(payload.afterDebt ?? 0);
  const showMixed = afterDebt < 0 && debtVal > 0;
  const showActive = activeIdx === index && debtVal > 0;
  if (!showMixed && !showActive) return null;
  return (
    <g
      className="projOperatingMarker"
      data-month={payload.key}
      pointerEvents="none"
    >
      <line
        x1={cx - halfWidth}
        x2={cx + halfWidth}
        y1={cy}
        y2={cy}
        stroke={CHART_PALETTE.ivory}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <line
        x1={cx - (halfWidth - 1)}
        x2={cx + (halfWidth - 1)}
        y1={cy}
        y2={cy}
        stroke={CHART_PALETTE.ink}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </g>
  );
}

function AnalyticsTooltip({
  active,
  payload,
  label: key,
  metricLabel,
  debtBreakdown,
  debtColor,
  positiveColor,
  negativeColor,
}) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  const periodText = key ? label(key, true) : entry?.payload?.label || "";
  if (debtBreakdown && entry?.payload) {
    const row = entry.payload;
    const net = Number(row.net ?? 0);
    const debtVal = Number(row.debt ?? 0);
    const afterDebt = Number(row.afterDebt ?? 0);
    return (
      <ChartTooltip
        title={periodText}
        badge="Net cash"
        hero={money(afterDebt)}
        heroTone={afterDebt < 0 ? "negative" : undefined}
        rows={[
          {
            key: "net",
            label: "Operating net",
            value: money(net),
            color: CHART_PALETTE.ink,
          },
          {
            key: "debt",
            label: "Scheduled debt",
            value: money(debtVal),
            color: debtColor,
            muted: debtVal === 0,
          },
        ]}
      />
    );
  }
  const val = Number(entry?.value ?? 0);
  return (
    <ChartTooltip
      title={periodText}
      badge={metricLabel || undefined}
      hero={money(val)}
      heroTone={val < 0 ? "negative" : undefined}
    />
  );
}

export function AnalyticsChart({
  data,
  dataKey,
  metricLabel,
  ariaLabel,
  isInPeriod,
  positiveColor = CHART_PALETTE.sage,
  negativeColor = CHART_PALETTE.clayAlert,
  debtBreakdown = false,
  debtColor = "#c57d56",
  compact: compactProp,
}) {
  const uid = useId().replace(/:/g, "");
  const { compact, allowHover, reducedMotion } = useChartInput(compactProp);
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const ticks = chartTicks(data, compact);

  useEffect(() => {
    setHovered(null);
    setSelected(null);
  }, [allowHover, dataKey, data.length]);

  const activeIdx = allowHover ? hovered : selected;
  const selectedRow =
    !allowHover && selected !== null && data[selected] ? data[selected] : null;
  const posGradId = `${uid}-pos`;
  const negGradId = `${uid}-neg`;
  const debtGradId = `${uid}-debt`;
  const ChartRoot = debtBreakdown ? ComposedChart : BarChart;
  const markerHalf = data.length <= 6 ? 15 : 11;

  return (
    <div className="glenChartFrame">
      <div className="chart" role="img" aria-label={ariaLabel}>
        <ResponsiveContainer>
          <ChartRoot
            data={data}
            stackOffset={debtBreakdown ? "sign" : undefined}
            margin={{ left: 0, right: 6, top: 10, bottom: 0 }}
            onMouseMove={
              allowHover
                ? (state) => {
                    const idx = resolveTooltipIndex(state);
                    if (idx !== null) {
                      setHovered((prev) => (prev === idx ? prev : idx));
                    }
                  }
                : undefined
            }
            onMouseLeave={allowHover ? () => setHovered(null) : undefined}
            onClick={
              !allowHover
                ? (state) => {
                    const idx = resolveTooltipIndex(state);
                    if (idx !== null) {
                      setSelected((prev) => (prev === idx ? null : idx));
                    }
                  }
                : undefined
            }
          >
            <defs>
              <linearGradient id={posGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={positiveColor} stopOpacity={1} />
                <stop
                  offset="100%"
                  stopColor={positiveColor}
                  stopOpacity={0.82}
                />
              </linearGradient>
              <linearGradient id={negGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={negativeColor} stopOpacity={0.84} />
                <stop offset="100%" stopColor={negativeColor} stopOpacity={1} />
              </linearGradient>
              <linearGradient id={debtGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={debtColor} stopOpacity={0.95} />
                <stop offset="100%" stopColor={debtColor} stopOpacity={0.78} />
              </linearGradient>
            </defs>
            <CartesianGrid {...chartGridProps()} />
            <XAxis
              dataKey="key"
              ticks={ticks}
              interval={0}
              tickFormatter={(k) => label(k)}
              tick={chartAxisTick(compact)}
              tickLine={false}
              axisLine={false}
              dy={5}
            />
            <YAxis
              width={compact ? 44 : 52}
              tick={chartAxisTick(compact)}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatAxisCurrency}
            />
            <Tooltip
              {...chartTooltipProps({ allowHover })}
              content={
                <AnalyticsTooltip
                  metricLabel={metricLabel}
                  debtBreakdown={debtBreakdown}
                  debtColor={debtColor}
                  positiveColor={positiveColor}
                  negativeColor={negativeColor}
                />
              }
            />
            <ReferenceLine
              y={0}
              stroke={CHART_PALETTE.zeroLine}
              strokeWidth={1}
            />
            {debtBreakdown ? (
              <>
                <Bar
                  dataKey="afterDebt"
                  name="Net cash"
                  stackId="projNet"
                  maxBarSize={34}
                  {...chartAnimationProps(reducedMotion)}
                  onClick={
                    !allowHover
                      ? (_, idx) =>
                          setSelected((prev) => (prev === idx ? null : idx))
                      : undefined
                  }
                >
                  {data.map((row, idx) => {
                    const inPeriod = isInPeriod ? isInPeriod(row) : true;
                    const opacity = barFocusOpacity({
                      index: idx,
                      hoveredIndex: allowHover ? hovered : null,
                      selectedIndex:
                        !allowHover && selected !== null ? selected : -1,
                      inPeriod,
                      dimmedInPeriod: 0.38,
                      dimmedOutPeriod: 0.16,
                    });
                    const afterDebt = Number(row.afterDebt ?? 0);
                    const isNeg = afterDebt < 0;
                    const isFocused = activeIdx === idx;
                    return (
                      <Cell
                        key={row.key}
                        fill={`url(#${isNeg ? negGradId : posGradId})`}
                        fillOpacity={opacity}
                        stroke={
                          isFocused
                            ? isNeg
                              ? CHART_PALETTE.clayAlertDeep
                              : CHART_PALETTE.sageDeep
                            : "none"
                        }
                        strokeOpacity={isFocused ? 0.35 : 0}
                        strokeWidth={isFocused ? 1 : 0}
                        className="chartBarCell glenBarShape"
                      />
                    );
                  })}
                </Bar>
                <Bar
                  dataKey="debt"
                  name="Scheduled debt"
                  stackId="projNet"
                  radius={[5, 5, 1, 1]}
                  maxBarSize={34}
                  {...chartAnimationProps(reducedMotion)}
                  onClick={
                    !allowHover
                      ? (_, idx) =>
                          setSelected((prev) => (prev === idx ? null : idx))
                      : undefined
                  }
                >
                  {data.map((row, idx) => {
                    const inPeriod = isInPeriod ? isInPeriod(row) : true;
                    const opacity = barFocusOpacity({
                      index: idx,
                      hoveredIndex: allowHover ? hovered : null,
                      selectedIndex:
                        !allowHover && selected !== null ? selected : -1,
                      inPeriod,
                      dimmedInPeriod: 0.38,
                      dimmedOutPeriod: 0.16,
                    });
                    const isFocused = activeIdx === idx;
                    return (
                      <Cell
                        key={row.key}
                        fill={`url(#${debtGradId})`}
                        fillOpacity={opacity}
                        stroke={isFocused ? CHART_PALETTE.clayDeep : "none"}
                        strokeOpacity={isFocused ? 0.35 : 0}
                        strokeWidth={isFocused ? 1 : 0}
                        className="chartBarCell glenBarShape"
                      />
                    );
                  })}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="net"
                  name="Operating net"
                  stroke="none"
                  isAnimationActive={false}
                  activeDot={false}
                  dot={
                    <OperatingNetMarker
                      activeIdx={activeIdx}
                      halfWidth={markerHalf}
                    />
                  }
                />
              </>
            ) : (
              <Bar
                dataKey={dataKey}
                name={metricLabel}
                radius={[5, 5, 2, 2]}
                maxBarSize={34}
                {...chartAnimationProps(reducedMotion)}
                onClick={
                  !allowHover
                    ? (_, idx) =>
                        setSelected((prev) => (prev === idx ? null : idx))
                    : undefined
                }
              >
                {data.map((row, idx) => {
                  const inPeriod = isInPeriod ? isInPeriod(row) : true;
                  const opacity = barFocusOpacity({
                    index: idx,
                    hoveredIndex: allowHover ? hovered : null,
                    selectedIndex:
                      !allowHover && selected !== null ? selected : -1,
                    inPeriod,
                    dimmedInPeriod: 0.38,
                    dimmedOutPeriod: 0.16,
                  });
                  const isNeg = Number(row[dataKey] ?? 0) < 0;
                  const isFocused = activeIdx === idx;
                  return (
                    <Cell
                      key={row.key}
                      fill={`url(#${isNeg ? negGradId : posGradId})`}
                      fillOpacity={opacity}
                      stroke={
                        isFocused
                          ? isNeg
                            ? CHART_PALETTE.clayAlertDeep
                            : CHART_PALETTE.sageDeep
                          : "none"
                      }
                      strokeOpacity={isFocused ? 0.35 : 0}
                      strokeWidth={isFocused ? 1 : 0}
                      className="chartBarCell glenBarShape"
                    />
                  );
                })}
              </Bar>
            )}
          </ChartRoot>
        </ResponsiveContainer>
      </div>
      {selectedRow && (
        <div className="glenTouchReadout" role="status" aria-live="polite">
          <div className="glenTouchReadoutMain">
            <span>{label(selectedRow.key, true)}</span>
            {debtBreakdown ? (
              <>
                <span>Net cash</span>
                <b>{money(Number(selectedRow.afterDebt ?? 0))}</b>
                <span>Operating net {money(Number(selectedRow.net ?? 0))}</span>
                <span>
                  Scheduled debt {money(Number(selectedRow.debt ?? 0))}
                </span>
              </>
            ) : (
              <>
                {metricLabel ? <span>{metricLabel}</span> : null}
                <b>{money(Number(selectedRow[dataKey] ?? 0))}</b>
              </>
            )}
          </div>
          <button
            type="button"
            className="glenTouchReadoutClose"
            aria-label="Clear selected month"
            onClick={() => setSelected(null)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export function MetricTabs({ tabs, value, onChange, ariaLabel }) {
  return (
    <div className="metricTabs" role="group" aria-label={ariaLabel}>
      {tabs.map(([key, title]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {title}
        </button>
      ))}
    </div>
  );
}
