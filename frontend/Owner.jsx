import React, { useMemo, useState } from "react";
import { cashHistory } from "./owner";
import { money } from "./common";
import { label } from "./finance";
import CashflowStackChart from "./CashflowStackChart.jsx";
import { Choice } from "./Choice.jsx";
import {
  RETAINED_COLOR,
  buildCashflowRows,
  defaultDeductionKeys,
  prepareChartRows,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
  toggleDeductionKey,
} from "./cashflowStack";

export default function Owner({ ctx }) {
  const [period, setPeriod] = useState("Year to date");
  const [selectedDeductions, setSelectedDeductions] =
    useState(defaultDeductionKeys);

  const history = useMemo(
    () => buildCashflowRows(cashHistory(ctx.data.journal, ctx.selected)),
    [ctx.data.journal, ctx.selected],
  );
  const periodRows = useMemo(
    () => sliceCashflowPeriod(history, period, ctx.selected),
    [history, period, ctx.selected],
  );
  const summary = useMemo(
    () => summarizeCashflowPeriod(periodRows, selectedDeductions),
    [periodRows, selectedDeductions],
  );
  const chartRows = useMemo(
    () => prepareChartRows(periodRows, selectedDeductions),
    [periodRows, selectedDeductions],
  );

  const range =
    (periodRows.length > 1 ? label(periodRows[0].key, true) + " – " : "") +
    label(ctx.selected, true);

  const handleToggleDeduction = (key) => {
    setSelectedDeductions((prev) => toggleDeductionKey(prev, key));
  };

  const ariaScope =
    periodRows.length === 1
      ? `Stacked cash flow for ${range}`
      : `Monthly stacked cash flow for ${range}`;
  const ariaLabel = summary.activeDeductions.length
    ? `${ariaScope} showing ${summary.headlineLabel} and ${summary.activeDeductions.map((d) => d.label.toLowerCase()).join(", ")} adding up to revenue.`
    : `${ariaScope} showing Revenue.`;

  return (
    <section className="ownerCash analyticsModule">
      <div className="ownerTop">
        <h2>Cash flow</h2>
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

      <div className="ownerHeadline">
        <div className="cfHeadPrimary">
          <span className="cfEyebrow">
            <span
              className="cfSwatch cfHeadSwatch"
              style={{ background: RETAINED_COLOR }}
              aria-hidden="true"
            />
            <span>{summary.headlineLabel}</span>
          </span>
          <strong>
            {summary.hasActivity ? money(summary.totals.retained) : "—"}
          </strong>
        </div>
        {!summary.hasActivity && (
          <p>No cash activity recorded for {range}.</p>
        )}
      </div>

      <CashflowStackChart
        rows={chartRows}
        summary={summary}
        ariaLabel={ariaLabel}
        onToggleDeduction={handleToggleDeduction}
        onNavigate={(page, filter) => ctx.go(page, filter)}
      />
    </section>
  );
}
