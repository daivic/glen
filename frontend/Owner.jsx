import React, { useCallback } from "react";
import { label } from "./finance";
import CashflowStackChart from "./CashflowStackChart.jsx";
import { DEBT_COLOR, EXPENSES_COLOR } from "./cashflowStack";

export function formatPeriodRange(periodRows, selected) {
  if (!periodRows?.length) return label(selected, true);
  const first = periodRows[0].key;
  const last = periodRows[periodRows.length - 1].key;
  if (first === last) return label(last, true);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${label(first, !sameYear)} – ${label(last, true)}`;
}

export default function Owner({
  ctx,
  periodRows = [],
  chartRows = [],
  summary,
  range: rangeProp,
  highlightedSeries = null,
  onHighlightSeries,
}) {
  const hasActivity = Boolean(summary?.hasActivity);
  const hasChartActivity = chartRows.some(
    (r) =>
      (r.entries || 0) > 0 ||
      (r.incomeCents || 0) !== 0 ||
      (r.expensesCents || 0) !== 0 ||
      (r.debtCents || 0) !== 0,
  );
  const hasExpenses = chartRows.some((r) => (r.expensesCents || 0) !== 0);
  const hasDebt = chartRows.some(
    (r) =>
      (r.debtCents || 0) !== 0 ||
      (r.principalCents || 0) !== 0 ||
      (r.interestCents || 0) !== 0,
  );
  const range = rangeProp ?? formatPeriodRange(periodRows, ctx.selected);
  const chartRange = formatPeriodRange(chartRows, ctx.selected);

  const handleKeyEnter = useCallback(
    (series) => {
      onHighlightSeries?.(series);
    },
    [onHighlightSeries],
  );
  const handleKeyLeave = useCallback(
    (series) => {
      onHighlightSeries?.((prev) => (prev === series ? null : prev));
    },
    [onHighlightSeries],
  );

  const ariaScope =
    chartRows.length > 1 && periodRows.length === 1
      ? `Monthly cash flow stack for ${chartRange} with ${range} selected`
      : chartRows.length === 1
        ? `Cash flow stack for ${range}`
        : `Monthly cash flow stack for ${chartRange}`;
  const seriesLabels = [
    "Cash flow",
    ...(hasExpenses ? ["Expenses"] : []),
    ...(hasDebt ? ["Debt service"] : []),
  ];
  const ariaLabel =
    seriesLabels.length === 1
      ? `${ariaScope} showing Revenue and Cash flow.`
      : seriesLabels.length === 2
        ? `${ariaScope} showing ${seriesLabels[0]} and ${seriesLabels[1]} adding up to Revenue.`
        : `${ariaScope} showing ${seriesLabels.slice(0, -1).join(", ")}, and ${seriesLabels[seriesLabels.length - 1]} adding up to Revenue.`;

  return (
    <section className="ownerCash analyticsModule">
      <div className="dashSectionHead cfTopBar">
        <div className="cfTitleGroup">
          <h2>Breakdown</h2>
          {(hasExpenses || hasDebt) && (
            <div className="cfSeriesKeys" aria-label="Deduction series">
              {hasExpenses && (
                <span
                  className={`cfKeyItem${highlightedSeries === "expenses" ? " isActive" : ""}`}
                  data-series="expenses"
                  tabIndex={0}
                  onMouseEnter={() => handleKeyEnter("expenses")}
                  onMouseLeave={() => handleKeyLeave("expenses")}
                  onFocus={() => handleKeyEnter("expenses")}
                  onBlur={() => handleKeyLeave("expenses")}
                >
                  <span
                    className="cfSwatch"
                    style={{ background: EXPENSES_COLOR }}
                    aria-hidden="true"
                  />
                  <span>Expenses</span>
                </span>
              )}
              {hasDebt && (
                <span
                  className={`cfKeyItem${highlightedSeries === "debt" ? " isActive" : ""}`}
                  data-series="debt"
                  tabIndex={0}
                  onMouseEnter={() => handleKeyEnter("debt")}
                  onMouseLeave={() => handleKeyLeave("debt")}
                  onFocus={() => handleKeyEnter("debt")}
                  onBlur={() => handleKeyLeave("debt")}
                >
                  <span
                    className="cfSwatch"
                    style={{ background: DEBT_COLOR }}
                    aria-hidden="true"
                  />
                  <span>Debt service</span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {!hasActivity && (
        <p className="cfEmptyNote">
          {hasChartActivity
            ? `No cash activity recorded for ${range}.`
            : "No cash activity recorded."}
        </p>
      )}

      <CashflowStackChart
        rows={chartRows}
        hasDebt={hasDebt}
        ariaLabel={ariaLabel}
        highlightedSeries={highlightedSeries}
        onNavigate={(page, filter) => ctx.go(page, filter)}
      />
    </section>
  );
}
