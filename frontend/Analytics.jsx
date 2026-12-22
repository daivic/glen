import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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

export function useCompactChart() {
  const [compact, setCompact] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 640px)").matches,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setCompact(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return compact;
}

function ChartTooltip({ active, payload, label: key, metricLabel }) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  const val = Number(entry?.value ?? 0);
  const periodText = key ? label(key, true) : entry?.payload?.label || "";
  return (
    <div className="chartTip">
      <div className="chartTipHead">
        <span>{periodText}</span>
        {metricLabel ? <small>{metricLabel}</small> : null}
      </div>
      <b>{money(val)}</b>
    </div>
  );
}

export function AnalyticsChart({
  data,
  dataKey,
  metricLabel,
  ariaLabel,
  isInPeriod,
  positiveColor = "#627251",
  negativeColor = "#ab4826",
  compact: compactProp,
}) {
  const detectedCompact = useCompactChart();
  const compact = compactProp ?? detectedCompact;
  const [hovered, setHovered] = useState(null);
  const ticks = chartTicks(data, compact);

  return (
    <div className="chart" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer>
        <BarChart
          data={data}
          margin={{ left: 0, right: 4, top: 8, bottom: 0 }}
          onMouseMove={(state) => {
            if (state && typeof state.activeTooltipIndex === "number") {
              setHovered(state.activeTooltipIndex);
            }
          }}
          onMouseLeave={() => setHovered(null)}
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
            width={compact ? 44 : 52}
            tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatAxisCurrency}
          />
          <Tooltip
            cursor={{ fill: "#f4efe7", radius: 6 }}
            content={<ChartTooltip metricLabel={metricLabel} />}
            isAnimationActive={false}
          />
          <ReferenceLine y={0} stroke="#d4c9bc" />
          <Bar
            dataKey={dataKey}
            name={metricLabel}
            radius={[5, 5, 2, 2]}
            maxBarSize={36}
            isAnimationActive={false}
            onMouseEnter={(_, idx) => setHovered(idx)}
            onMouseLeave={() => setHovered(null)}
          >
            {data.map((row, idx) => {
              const inPeriod = isInPeriod ? isInPeriod(row) : true;
              const isFocus = hovered === idx;
              const opacity =
                hovered === null
                  ? inPeriod
                    ? 1
                    : 0.3
                  : isFocus
                  ? 1
                  : inPeriod
                  ? 0.38
                  : 0.16;
              return (
                <Cell
                  key={row.key}
                  fill={row[dataKey] < 0 ? negativeColor : positiveColor}
                  fillOpacity={opacity}
                  className="chartBarCell"
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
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
