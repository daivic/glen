import { csv } from "./Payments";
import React, { useEffect, useState } from "react";
import {
  Area,
  Bar,
  ComposedChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, date, money, today } from "./common";
import { label } from "./finance";
import "./performance.css";

export function usePerformance(selected, data, complex = "") {
  const [result, set] = useState(null);
  useEffect(() => {
    let active = true;
    api(
      "performance?month=" +
        selected +
        "&complex=" +
        encodeURIComponent(complex),
    )
      .then((value) => {
        if (active) set({ ...value, selected, complex });
      })
      .catch(() => {
        if (active) set({ error: true, selected, complex });
      });
    return () => {
      active = false;
    };
  }, [selected, data, complex]);
  return result?.selected === selected && result.complex === complex
    ? result
    : null;
}
const percent = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";
export default function Performance({ report, ctx }) {
  const [view, change] = useState("Vacancy"),
    [focus, set] = useState("");
  if (!report || report.error)
    return (
      <p>
        {report?.error
          ? "Rent history is unavailable. Refresh to retry."
          : "Loading rent history…"}
      </p>
    );
  const { months, t12 } = report;
  if (!months.length) return null;
  const selected = months.at(-1);
  const current = months.find((x) => x.m === focus) || selected;
  const gaps = report.gaps.filter((x) => x.m === current.m);
  const vacancy = view === "Vacancy";
  const plotted = months.map((x) => ({
    ...x,
    label: label(x.m.slice(0, 7)),
    potential: x.unit_days ? x.potential : null,
    collected: x.unit_days ? x.collected : null,
  }));
  return (
    <section className="performance">
      <div className="history">
        <div className="between">
          <h2>Trailing 12 months</h2>
          <div className="periodTabs">
            {["Vacancy", "Rent"].map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => change(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <div className="perfStats">
          {(vacancy
            ? [
                [percent(t12.vacancy), "Vacancy"],
                [t12.vacant_days, "Vacant unit-days"],
                [money(t12.vacancy_loss), "Estimated loss"],
              ]
            : [
                [money(t12.collected), "Collected"],
                [money(t12.potential), "Potential"],
                [money(t12.prepaid), "Prepaid"],
              ]
          ).map(([v, k]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <div style={{ height: 178 }}>
          <ResponsiveContainer>
            <ComposedChart
              data={plotted}
              margin={{ top: 6, right: 10, bottom: 0, left: -12 }}
              onClick={(e) => {
                if (plotted[e?.activeTooltipIndex])
                  set(plotted[e.activeTooltipIndex].m);
              }}
            >
              <CartesianGrid
                vertical={false}
                stroke="#e7dfd6"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                minTickGap={4}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={60}
                domain={
                  vacancy
                    ? [0, (max) => Math.max(4, Math.ceil(max))]
                    : [0, "auto"]
                }
                tickFormatter={(v) =>
                  vacancy
                    ? v + "%"
                    : v >= 1000
                      ? "$" + v / 1000 + "k"
                      : money(v)
                }
              />
              <Tooltip
                formatter={vacancy ? percent : money}
                contentStyle={{ borderRadius: 10 }}
              />
              {vacancy ? (
                <Area
                  name="Vacancy"
                  type="linear"
                  dataKey="vacancy"
                  stroke="#b14d28"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#b14d28" }}
                  fill="#f1d3c1"
                  isAnimationActive={false}
                />
              ) : (
                <>
                  <Bar
                    name="Collected"
                    dataKey="collected"
                    fill="#69775d"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                  <Line
                    name="Potential"
                    dataKey="potential"
                    stroke="#b14d28"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="between">
          <p>
            {vacancy
              ? "Vacant days ÷ tracked unit-days"
              : "Green bars show collections. The clay line shows potential rent."}{" "}
            · {months.filter((x) => x.unit_days).length} of 12 months tracked
          </p>
          <button
            className="link"
            onClick={() =>
              csv("rental-performance-" + report.selected, [
                [
                  "Month",
                  "Tracked unit-days",
                  "Vacant days",
                  "Vacancy (%)",
                  "Estimated vacancy loss",
                  "Potential",
                  "Billed",
                  "Collected",
                  "Prepaid",
                  "Resident due",
                  "Agency due",
                  "Pending checks included in agency due",
                  "Missing rent schedules",
                ],
                ...[...months, t12].map((x) => [
                  x.m?.slice(0, 7) || "T12",
                  x.unit_days,
                  x.vacant_days,
                  x.vacancy,
                  x.vacancy_loss,
                  x.potential,
                  x.billed,
                  x.collected,
                  x.prepaid,
                  x.resident_due,
                  x.agency_due,
                  x.pending,
                  x.missing_schedules,
                ]),
              ])
            }
          >
            Export T12
          </button>
        </div>
      </div>
      <div className="rentGap">
        <div className="between">
          <h2>Rent breakdown</h2>
          <select
            aria-label="Rent breakdown month"
            value={current.m}
            onChange={(e) => set(e.target.value)}
          >
            {months
              .slice()
              .reverse()
              .map((x) => (
                <option key={x.m} value={x.m}>
                  {label(x.m.slice(0, 7), true)}
                </option>
              ))}
          </select>
        </div>
        {current.unit_days > 0 && (
          <h3>
            {money(current.collected)}{" "}
            <small>of {money(current.potential)} potential</small>
          </h3>
        )}
        <div className="collectionMeter">
          {[
            "collected",
            "prepaid",
            "agency_due",
            "resident_due",
            "vacancy_loss",
          ].map((k) => (
            <i
              key={k}
              style={{
                width:
                  (current.potential
                    ? (100 * current[k]) / current.potential
                    : 0) + "%",
              }}
            />
          ))}
        </div>
        <p>
          {money(current.resident_due)} resident · {money(current.agency_due)}{" "}
          agency · {money(current.vacancy_loss)} vacancy
          {current.prepaid > 0 && " · " + money(current.prepaid) + " prepaid"}
        </p>
        <div className="gapRows">
          {gaps.map((x) => {
            const charge = ctx.charges.find(
              (c) => c.payment_id === x.payment_id,
            );
            const unit = ctx.props.find((p) => p.property_id === x.property_id);
            return (
              <button
                key={x.payment_id || x.property_id}
                onClick={() =>
                  ctx.open(
                    charge ? "Payment details" : "Property details",
                    charge || unit,
                  )
                }
                disabled={!unit || (!!x.payment_id && !charge)}
              >
                <span>
                  <b>
                    {x.name} · {charge ? x.tenant : "Vacant"}
                  </b>
                  {!x.payment_id ? (
                    <small>{x.vacant} vacant days · estimated loss</small>
                  ) : (
                    <>
                      {x.resident_due > 0 && (
                        <small>
                          Resident{" "}
                          {x.payment_date < today
                            ? "past due"
                            : "due " + date(x.payment_date)}{" "}
                          · {money(x.resident_due)}
                        </small>
                      )}
                      {x.agency_due > 0 && (
                        <small>
                          {x.authority} · {money(x.agency_due)}
                          {x.pending_check > 0 &&
                            " (" + money(x.pending_check) + " pending)"}
                        </small>
                      )}
                    </>
                  )}
                </span>
                <b>
                  {money(x.payment_id ? x.resident_due + x.agency_due : x.loss)}{" "}
                  ›
                </b>
              </button>
            );
          })}
        </div>
        {!gaps.length && (
          <p>
            {!current.unit_days
              ? "No history for this month."
              : current.missing_schedules
                ? "Some occupied units have no rent schedule."
                : "No outstanding installments or vacancy recorded."}
          </p>
        )}
      </div>
      <details>
        <summary>How these figures work</summary>
        <p>
          Collections are applied to the rent month, including later receipts.
          Portfolio cash flow uses receipt dates. Potential is scheduled rent
          plus estimated vacancy loss at the current asking rent, prorated by
          vacant days and capped at the unbilled portion. Prepayments reduce
          balances separately. Vacancy uses lease dates through today. History
          begins at unit creation or the earliest known lease. Missing history
          can understate vacancy. {t12.missing_schedules} occupied unit-months
          have no scheduled rent. Pending checks remain in agency balances.
        </p>
      </details>
    </section>
  );
}
