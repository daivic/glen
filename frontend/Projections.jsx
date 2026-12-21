import { Growth } from "./Investment";
import React, { useState } from "react";
import { Download } from "lucide-react";
import { money, month, download } from "./common";
import { forecast, label } from "./finance";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
export function Projections(ctx) {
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
    "Net cash flow",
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
  return (
    <div className="projection">
      <div className="tools">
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
        <button className="secondary" onClick={csv}>
          <Download />
          Export
        </button>
      </div>
      <section className="forecast">
        <div className="panel">
          <p>Projected net cash flow</p>
          <strong>{money(totals("net"))}</strong>
          <small>
            {label(rows[0].key, true)} – {label(rows.at(-1).key, true)}
          </small>
          <div className="legend">
            <span>
              <i />
              Scheduled
            </span>
            <span>
              <i style={{ background: "#dfac89" }} />
              Renewals
            </span>
            <span>
              <i style={{ background: "#647052" }} />
              Net
            </span>
          </div>
          <div className="chart">
            <ResponsiveContainer>
              <ComposedChart data={rows}>
                <CartesianGrid vertical={false} stroke="#ebe5de" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis
                  tickFormatter={(n) => "$" + n / 1000 + "k"}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip formatter={money} />
                <Bar
                  dataKey="signed"
                  name="Scheduled"
                  fill="#b44e2b"
                  stackId="a"
                />
                <Bar
                  dataKey="renewal"
                  name="Renewals"
                  fill="#dfac89"
                  stackId="a"
                />
                <Line
                  dataKey="net"
                  name="Net"
                  strokeWidth={3}
                  stroke="#647052"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel inputs">
          <div className="between">
            <h2>Assumptions</h2>
            <button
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
                onChange={(e) => set({ ...scenario, [k]: +e.target.value })}
              />
            </label>
          ))}
        </div>
      </section>
      <p className="explain">
        Scheduled rent includes unpaid installments from next month.
        Month-to-month leases assume continued occupancy until a move-out is
        recorded. Renewals assume continued occupancy after expiration at the
        probability above. Expenses use the previous six full months, including
        months without entries. Deposits, arrears and new listings are excluded.
      </p>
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
      <Growth
        records={relevant(ctx.data.investments)}
        prop={ctx.prop}
        open={ctx.open}
        horizon={scenario.horizon}
      />
    </div>
  );
}
