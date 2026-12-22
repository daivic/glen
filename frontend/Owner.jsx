import React, { useCallback, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cashHistory } from "./owner";
import { money, today as defaultToday } from "./common";
import { label } from "./finance";
import CashflowStackChart from "./CashflowStackChart.jsx";
import { Choice } from "./Choice.jsx";
import {
  CASHFLOW_COLOR,
  EXPENSES_COLOR,
  REVENUE_COLOR,
  buildCashflowRows,
  cashflowPeriodFilter,
  prepareChartRows,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
} from "./cashflowStack";

function formatPeriodRange(periodRows, selected) {
  if (!periodRows?.length) return label(selected, true);
  const first = periodRows[0].key;
  const last = periodRows[periodRows.length - 1].key;
  if (first === last) return label(last, true);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${label(first, !sameYear)} – ${label(last, true)}`;
}

export default function Owner({ ctx }) {
  const [period, setPeriod] = useState("Year to date");
  const [highlightedSeries, setHighlightedSeries] = useState(null);
  const [hoveredBar, setHoveredBar] = useState(null);

  const businessToday = ctx.me?.today || defaultToday;

  const history = useMemo(
    () => buildCashflowRows(cashHistory(ctx.data.journal, ctx.selected)),
    [ctx.data.journal, ctx.selected],
  );
  const periodRows = useMemo(
    () => sliceCashflowPeriod(history, period, ctx.selected),
    [history, period, ctx.selected],
  );
  const summary = useMemo(
    () => summarizeCashflowPeriod(periodRows),
    [periodRows],
  );
  const chartRows = useMemo(
    () => prepareChartRows(periodRows),
    [periodRows],
  );

  const range = formatPeriodRange(periodRows, ctx.selected);
  const expensesFilter = useMemo(
    () => cashflowPeriodFilter(periodRows, businessToday),
    [periodRows, businessToday],
  );

  const handleOpenExpenses = useCallback(() => {
    ctx.go("Expenses", expensesFilter);
  }, [ctx, expensesFilter]);

  const handleCardEnter = useCallback((series) => {
    setHighlightedSeries(series);
  }, []);

  const handleCardLeave = useCallback((series) => {
    setHighlightedSeries((prev) => (prev === series ? null : prev));
  }, []);

  const ariaScope =
    periodRows.length === 1
      ? `Cash flow stack for ${range}`
      : `Monthly cash flow stack for ${range}`;
  const ariaLabel = `${ariaScope} showing Cash flow and Expenses adding up to Revenue.`;

  const isCardLinked = (series) => {
    if (highlightedSeries) return false;
    if (!hoveredBar) return false;
    if (hoveredBar.segment) {
      return hoveredBar.segment === series || series === "revenue";
    }
    return true;
  };

  const cashflowText = summary.hasActivity
    ? money(summary.totals.cashflow)
    : "—";
  const revenueText = summary.hasActivity ? money(summary.totals.income) : "—";
  const expensesText = summary.hasActivity
    ? money(summary.totals.expenses)
    : "—";

  return (
    <section className="ownerCash analyticsModule">
      <div className="ownerTop cfTopBar">
        <h2 className="cfSrOnly">Cash flow</h2>
        <span className="cfPeriodRange">{range}</span>
        <div className="cfTopControls">
          <Choice
            label="Cash flow period"
            value={period}
            onChange={setPeriod}
            options={[
              ["Month", "Month"],
              ["Year to date", "YTD"],
              ["Last 12 months", "12M"],
            ]}
          />
        </div>
      </div>

      <div className="cfCards" aria-label={`Cash flow summary for ${range}`}>
        <div
          className={`cfCard${highlightedSeries === "cashflow" ? " isHighlighted" : ""}${isCardLinked("cashflow") ? " isLinked" : ""}`}
          data-series="cashflow"
          tabIndex={0}
          style={{ "--card-accent": CASHFLOW_COLOR }}
          onMouseEnter={() => handleCardEnter("cashflow")}
          onMouseLeave={() => handleCardLeave("cashflow")}
          onFocus={() => handleCardEnter("cashflow")}
          onBlur={() => handleCardLeave("cashflow")}
        >
          <span className="cfCardTop">
            <span className="cfCardLabel">
              <span
                className="cfSwatch"
                style={{ background: CASHFLOW_COLOR }}
                aria-hidden="true"
              />
              <span>Cash flow</span>
            </span>
          </span>
          <strong
            className={`cfCardVal${summary.hasActivity && summary.totalsCents.cashflow < 0 ? " isNegative" : ""}`}
          >
            {cashflowText}
          </strong>
        </div>

        <div
          className={`cfCard${highlightedSeries === "revenue" ? " isHighlighted" : ""}${isCardLinked("revenue") ? " isLinked" : ""}`}
          data-series="revenue"
          tabIndex={0}
          style={{ "--card-accent": REVENUE_COLOR }}
          onMouseEnter={() => handleCardEnter("revenue")}
          onMouseLeave={() => handleCardLeave("revenue")}
          onFocus={() => handleCardEnter("revenue")}
          onBlur={() => handleCardLeave("revenue")}
        >
          <span className="cfCardTop">
            <span className="cfCardLabel">
              <span
                className="cfSwatch cfSwatchCap"
                style={{ background: REVENUE_COLOR }}
                aria-hidden="true"
              />
              <span>Revenue</span>
            </span>
          </span>
          <strong className="cfCardVal">{revenueText}</strong>
        </div>

        <button
          type="button"
          className={`cfCard isActionable${highlightedSeries === "expenses" ? " isHighlighted" : ""}${isCardLinked("expenses") ? " isLinked" : ""}`}
          data-series="expenses"
          style={{ "--card-accent": EXPENSES_COLOR }}
          aria-label={`Expenses ${expensesText}. Open Expenses for ${range}`}
          onClick={handleOpenExpenses}
          onMouseEnter={() => handleCardEnter("expenses")}
          onMouseLeave={() => handleCardLeave("expenses")}
          onFocus={() => handleCardEnter("expenses")}
          onBlur={() => handleCardLeave("expenses")}
        >
          <span className="cfCardTop">
            <span className="cfCardLabel">
              <span
                className="cfSwatch"
                style={{ background: EXPENSES_COLOR }}
                aria-hidden="true"
              />
              <span>Expenses</span>
            </span>
            <ChevronRight
              className="cfCardChevron"
              size={15}
              aria-hidden="true"
            />
          </span>
          <strong className="cfCardVal">{expensesText}</strong>
        </button>
      </div>

      {!summary.hasActivity && (
        <p className="cfEmptyNote">No cash activity recorded for {range}.</p>
      )}

      <CashflowStackChart
        rows={chartRows}
        ariaLabel={ariaLabel}
        highlightedSeries={highlightedSeries}
        onHoverBar={setHoveredBar}
        onNavigate={(page, filter) => ctx.go(page, filter)}
      />
    </section>
  );
}
