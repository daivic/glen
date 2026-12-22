import { Growth } from "./Investment.jsx";
import React, { useState } from "react";
import { Download } from "lucide-react";
import { Disclosure, money, month, download } from "./common";
import { forecast, label } from "./finance";
import { AnalyticsChart, MetricTabs } from "./Analytics.jsx";
import { Choice } from "./Choice.jsx";
import {
  applyProjectionDebt,
  projectionTableSchema,
  PROJECTION_DEBT_COLOR,
} from "./projectionDebt";
import "./projections.css";

export function Projections(ctx) {
  const [view, change] = useState("signed");
  const [scenario, set] = useState({
      renew: 80,
      growth: 0,
      cost: 0,
      horizon: 12,
    }),
    [unit, select] = useState("");
  const relevant = (xs) =>
    unit ? xs.filter((x) => x.property_id === unit) : xs;
  const scopedProps = relevant(ctx.props);
  const baseRows = forecast(
    {
      ...ctx,
      props: scopedProps,
      payments: relevant(ctx.payments),
      expenses: relevant(ctx.expenses),
    },
    month,
    scenario,
  );
  const { rows, hasScheduledDebt, totals } = applyProjectionDebt(baseRows, {
    props: scopedProps,
    investments: ctx.data.investments,
    groups: ctx.data.groups,
  });
  const { columns, headings } = projectionTableSchema(hasScheduledDebt);
  const csv = () =>
    download(
      new Blob(
        [
          [headings, ...rows.map((r) => [r.key, ...columns.map((k) => r[k])])]
            .map((a) => a.join(","))
            .join("\n"),
        ],
        { type: "text/csv" },
      ),
      "forecast.csv",
    );
  const rangeText = `${label(rows[0].key, true)} – ${label(rows.at(-1).key, true)}`;
  const showDebtBreakdown = view === "net" && hasScheduledDebt;
  const headlineAmount =
    view === "signed"
      ? totals.signed
      : hasScheduledDebt
        ? totals.afterDebt
        : totals.net;
  const isCustomScenario =
    scenario.renew !== 80 || scenario.growth !== 0 || scenario.cost !== 0;

  return (
    <div className="projection">
      <div className="tools projTools">
        <Choice
          label="Property"
          value={unit}
          onChange={select}
          options={[
            ["", "All properties"],
            ...ctx.props.map((p) => [p.property_id, p.name]),
          ]}
        />
        <div className="toolPair">
          <Choice
            label="Horizon"
            mode="inline"
            value={String(scenario.horizon)}
            onChange={(v) => set({ ...scenario, horizon: +v })}
            options={[
              ["3", "3M"],
              ["6", "6M"],
              ["12", "12M"],
              ["24", "24M"],
            ]}
          />
          <button type="button" className="secondary" onClick={csv}>
            <Download size={15} />
            Export
          </button>
        </div>
      </div>
      <section className="forecast">
        <div className="panel analyticsCard">
          <MetricTabs
            tabs={[
              ["signed", "Scheduled rent"],
              ["net", "Projected net"],
            ]}
            value={view}
            onChange={change}
            ariaLabel="Projection metric"
          />
          <strong>{money(headlineAmount)}</strong>
          <p>{rangeText}</p>
          {showDebtBreakdown && (
            <div className="projDebtLegend" aria-label="Projected net breakdown">
              <span className="projDebtItem">
                <span
                  className="projDebtSwatch"
                  style={{
                    background: totals.afterDebt < 0 ? "#ab4826" : "#627251",
                  }}
                  aria-hidden="true"
                />
                <span>Net cash</span>
              </span>
              <span className="projDebtItem">
                <span
                  className="projDebtSwatch"
                  style={{ background: PROJECTION_DEBT_COLOR }}
                  aria-hidden="true"
                />
                <span>Scheduled debt</span>
              </span>
              <span className="projDebtItem">
                <span className="projDebtSwatch isLine" aria-hidden="true" />
                <span>Operating net</span>
              </span>
            </div>
          )}
          <AnalyticsChart
            data={rows}
            dataKey={view}
            debtBreakdown={showDebtBreakdown}
            debtColor={PROJECTION_DEBT_COLOR}
            metricLabel={view === "signed" ? "Scheduled rent" : "Projected net"}
            positiveColor={view === "signed" ? "#b6552d" : "#627251"}
            ariaLabel={
              view === "signed"
                ? `Monthly scheduled rent from ${rangeText}.`
                : showDebtBreakdown
                  ? `Monthly projected operating net, scheduled debt, and net cash from ${rangeText}.`
                  : `Monthly projected net from ${rangeText}.`
            }
          />
        </div>
      </section>
      <Disclosure
        summary="Adjust projection assumptions"
        onToggle={(e) => {
          if (e.currentTarget.open) change("net");
        }}
      >
        <div className="inputs">
          {isCustomScenario && (
            <div className="inputsReset">
              <button
                type="button"
                className="link"
                onClick={() =>
                  set({ ...scenario, renew: 80, growth: 0, cost: 0 })
                }
              >
                Reset defaults
              </button>
            </div>
          )}
          {[
            [0, 100, "renew", "Renewal likelihood"],
            [-20, 30, "growth", "Rent change at renewal"],
            [-30, 50, "cost", "Expense change"],
          ].map(([min, max, k, title]) => (
            <label key={k}>
              <div className="between">
                {title}
                <b>{scenario[k]}%</b>
              </div>
              <input
                type="range"
                aria-label={title}
                min={min}
                max={max}
                value={scenario[k]}
                onChange={(e) => {
                  change("net");
                  set({ ...scenario, [k]: +e.target.value });
                }}
              />
            </label>
          ))}
        </div>
        <p className="explain">
          Expenses average the prior 6 full months.
        </p>
      </Disclosure>
      <Disclosure summary="Monthly breakdown">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {headings.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{label(r.key, true)}</td>
                  {columns.map((k) => (
                    <td key={k}>{money(r[k])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                {columns.map((k) => (
                  <td key={k}>{money(totals[k])}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </Disclosure>
      <Disclosure summary="Property value & equity">
        <Growth
          records={relevant(ctx.data.investments)}
          prop={ctx.prop}
          open={ctx.open}
          horizon={scenario.horizon}
        />
      </Disclosure>
    </div>
  );
}
