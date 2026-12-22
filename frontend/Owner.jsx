import React, { useState } from "react";
import { cashHistory } from "./owner";
import { Disclosure, money } from "./common";
import { label } from "./finance";
import { AnalyticsChart, MetricTabs } from "./Analytics.jsx";

function Costs({ rows, ctx }) {
  const [by, set] = useState("Service");
  const groups = new Map();
  for (const row of rows) {
    const source = ctx.data.book.find(
      (b) => b.id === (row.reversal_of || row.id),
    );
    const expense = ctx.expenses.find((e) => e.id === source?.expense_id);
    const bill = ctx.data.bills.find((b) => b.id === expense?.bill_id);
    const job = ctx.repairs.find((r) => r.id === bill?.repair_id);
    const name =
      by === "Unit"
        ? ctx.prop(row).name
        : by === "Reporter"
        ? job?.name || "No linked reporter"
        : job?.title || expense?.title || row.memo || "Other";
    groups.set(name, (groups.get(name) || 0) + Math.round(row.amount * 100));
  }
  return (
    <Disclosure
      summary="Maintenance"
      meta={money(rows.reduce((s, x) => s + x.amount, 0))}
    >
      <div className="switcher">
        {["Service", "Unit", "Reporter"].map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={by === k}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {by === "Reporter" && (
        <p>Who reported the linked repair, not who owes the cost.</p>
      )}
      {[...groups]
        .sort((a, b) => b[1] - a[1])
        .map(([name, total]) => (
          <div key={name} className="cashLine">
            <span>{name}</span>
            <b>{money(total / 100)}</b>
          </div>
        ))}
    </Disclosure>
  );
}

export default function Owner({ ctx }) {
  const [period, set] = useState("Year to date"),
    [choice, show] = useState("cash");
  const history = cashHistory(ctx.data.journal, ctx.selected);
  const rows = history.slice(
    -(period === "Month"
      ? 1
      : period === "Year to date"
      ? Number(ctx.selected.slice(5))
      : 12),
  );
  const total = (k) =>
    rows.reduce((s, r) => s + Math.round(r[k] * 100), 0) / 100;
  const repairs = rows.flatMap((m) => m.repairs);
  const hasDebt = rows.some((m) => m.principal || m.interest);
  const metric = !hasDebt && choice === "cash" ? "net" : choice;
  const titles = {
    ...(hasDebt ? { cash: "After debt service" } : {}),
    net: "Net operating income",
    income: "Revenue",
  };
  const records = total("entries") > 0;
  const debt = total("principal") + total("interest");
  const range =
    (rows.length > 1 ? label(rows[0].key, true) + " – " : "") +
    label(ctx.selected, true);
  const debtNote = !records
    ? "No cash activity recorded"
    : hasDebt
    ? `${money(debt)} in loan payments recorded`
    : "No loan payments recorded";

  return (
    <section className="ownerCash analyticsModule">
      <div className="ownerTop">
        <h2>Cash flow</h2>
        <select
          className="quietSelect"
          aria-label="Cash flow period"
          value={period}
          onChange={(e) => set(e.target.value)}
        >
          {["Month", "Year to date", "Last 12 months"].map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </div>
      <div className="ownerHeadline">
        <MetricTabs
          tabs={Object.entries(titles)}
          value={metric}
          onChange={show}
          ariaLabel="Cash flow metric"
        />
        <strong>{records ? money(total(metric)) : "—"}</strong>
        {!records && <p>No cash activity recorded for {range}.</p>}
      </div>
      <AnalyticsChart
        data={history}
        dataKey={metric}
        metricLabel={titles[metric]}
        isInPeriod={(r) => rows.includes(r)}
        ariaLabel={`Monthly ${titles[metric]} for the last 12 months. Selected period: ${range}. ${debtNote}. Lighter bars are outside the selected period.`}
      />
      {records && (
        <Disclosure summary="How the numbers add up">
          {[
            ["Revenue", money(total("income"))],
            ["Operations, including paid bills", money(-total("operations"))],
            ["Net operating income", money(total("net"))],
            ...(hasDebt
              ? [
                  ["Mortgage interest", money(-total("interest"))],
                  ["Principal paid", money(-total("principal"))],
                  ["After debt service", money(total("cash"))],
                ]
              : [["Loan payments (interest & principal)", "None posted"]]),
          ].map(([k, v]) => (
            <div className="cashLine" key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <p>
            {range}. Cash entries posted to Books only. Excludes deposits,
            capital spending, unpaid bills, and scheduled loan payments not
            posted to Books.
          </p>
          <button
            type="button"
            className="link"
            onClick={() => ctx.go("Books")}
          >
            Review books →
          </button>
        </Disclosure>
      )}
      {repairs.length ? (
        <Costs rows={repairs} ctx={ctx} />
      ) : (
        <Disclosure summary="Maintenance">
          <p>
            No payments categorized as repairs and maintenance this period.
            Review expense categories in Books.
          </p>
          <button
            type="button"
            className="link"
            onClick={() => ctx.go("Expenses")}
          >
            View expenses →
          </button>
        </Disclosure>
      )}
    </section>
  );
}
