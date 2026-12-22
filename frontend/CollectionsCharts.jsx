import React, { useId, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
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
import { useCompactChart } from "./Analytics";
import { money } from "./common";
import { getBarOpacity } from "./collectionsChart";
import { chartTicks, formatAxisCurrency } from "./owner";
import "./performance.css";

const pct = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";

function TrendTooltip({ active, payload, mode }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  if (!row.tracked) {
    return (
      <div className="chartTip">
        <div className="chartTipHead">
          <span>{row.fullLabel}</span>
          <small>No history tracked</small>
        </div>
      </div>
    );
  }
  if (mode === "Vacancy") {
    return (
      <div className="chartTip">
        <div className="chartTipHead">
          <span>{row.fullLabel}</span>
          <small>Vacancy</small>
        </div>
        <b>{pct(row.vacancy)}</b>
        <div className="chartTipRows">
          <span>
            {row.vacant_days} vacant {row.vacant_days === 1 ? "day" : "days"}
          </span>
          {row.vacancy_loss > 0 && <span>{money(row.vacancy_loss)} loss</span>}
        </div>
      </div>
    );
  }
  return (
    <div className="chartTip">
      <div className="chartTipHead">
        <span>{row.fullLabel}</span>
        <small>Due-month rent</small>
      </div>
      <b>{money(row.collected)}</b>
      <div className="chartTipRows">
        <span>Potential {money(row.potential)}</span>
        {row.prepaid > 0 && <span>Prepaid {money(row.prepaid)}</span>}
        {row.gap > 0 && <span>Gap {money(row.gap)}</span>}
      </div>
    </div>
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
  const compact = useCompactChart();
  const [hovered, setHovered] = useState(null);
  const gradId = useId().replace(/:/g, "") + "-vac";
  const ticks = chartTicks(data, compact);
  const selectedIndex = data.findIndex((d) => d.m === selectedMonth);
  const selectedKey = selectedIndex >= 0 ? data[selectedIndex].key : undefined;
  const isVacancy = mode === "Vacancy";

  const selectByIndex = (idx) => {
    if (typeof idx === "number" && data[idx]) {
      onSelectMonth(data[idx].m);
    }
  };

  return (
    <div className="perfChart" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer>
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 16, bottom: 0, left: 0 }}
          onMouseMove={(state) => {
            if (state && typeof state.activeTooltipIndex === "number") {
              setHovered(state.activeTooltipIndex);
            }
          }}
          onMouseLeave={() => setHovered(null)}
          onClick={(state) => {
            if (state && typeof state.activeTooltipIndex === "number") {
              selectByIndex(state.activeTooltipIndex);
            }
          }}
          style={{ cursor: "pointer" }}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ab4826" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#ab4826" stopOpacity={0.02} />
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
            tickFormatter={(k) => data.find((d) => d.key === k)?.label || k}
            tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
            tickLine={false}
            axisLine={false}
            dy={4}
          />
          <YAxis
            width={compact ? 44 : 52}
            tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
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
            cursor={
              isVacancy
                ? { stroke: "#d5c7b8", strokeDasharray: "3 3" }
                : { fill: "#f4efe7", radius: 6 }
            }
            content={<TrendTooltip mode={mode} />}
            isAnimationActive={false}
          />
          {selectedKey && (
            <ReferenceLine
              x={selectedKey}
              stroke="#c9856a"
              strokeDasharray="3 3"
              strokeWidth={1.25}
            />
          )}
          {isVacancy ? (
            <Area
              name="Vacancy"
              type="monotone"
              dataKey="vacancy"
              connectNulls={false}
              stroke="#ab4826"
              strokeWidth={2}
              fill={`url(#${gradId})`}
              isAnimationActive={false}
              dot={(props) => {
                const { cx, cy, index, payload } = props;
                if (cx == null || cy == null || !payload?.tracked) return null;
                const isSelected = index === selectedIndex;
                const opacity = getBarOpacity({
                  hoveredIndex: hovered,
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
                        r={7}
                        fill="#ab4826"
                        fillOpacity={0.16}
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 4.5 : 3}
                      fill={isSelected ? "#ab4826" : "#fff"}
                      stroke="#ab4826"
                      strokeWidth={isSelected ? 2 : 1.75}
                      fillOpacity={isSelected ? 1 : opacity}
                      strokeOpacity={opacity}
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
                    fill="#ab4826"
                    stroke="#fff"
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
                isAnimationActive={false}
                shape={(props) => {
                  const { x, y, width, height, index, payload, background } =
                    props;
                  if (!payload?.tracked || width <= 0) return null;
                  const isSelected = index === selectedIndex;
                  const opacity = getBarOpacity({
                    hoveredIndex: hovered,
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
                          fill="#627251"
                          fillOpacity={opacity}
                          stroke={isSelected ? "#3d4931" : "none"}
                          strokeWidth={isSelected ? 1.5 : 0}
                          className="chartBarCell"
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
                stroke="#ab4826"
                strokeWidth={2}
                isAnimationActive={false}
                dot={(props) => {
                  const { cx, cy, index, payload } = props;
                  if (cx == null || cy == null || !payload?.tracked) return null;
                  const isSelected = index === selectedIndex;
                  if (!isSelected && hovered !== index) return null;
                  return (
                    <circle
                      key={payload.key}
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 4.5 : 3.5}
                      fill="#ab4826"
                      stroke="#fff"
                      strokeWidth={1.75}
                    />
                  );
                }}
                activeDot={{
                  r: 4.5,
                  fill: "#ab4826",
                  stroke: "#fff",
                  strokeWidth: 2,
                }}
              />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}


/**
 * Interactive horizontal stacked composition bar adapted from EvilCharts
 * EvilBarChart (MIT, legions-developer/evilcharts @
 * 4c2dd7c9bae780703244265c9a4b509d40c055ad).
 */
export function CollectionsStackedBar({
  segments = [],
  total = 0,
  activeKey = null,
  onSelect,
  ariaLabel,
}) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const visible = segments.filter((s) => s.amount > 0);
  const domainMax =
    total > 0 ? total : visible.reduce((acc, s) => acc + s.amount, 0);

  if (!visible.length || domainMax <= 0) return null;

  const row = { name: "Breakdown" };
  for (const s of visible) row[s.key] = s.amount;

  const toggle = (seg) => {
    if (!seg.filterable || !onSelect) return;
    onSelect(activeKey === seg.key ? null : seg.key);
  };

  return (
    <div className="stackWrap">
      <div className="stackBar" role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height={20}>
          <BarChart
            layout="vertical"
            data={[row]}
            margin={{ top: 2, right: 0, bottom: 2, left: 0 }}
            barCategoryGap={0}
            onMouseLeave={() => setHoveredKey(null)}
          >
            <XAxis type="number" domain={[0, domainMax]} hide />
            <YAxis type="category" dataKey="name" hide />
            {visible.map((seg, i) => {
              const isFirst = i === 0;
              const isLast = i === visible.length - 1;
              const radius = [
                isFirst ? 5 : 0,
                isLast ? 5 : 0,
                isLast ? 5 : 0,
                isFirst ? 5 : 0,
              ];
              return (
                <Bar
                  key={seg.key}
                  dataKey={seg.key}
                  name={seg.label}
                  stackId="collections-stack"
                  barSize={14}
                  isAnimationActive={false}
                  shape={(props) => {
                    const { x, y, width, height } = props;
                    if (width <= 0 || height <= 0) return null;
                    const baseOpacity = getBarOpacity({
                      isClickable: true,
                      selectedKey: activeKey,
                      key: seg.key,
                    });
                    const hoverScale =
                      hoveredKey && hoveredKey !== seg.key ? 0.5 : 1;
                    const opacity = baseOpacity * hoverScale;
                    const gap = i > 0 ? 1.5 : 0;
                    const drawX = x + gap;
                    const drawW = Math.max(2, width - gap);
                    return (
                      <g
                        style={{
                          cursor: seg.filterable ? "pointer" : "default",
                        }}
                        onMouseEnter={() => setHoveredKey(seg.key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        onClick={() => toggle(seg)}
                      >
                        <Rectangle
                          x={drawX}
                          y={y}
                          width={drawW}
                          height={height}
                          radius={radius}
                          fill={seg.color}
                          fillOpacity={opacity}
                          className="chartBarCell"
                        />
                      </g>
                    );
                  }}
                />
              );
            })}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="stackLegend" role="group" aria-label={ariaLabel}>
        {visible.map((seg) => {
          const isSelected = activeKey === seg.key;
          const isDimmed =
            (activeKey !== null && !isSelected) ||
            (hoveredKey !== null && hoveredKey !== seg.key);
          const content = (
            <>
              <i className="stackDot" style={{ background: seg.color }} />
              <span className="stackName">{seg.label}</span>
              <b className="stackAmt">{money(seg.amount)}</b>
              {seg.pending > 0 && (
                <small className="stackNote">
                  ({money(seg.pending)} pending)
                </small>
              )}
            </>
          );
          if (!seg.filterable || !onSelect) {
            return (
              <span
                key={seg.key}
                className={`stackChip static${isDimmed ? " muted" : ""}`}
              >
                {content}
              </span>
            );
          }
          return (
            <button
              key={seg.key}
              type="button"
              className={`stackChip${isSelected ? " active" : ""}${isDimmed ? " muted" : ""}`}
              aria-pressed={isSelected}
              onClick={() => toggle(seg)}
            >
              {content}
            </button>
          );
        })}
        {activeKey && onSelect && (
          <button
            type="button"
            className="stackClear"
            onClick={() => onSelect(null)}
          >
            Show all
          </button>
        )}
      </div>
    </div>
  );
}
