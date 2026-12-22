import React, { useState } from "react";
import { date, money, Field, Amount, today, Empty, Parts } from "./common";
import { Choice } from "./Choice.jsx";
import { csv } from "./Payments";
import { balances, periodEnd } from "./ledger";
import { label, monthAt } from "./finance";
import "./booksWalk.css";

export function ExpenseAccount({ data }) {
  return (
    <Field
      name="account"
      label="Expense account"
      value="5090"
      options={data.chart
        .filter((a) => a.class === "Expense")
        .map((a) => [a.code, a.code + " — " + a.name])}
    />
  );
}

export default function Reports(ctx) {
  const { data, period, props, prop, run, busy } = ctx;
  const [report, choose] = useState("Income statement"),
    [scope, filter] = useState(""),
    [span, range] = useState("Month"),
    [account, select] = useState(""),
    [glExpanded, setGlExpanded] = useState(false);
  const end = periodEnd(period),
    start =
      (span === "Month"
        ? period
        : span === "Year to date"
          ? period.slice(0, 4) + "-01"
          : monthAt(period, -11)) + "-01";
  const all = data.journal.filter(
    (e) =>
      e.posted <= end &&
      (!scope ||
        scope === e.property_id ||
        scope ===
          "group:" +
            data.groups.find((g) => g.property_id === e.property_id)?.building),
  );
  const periodRows = all.filter((e) => e.posted >= start);
  const journal = report === "General ledger",
    pnl = report === "Income statement",
    trial = report === "Trial balance";
  const summary = balances(data.chart, pnl ? periodRows : all);
  const names = Object.fromEntries(
    data.chart.map((a) => [a.code, a.code + " — " + a.name]),
  );
  const exportNames = Object.fromEntries(
    data.chart.map((a) => [a.code, a.code + " · " + a.name]),
  );
  const entries = periodRows.filter(
    (e) => !account || [e.debit, e.credit].includes(account),
  );
  const makeGroup = (map) => (type) =>
    summary.rows
      .filter((a) => a.class === type && a.amount)
      .map((a) => [map[a.code], a.amount]);
  const makeTable = (map) => {
    const group = makeGroup(map);
    return trial
      ? [
          ["Account", "Debit", "Credit"],
          ...summary.rows.map((a) => [map[a.code], a.debit, a.credit]),
          ["Total", summary.debits, summary.credits],
        ]
      : pnl
        ? [
            ["Account", "Amount"],
            ...group("Income"),
            ["Total income", summary.income],
            ...group("Expense"),
            ["Total expenses", summary.expenses],
            ["Net income", summary.profit],
          ]
        : [
            ["Account", "Amount"],
            ...group("Asset"),
            ["Total assets", summary.assets],
            ...group("Liability"),
            ["Total liabilities", summary.liabilities],
            ...group("Equity"),
            ["Cumulative earnings", summary.profit],
            ["Total liabilities and equity", summary.right],
          ];
  };
  const table = makeTable(names);
  const exportRows = journal
    ? [
        [
          "Date",
          "Unit",
          "Description",
          "Debit",
          "Credit",
          "Amount",
          "Entry ID",
          "Reversal of",
          ...(ctx.readOnly ? ["Current bank match"] : []),
        ],
        ...entries.map((e) => [
          e.posted,
          prop(e).name,
          e.memo,
          exportNames[e.debit],
          exportNames[e.credit],
          e.amount,
          e.id,
          e.reversal_of,
          ...(ctx.readOnly ? [e.bank_status] : []),
        ]),
      ]
    : makeTable(exportNames);
  const locked = data.locks[0]?.through_date;
  const units = props.map((p) => [p.property_id, p.name]);
  const title = scope.startsWith("group:")
    ? scope.slice(6)
    : units.find(([id]) => id === scope)?.[1] || "All units";
  const dates =
    pnl || journal ? date(start) + " – " + date(end) : "As of " + date(end);
  return (
    <>
      <div className="tools">
        <Choice
          label="Report"
          value={report}
          onChange={choose}
          options={[
            "Income statement",
            "Balance sheet",
            "Trial balance",
            "General ledger",
          ].map((t) => [t, t])}
        />
        <Choice
          label="Report property"
          value={scope}
          onChange={filter}
          mode="dialog"
          options={[
            ["", "All units"],
            ...[...new Set(data.groups.map((g) => g.building))].map((g) => [
              "group:" + g,
              g,
            ]),
            ...units,
          ]}
        />
        {(pnl || journal) && (
          <Choice
            label="Report period"
            value={span}
            onChange={range}
            options={["Month", "Year to date", "Trailing 12 months"].map(
              (t) => [t, t],
            )}
          />
        )}
        {journal && (
          <Choice
            label="Ledger account"
            value={account}
            onChange={select}
            mode="dialog"
            options={[
              ["", "All accounts"],
              ...data.chart.map((a) => [a.code, names[a.code]]),
            ]}
          />
        )}
        <button
          className="secondary"
          onClick={() =>
            csv(report + "-" + period, [[report, title, dates], ...exportRows])
          }
        >
          Export report
        </button>
      </div>
      <section className="panel">
        <div className="booksReportHead">
          <h2>{report}</h2>
          <span className="booksReportMeta">
            <Parts items={[title, dates]} />
          </span>
        </div>
        {journal ? (
          <>
            {ctx.readOnly && (
              <p className="booksNotice">
                Current bank matches:{" "}
                {entries.filter((e) => e.bank_status === "Unmatched").length}{" "}
                unmatched cash entries.
              </p>
            )}
            {!entries.length && <Empty>No entries in this range.</Empty>}
            {!!entries.length && (
              <div className="booksGlList">
                {(glExpanded ? entries : entries.slice(0, 10)).map((e) => (
                  <div className="bookItem" key={e.id}>
                    <span>
                      {ctx.readOnly
                        ? prop(e).name
                        : e.memo + " — " + prop(e).name}
                      <small>
                        <Parts
                          items={[
                            date(e.posted),
                            e.kind,
                            ctx.readOnly && e.bank_status,
                            e.reversal_of && "Reversal",
                          ]}
                        />
                      </small>
                      <span className="glPosting">
                        <span>Dr {names[e.debit]}</span>
                        <span className="glPostingSep" aria-hidden="true">
                          →
                        </span>
                        <span>Cr {names[e.credit]}</span>
                      </span>
                      {!ctx.readOnly &&
                        ["Adjustment", "Opening"].includes(e.kind) &&
                        !e.reversal_of &&
                        !data.journal.some((x) => x.reversal_of === e.id) && (
                          <Reverse {...{ e, run, busy }} />
                        )}
                    </span>
                    <b>{money(e.amount)}</b>
                  </div>
                ))}
              </div>
            )}
            {entries.length > 10 && (
              <div className="listRevealBar">
                <button
                  type="button"
                  className="link"
                  onClick={() => setGlExpanded((v) => !v)}
                >
                  {glExpanded
                    ? "Show fewer entries"
                    : `Show all ${entries.length} entries`}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="scroll">
            <table className="reportTable">
              <thead>
                <tr>
                  {table[0].map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.slice(1).map(([name, ...amounts]) => (
                  <tr
                    key={name}
                    className={/^(Total|Net)/.test(name) ? "subtotal" : ""}
                  >
                    <td>{name}</td>
                    {amounts.map((n, i) => (
                      <td key={i}>{money(n)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!pnl && !trial && !journal && (
          <p className="booksNotice">
            Enter opening balances before relying on balance sheet totals.
          </p>
        )}
      </section>
      {!ctx.readOnly && (
        <div className="panel flush booksAccordionGroup">
          <Entry {...{ units, run, busy, data }} />
          <details>
            <summary>
              Close books —{" "}
              {locked ? "Locked through " + date(locked) : "All periods open"}
            </summary>
            <p>
              Applies to all properties. Locking prevents backdated postings and
              bank edits through the selected month; unlocking removes the
              accounting lock while keeping statement locks.
            </p>
            {end < today && (!locked || locked < end) && (
              <Lock
                {...{ busy, run }}
                day={end}
                text={"Lock through " + label(period, true)}
              />
            )}
            {locked && (
              <Lock
                {...{ busy, run }}
                day={locked}
                unlock
                text="Unlock all periods"
              />
            )}
            {end >= today && <p>Select a completed month to lock it.</p>}
          </details>
        </div>
      )}
    </>
  );
}
function Lock({ busy, run, day, text, unlock }) {
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        if (
          await run(
            unlock ? "unlock-books" : "lock-books",
            { date: day, notes: f.notes.value },
            "Accounting lock updated",
          )
        )
          f.reset();
      }}
    >
      <Field
        label={unlock ? "Reason for reopening" : "Review note"}
        name="notes"
        maxLength={240}
      />
      <button className="secondary" disabled={busy}>
        {text}
      </button>
    </form>
  );
}
function Reverse({ busy, run, e }) {
  const [request] = useState(() => crypto.randomUUID());
  return (
    <details>
      <summary>Reverse posting</summary>
      <form
        onSubmit={(v) => {
          v.preventDefault();
          run("reverse-journal", {
            request,
            id: e.id,
            date: today,
            notes: v.currentTarget.notes.value,
          });
        }}
      >
        <Field name="notes" label="Reason" maxLength={240} />
        <button disabled={busy}>Reverse today</button>
      </form>
    </details>
  );
}
function Entry({ units, run, busy, data }) {
  const [request, update] = useState(() => crypto.randomUUID());
  const options = [
    ["", "Select account"],
    ...data.chart
      .filter(
        (a) =>
          ["Asset", "Liability", "Equity"].includes(a.class) &&
          a.code !== "2100",
      )
      .map((a) => [a.code, a.code + " — " + a.name]),
  ];
  return (
    <details>
      <summary>New journal entry</summary>
      <p>
        Opening balances set starting amounts without bank entries. Use Payments
        for rent or deposits and Expenses for mortgage interest.
      </p>
      <form
        key={request}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          if (
            await run(
              "journal",
              { ...Object.fromEntries(new FormData(f)), request },
              "Entry posted",
            )
          ) {
            update(crypto.randomUUID());
            f.closest("details").open = false;
          }
        }}
      >
        <Field
          name="kind"
          label="Entry type"
          options={[
            ["opening", "Opening balance"],
            ["movement", "Cash movement"],
            ["adjustment", "Noncash adjustment"],
          ]}
        />
        <Field
          name="property"
          label="Unit"
          options={[["", "Select unit"], ...units]}
        />
        <div className="pair">
          <Field
            name="date"
            type="date"
            value={today}
            max={today}
            label="Posting date"
          />
          <Amount name="amount" label="Amount" />
        </div>
        <Field name="debit" label="Debit" options={options} />
        <Field name="credit" label="Credit" options={options} />
        <Field name="notes" label="Memo" maxLength={240} />
        <button className="primary" disabled={busy}>
          Post entry
        </button>
      </form>
    </details>
  );
}
