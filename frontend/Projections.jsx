import { Growth } from "./Investment.jsx";
import React, { useState } from "react";
import { Download } from "lucide-react";
import { Disclosure, money, month, download } from "./common";
import { forecast, label } from "./finance";
import { AnalyticsChart, MetricTabs } from "./Analytics.jsx";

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
  const rows = forecast(
    {
      ...ctx,
      props: relevant(ctx.props),
      payments: relevant(ctx.payments),
      expenses: relevant(ctx.expenses),
    },
    month,
    scenario,
  );
  const totals = (k) => rows.reduce((s, r) => s + r[k], 0);
  const columns = ["signed", "renewal", "spent", "net"];
  const headings = [
    "Period",
    "Scheduled rent",
    "Renewal estimate",
    "Expenses",
    "Net before debt",
  ];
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
  const basisText =
    view === "signed" ? "Scheduled unpaid rent" : "Before debt";

  return (
    <div className="projection">
      <div className="tools projTools">
        <select
          aria-label="Property"
          value={unit}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All properties</option>
          {ctx.props.map((p) => (
            <option key={p.property_id} value={p.property_id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="toolPair">
          <select
            aria-label="Horizon"
            value={scenario.horizon}
            onChange={(e) => set({ ...scenario, horizon: +e.target.value })}
          >
            {[3, 6, 12, 24].map((x) => (
              <option value={x} key={x}>
                {x} months
              </option>
            ))}
          </select>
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
          <strong>{money(totals(view))}</strong>
          <p>
            {rangeText} · {basisText}
          </p>
          <AnalyticsChart
            data={rows}
            dataKey={view}
            metricLabel={
              view === "signed" ? "Scheduled rent" : "Net before debt"
            }
            positiveColor={view === "signed" ? "#b6552d" : "#627251"}
            ariaLabel={`Monthly ${view === "signed" ? "scheduled rent" : "projected net before debt"} from ${rangeText}.`}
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
          <div className="between">
            <h2>Assumptions</h2>
            <button
              type="button"
              className="link"
              onClick={() =>
                set({ ...scenario, renew: 80, growth: 0, cost: 0 })
              }
            >
              Reset
            </button>
          </div>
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
          Scheduled rent includes unpaid installments from next month.
          Month-to-month leases assume continued occupancy until a move-out is
          recorded. Renewals assume continued occupancy after expiration at the
          probability above. Operating expenses exclude mortgage interest and
          use the previous six full months, including months without entries.
          Deposits, arrears and new listings are excluded.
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
                  <td key={k}>{money(totals(k))}</td>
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
