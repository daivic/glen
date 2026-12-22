import React, { useEffect, useId, useState } from "react";
import {
  Area,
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
import { money } from "./common";
import { getBarOpacity } from "./collectionsChart";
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
import "./performance.css";
import "./charts.css";

const pct = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";

function TrendTooltip({ active, payload, mode }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  if (!row.tracked) {
    return <ChartTooltip title={row.fullLabel} badge="No history tracked" />;
  }
  if (mode === "Vacancy") {
    const rows = [
      {
        key: "days",
        label: "Vacant",
        value: `${row.vacant_days} ${row.vacant_days === 1 ? "day" : "days"}`,
      },
      ...(row.vacancy_loss > 0
        ? [
            {
              key: "loss",
              label: "Estimated loss",
              value: money(row.vacancy_loss),
              color: CHART_PALETTE.clayAlert,
            },
          ]
        : []),
    ];
    return (
      <ChartTooltip
        title={row.fullLabel}
        badge="Vacancy"
        hero={pct(row.vacancy)}
        rows={rows}
      />
    );
  }
  const rows = [
    {
      key: "potential",
      label: "Potential",
      value: money(row.potential),
      color: CHART_PALETTE.clayAlert,
    },
    ...(row.prepaid > 0
      ? [
          {
            key: "prepaid",
            label: "Prepaid",
            value: money(row.prepaid),
            muted: true,
          },
        ]
      : []),
    ...(row.gap > 0
      ? [
          {
            key: "gap",
            label: "Gap",
            value: money(row.gap),
            muted: true,
          },
        ]
      : []),
  ];
  return (
    <ChartTooltip
      title={row.fullLabel}
      badge="Due-month rent"
      hero={money(row.collected)}
      rows={rows}
    />
  );
}

/**
 * Clickable T12 trend chart adapted from EvilCharts EvilComposedChart
 * (MIT, legions-developer/evilcharts @ 4c2dd7c9bae780703244265c9a4b509d40c055ad).
 */
export function PerformanceTrendChart({
  data,
  mode,
  selectedMonth,
  onSelectMonth,
  ariaLabel,
}) {
  const { compact, allowHover, reducedMotion } = useChartInput();
  const [hovered, setHovered] = useState(null);
  const uid = useId().replace(/:/g, "");
  const vacGradId = `${uid}-vac`;
  const colGradId = `${uid}-col`;
  const ticks = chartTicks(data, compact);
  const selectedIndex = data.findIndex((d) => d.m === selectedMonth);
  const selectedKey = selectedIndex >= 0 ? data[selectedIndex].key : undefined;
  const isVacancy = mode === "Vacancy";

  useEffect(() => {
    setHovered(null);
  }, [allowHover, mode]);

  const selectByIndex = (idx) => {
    if (typeof idx === "number" && data[idx]) {
      onSelectMonth(data[idx].m);
    }
  };

  return (
    <div
      className="perfChart glenChartFrame"
      role="img"
      aria-label={ariaLabel}
    >
      <ResponsiveContainer>
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 16, bottom: 0, left: 0 }}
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
          onClick={(state) => {
            const idx = resolveTooltipIndex(state);
            if (idx !== null) {
              selectByIndex(idx);
            }
          }}
          style={{ cursor: "pointer" }}
        >
          <defs>
            <linearGradient id={vacGradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={CHART_PALETTE.clayAlert}
                stopOpacity={0.2}
              />
              <stop
                offset="100%"
                stopColor={CHART_PALETTE.clayAlert}
                stopOpacity={0.01}
              />
            </linearGradient>
            <linearGradient id={colGradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={CHART_PALETTE.sage}
                stopOpacity={1}
              />
              <stop
                offset="100%"
                stopColor={CHART_PALETTE.sage}
                stopOpacity={0.82}
              />
            </linearGradient>
          </defs>
          <CartesianGrid {...chartGridProps()} />
          <XAxis
            dataKey="key"
            ticks={ticks}
            interval={0}
            tickFormatter={(k) => data.find((d) => d.key === k)?.label || k}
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
            domain={
              isVacancy
                ? [0, (max) => Math.max(4, Math.ceil(max))]
                : [0, "auto"]
            }
            tickFormatter={(v) =>
              isVacancy ? `${v}%` : formatAxisCurrency(v)
            }
          />
          <Tooltip
            {...chartTooltipProps({
              allowHover,
              cursor: isVacancy
                ? { stroke: CHART_PALETTE.cursorStroke, strokeDasharray: "3 3" }
                : { fill: CHART_PALETTE.cursorFill, stroke: "none", radius: 7 },
            })}
            content={<TrendTooltip mode={mode} />}
          />
          {selectedKey && (
            <ReferenceLine
              x={selectedKey}
              stroke={CHART_PALETTE.activeGuide}
              strokeDasharray="3 3"
              strokeWidth={1.25}
              className="glenRefGuide"
            />
          )}
          {isVacancy ? (
            <Area
              name="Vacancy"
              type="monotone"
              dataKey="vacancy"
              connectNulls={false}
              stroke={CHART_PALETTE.clayAlert}
              strokeWidth={2}
              fill={`url(#${vacGradId})`}
              {...chartAnimationProps(reducedMotion)}
              dot={(props) => {
                const { cx, cy, index, payload } = props;
                if (cx == null || cy == null || !payload?.tracked) return null;
                const isSelected = index === selectedIndex;
                const opacity = getBarOpacity({
                  hoveredIndex: allowHover ? hovered : null,
                  index,
                  selectedIndex,
                });
                return (
                  <g
                    key={payload.key}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectByIndex(index);
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={8}
                        fill={CHART_PALETTE.clayAlert}
                        fillOpacity={0.14}
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 4.5 : 3}
                      fill={
                        isSelected
                          ? CHART_PALETTE.clayAlert
                          : CHART_PALETTE.ivory
                      }
                      stroke={CHART_PALETTE.clayAlert}
                      strokeWidth={isSelected ? 2 : 1.75}
                      fillOpacity={isSelected ? 1 : opacity}
                      strokeOpacity={opacity}
                      className="glenDot"
                    />
                  </g>
                );
              }}
              activeDot={(props) => {
                const { cx, cy, index, payload } = props;
                if (cx == null || cy == null || !payload?.tracked) return null;
                return (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={5.5}
                    fill={CHART_PALETTE.clayAlert}
                    stroke={CHART_PALETTE.ivory}
                    strokeWidth={2}
                    style={{ cursor: "pointer" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectByIndex(index);
                    }}
                  />
                );
              }}
            />
          ) : (
            <>
              <Bar
                name="Collected"
                dataKey="collected"
                maxBarSize={32}
                {...chartAnimationProps(reducedMotion)}
                shape={(props) => {
                  const { x, y, width, height, index, payload, background } =
                    props;
                  if (!payload?.tracked || width <= 0) return null;
                  const isSelected = index === selectedIndex;
                  const opacity = getBarOpacity({
                    hoveredIndex: allowHover ? hovered : null,
                    index,
                    selectedIndex,
                  });
                  const bgY = background?.y ?? 0;
                  const bgH = background?.height ?? Math.max(height, 0);
                  return (
                    <g
                      style={{ cursor: "pointer" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectByIndex(index);
                      }}
                    >
                      <rect
                        x={x}
                        y={bgY}
                        width={width}
                        height={Math.max(0, bgH)}
                        fill="transparent"
                      />
                      {height > 0 && (
                        <Rectangle
                          x={x}
                          y={y}
                          width={width}
                          height={height}
                          radius={[5, 5, 2, 2]}
                          fill={`url(#${colGradId})`}
                          fillOpacity={opacity}
                          stroke={isSelected ? CHART_PALETTE.sageDeep : "none"}
                          strokeWidth={isSelected ? 1.5 : 0}
                          className="chartBarCell glenBarShape"
                        />
                      )}
                    </g>
                  );
                }}
              />
              <Line
                name="Potential"
                type="monotone"
                dataKey="potential"
                connectNulls={false}
                stroke={CHART_PALETTE.clayAlert}
                strokeWidth={2}
                {...chartAnimationProps(reducedMotion)}
                dot={(props) => {
                  const { cx, cy, index, payload } = props;
                  if (cx == null || cy == null || !payload?.tracked) return null;
                  const isSelected = index === selectedIndex;
                  if (!isSelected && (!allowHover || hovered !== index)) {
                    return null;
                  }
                  return (
                    <circle
                      key={payload.key}
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 4.5 : 3.5}
                      fill={CHART_PALETTE.clayAlert}
                      stroke={CHART_PALETTE.ivory}
                      strokeWidth={1.75}
                      className="glenDot"
                    />
                  );
                }}
                activeDot={
                  allowHover
                    ? {
                        r: 4.5,
                        fill: CHART_PALETTE.clayAlert,
                        stroke: CHART_PALETTE.ivory,
                        strokeWidth: 2,
                      }
                    : false
                }
              />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}


/**
 * Interactive horizontal stacked composition bar with fixed direct labels in
 * aligned open space. Hovering or focusing a bar segment or label reveals its
 * amount, count, and pending agency balance without shifting layout or changing
 * the primary headline total.
 */
export function CollectionsStackedBar({
  segments = [],
  total = 0,
  activeKey = null,
  onSelect,
  countLabel = "record",
  ariaLabel,
}) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const [focusedKey, setFocusedKey] = useState(null);
  const visible = segments.filter((s) => s.amount > 0);
  const domainMax =
    total > 0 ? total : visible.reduce((acc, s) => acc + s.amount, 0);

  if (!visible.length || domainMax <= 0) return null;

  const inspectedKey = hoveredKey || focusedKey || activeKey || null;
  const inspected = inspectedKey
    ? visible.find((s) => s.key === inspectedKey) || null
    : null;

  const toggle = (seg) => {
    if (!seg.filterable || !onSelect) return;
    onSelect(activeKey === seg.key ? null : seg.key);
  };

  return (
    <div className="stackWrap">
      <div
        className="stackBar"
        aria-hidden="true"
        onMouseLeave={() => setHoveredKey(null)}
      >
        <div className="stackBarTrack">
          {visible.map((seg) => {
            const isSelected = activeKey === seg.key;
            const isInspected = inspectedKey === seg.key;
            const isDimmed = inspectedKey !== null && !isInspected;
            const clickable = Boolean(seg.filterable && onSelect);
            const widthPct = Math.max(0, (seg.amount / domainMax) * 100);
            return (
              <div
                key={seg.key}
                data-segment={seg.key}
                className={`stackSeg${clickable ? " is-clickable" : ""}${isSelected ? " is-active" : ""}${isInspected ? " is-inspected" : ""}${isDimmed ? " is-dimmed" : ""}`}
                style={{ width: `${widthPct}%`, backgroundColor: seg.color }}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onClick={clickable ? () => toggle(seg) : undefined}
              />
            );
          })}
        </div>
      </div>
      <div className="stackFooter">
        <div className="stackLabels" role="group" aria-label={ariaLabel}>
          {visible.map((seg) => {
            const isSelected = activeKey === seg.key;
            const isInspected = inspectedKey === seg.key;
            const isDimmed = inspectedKey !== null && !isInspected;
            const clickable = Boolean(seg.filterable && onSelect);
            const content = (
              <>
                <i
                  className="stackSwatch"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span className="stackLabelText">{seg.label}</span>
              </>
            );
            if (!clickable) {
              return (
                <span
                  key={seg.key}
                  tabIndex={0}
                  data-segment-label={seg.key}
                  className={`stackLabel is-static${isInspected ? " is-inspected" : ""}${isDimmed ? " is-dimmed" : ""}`}
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onFocus={() => setFocusedKey(seg.key)}
                  onBlur={() => setFocusedKey(null)}
                >
                  {content}
                </span>
              );
            }
            return (
              <button
                key={seg.key}
                type="button"
                data-segment-label={seg.key}
                className={`stackLabel is-filterable${isSelected ? " is-active" : ""}${isInspected ? " is-inspected" : ""}${isDimmed ? " is-dimmed" : ""}`}
                aria-pressed={isSelected}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onFocus={() => setFocusedKey(seg.key)}
                onBlur={() => setFocusedKey(null)}
                onClick={() => toggle(seg)}
              >
                {content}
              </button>
            );
          })}
        </div>
        <div className="stackAside">
          <div
            className={`stackReadout${inspected ? " is-visible" : ""}`}
            data-segment-readout={inspected ? inspected.key : ""}
            aria-live="polite"
          >
            {inspected && (
              <>
                <b className="stackReadoutAmt">{money(inspected.amount)}</b>
                {typeof inspected.count === "number" && inspected.count > 0 && (
                  <span className="stackReadoutMeta">
                    {inspected.count}{" "}
                    {inspected.count === 1 ? countLabel : `${countLabel}s`}
                  </span>
                )}
                {inspected.pending > 0 && (
                  <span className="stackReadoutPending">
                    {money(inspected.pending)} pending
                  </span>
                )}
              </>
            )}
          </div>
          {activeKey && onSelect && (
            <button
              type="button"
              className="stackClear"
              onClick={() => onSelect(null)}
            >
              Clear filter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
