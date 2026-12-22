import React, { useMemo, useState } from "react";
import { cashHistory } from "./owner";
import { money } from "./common";
import { label } from "./finance";
import CashflowStackChart from "./CashflowStackChart.jsx";
import {
  activeSeriesForPeriod,
  buildCashflowRows,
  defaultVisibleKeys,
  prepareChartRows,
  resetSeriesKeys,
  resolveVisibleKeys,
  seriesForMode,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
  syncVisibleKeysForMode,
  toggleSeriesKey,
} from "./cashflowStack";

export default function Owner({ ctx }) {
  const [period, setPeriod] = useState("Year to date");
  const [modeChoice, setModeChoice] = useState("operating");
  const [visibleKeys, setVisibleKeys] = useState(() =>
    defaultVisibleKeys("operating"),
  );

  const history = useMemo(
    () => buildCashflowRows(cashHistory(ctx.data.journal, ctx.selected)),
    [ctx.data.journal, ctx.selected],
  );
  const periodRows = useMemo(
    () => sliceCashflowPeriod(history, period, ctx.selected),
    [history, period, ctx.selected],
  );
  const hasDebt = useMemo(
    () => periodRows.some((m) => m.principalCents !== 0 || m.interestCents !== 0),
    [periodRows],
  );
  const mode = hasDebt ? modeChoice : "operating";
  const allKeys = useMemo(
    () => seriesForMode(mode).map((s) => s.key),
    [mode],
  );
  const availableSeries = useMemo(
    () => activeSeriesForPeriod(periodRows, mode),
    [periodRows, mode],
  );
  const availableKeys = useMemo(
    () => availableSeries.map((s) => s.key),
    [availableSeries],
  );
  const effectiveVisibleKeys = useMemo(
    () => resolveVisibleKeys(visibleKeys, mode, availableKeys),
    [visibleKeys, mode, availableKeys],
  );

  const summary = useMemo(
    () => summarizeCashflowPeriod(periodRows, effectiveVisibleKeys, mode),
    [periodRows, effectiveVisibleKeys, mode],
  );
  const chartRows = useMemo(
    () => prepareChartRows(periodRows, effectiveVisibleKeys, mode),
    [periodRows, effectiveVisibleKeys, mode],
  );

  const range =
    (periodRows.length > 1 ? label(periodRows[0].key, true) + " – " : "") +
    label(ctx.selected, true);

  const switchMode = (nextMode) => {
    setModeChoice(nextMode);
    setVisibleKeys((prev) => syncVisibleKeysForMode(prev, nextMode));
  };

  const handleToggleSeries = (key) => {
    setVisibleKeys((prev) =>
      toggleSeriesKey(
        syncVisibleKeysForMode(prev, mode),
        key,
        allKeys,
        availableKeys,
      ),
    );
  };

  const handleResetSeries = () => {
    setVisibleKeys(resetSeriesKeys(allKeys));
  };

  const primaryAmount =
    mode === "afterDebt" ? summary.totals.afterDebt : summary.totals.noi;
  const primaryTitle =
    mode === "afterDebt" ? "After debt service" : "Net operating income";

  const ariaScope =
    periodRows.length === 1
      ? `Stacked cash flow for ${range}`
      : `Monthly stacked cash flow for ${range}`;
  const ariaLabel = summary.isFullStack
    ? `${ariaScope} showing how ${primaryTitle} and operating expenses add up to revenue.`
    : `${ariaScope} showing ${summary.visibleLabel}.`;

  return (
    <section className="ownerCash analyticsModule">
      <div className="ownerTop">
        <h2>Cash flow</h2>
        <div className="cfTopControls">
          {hasDebt && (
            <div
              className="cfMode"
              role="group"
              aria-label="Cash flow basis"
            >
              <button
                type="button"
                aria-pressed={mode === "operating"}
                onClick={() => switchMode("operating")}
              >
                Operating
              </button>
              <button
                type="button"
                aria-pressed={mode === "afterDebt"}
                onClick={() => switchMode("afterDebt")}
              >
                After debt
              </button>
            </div>
          )}
          <select
            className="quietSelect"
            aria-label="Cash flow period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            {["Month", "Year to date", "Last 12 months"].map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="ownerHeadline">
        <div className="cfHeadRow">
          <div className="cfHeadPrimary">
            <span className="cfEyebrow">{primaryTitle}</span>
            <strong>{summary.hasActivity ? money(primaryAmount) : "—"}</strong>
          </div>
          {summary.hasActivity && (
            <div className="cfMetaRow">
              <span className="cfMetaItem">
                Revenue <b>{money(summary.totals.income)}</b>
              </span>
              {!summary.isFullStack && summary.activeKeys.length > 1 && (
                <span className="cfMetaItem">
                  {summary.visibleLabel}{" "}
                  <b>{money(summary.totals.visibleSum)}</b>
                </span>
              )}
              {hasDebt && mode === "operating" && (
                <button
                  type="button"
                  className="cfMetaBtn"
                  onClick={() => switchMode("afterDebt")}
                >
                  After debt <b>{money(summary.totals.afterDebt)}</b>
                </button>
              )}
              {hasDebt && mode === "afterDebt" && (
                <button
                  type="button"
                  className="cfMetaBtn"
                  onClick={() => switchMode("operating")}
                >
                  NOI <b>{money(summary.totals.noi)}</b>
                </button>
              )}
            </div>
          )}
        </div>
        {!summary.hasActivity && (
          <p>No cash activity recorded for {range}.</p>
        )}
      </div>

      <CashflowStackChart
        rows={chartRows}
        mode={mode}
        availableSeries={availableSeries}
        visibleKeys={effectiveVisibleKeys}
        summary={summary}
        ariaLabel={ariaLabel}
        onToggleSeries={handleToggleSeries}
        onResetSeries={handleResetSeries}
        onNavigate={(page, filter) => ctx.go(page, filter)}
      />
    </section>
  );
}
