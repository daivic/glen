import React, { useCallback, useMemo, useState } from "react";
import { cashHistory } from "./owner";
import { label } from "./finance";
import CashflowStackChart from "./CashflowStackChart.jsx";
import {
  DEBT_COLOR,
  EXPENSES_COLOR,
  buildCashflowRows,
  prepareChartRows,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
} from "./cashflowStack";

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
  period: periodProp,
  onPeriodChange,
  periodRows: periodRowsProp,
  chartRows: chartRowsProp,
  summary: summaryProp,
  range: rangeProp,
  highlightedSeries: highlightedProp,
  onHighlightSeries,
}) {
  const [localPeriod, setLocalPeriod] = useState("Year to date");
  const [localHighlighted, setLocalHighlighted] = useState(null);

  const period = periodProp ?? localPeriod;
  const setPeriod = onPeriodChange ?? setLocalPeriod;
  const highlightedSeries =
    highlightedProp !== undefined ? highlightedProp : localHighlighted;
  const setHighlightedSeries = onHighlightSeries ?? setLocalHighlighted;

  const history = useMemo(
    () =>
      periodRowsProp && chartRowsProp && summaryProp
        ? null
        : buildCashflowRows(cashHistory(ctx.data.journal, ctx.selected)),
    [periodRowsProp, chartRowsProp, summaryProp, ctx.data.journal, ctx.selected],
  );
  const periodRows = useMemo(
    () => periodRowsProp ?? sliceCashflowPeriod(history, period, ctx.selected),
    [periodRowsProp, history, period, ctx.selected],
  );
  const summary = useMemo(
    () => summaryProp ?? summarizeCashflowPeriod(periodRows),
    [summaryProp, periodRows],
  );
  const chartRows = useMemo(
    () => chartRowsProp ?? prepareChartRows(periodRows),
    [chartRowsProp, periodRows],
  );
  const range = rangeProp ?? formatPeriodRange(periodRows, ctx.selected);

  const handleKeyEnter = useCallback(
    (series) => {
      setHighlightedSeries(series);
    },
    [setHighlightedSeries],
  );
  const handleKeyLeave = useCallback(
    (series) => {
      setHighlightedSeries((prev) => (prev === series ? null : prev));
    },
    [setHighlightedSeries],
  );

  const ariaScope =
    periodRows.length === 1
      ? `Cash flow stack for ${range}`
      : `Monthly cash flow stack for ${range}`;
  const ariaLabel = summary.hasDebt
    ? `${ariaScope} showing Cash flow, Expenses, and Debt service adding up to Revenue.`
    : `${ariaScope} showing Cash flow and Expenses adding up to Revenue.`;

  return (
    <section className="ownerCash analyticsModule">
      <div className="dashSectionHead cfTopBar">
        <div className="cfTitleGroup">
          <h2>Breakdown</h2>
          <div className="cfSeriesKeys" aria-label="Deduction series">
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
            {summary.hasDebt && (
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
        </div>
      </div>

      {!summary.hasActivity && (
        <p className="cfEmptyNote">No cash activity recorded.</p>
      )}

      <CashflowStackChart
        rows={chartRows}
        hasDebt={summary.hasDebt}
        ariaLabel={ariaLabel}
        highlightedSeries={highlightedSeries}
        onNavigate={(page, filter) => ctx.go(page, filter)}
      />
    </section>
  );
}
