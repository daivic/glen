import Reviews from "./Reviews";
import { Bills } from "./Bills";
import Reports, { ExpenseAccount } from "./Reports";
import React, { useState } from "react";
import { date, month, money, Field, sum, Empty, Row, Tag } from "./common";
import { csv } from "./Payments";
import { parseBank } from "./statement";
import "./books.css";
const defaultBank = "Bank of America";
const cents = (n) => Math.round(Number(n) * 100);
const label = (e, prop) => prop(e).name + " · " + e.kind + " · " + e.memo;
export default function Books(ctx) {
  const { data, prop, props } = ctx;
  const [period, set] = useState(month),
    [unit, scope] = useState(""),
    [tab, show] = useState(
      ctx.filter === "Sharing" && ctx.config.private
        ? "Sharing"
        : ctx.filter === "Bills"
          ? "Bills"
          : "Cash book",
    );
  const rows = data.book.filter(
    (e) => e.posted.startsWith(period) && (!unit || unit === e.property_id),
  );
  const income = sum(
      rows.filter((e) =>
        ["Rent", "Assistance", "Other income"].includes(e.kind),
      ),
    ),
    expenses = -sum(
      rows.filter((e) => ["Expense", "Bank fee"].includes(e.kind)),
    );
  return (
    <div className="books">
      <div className="tools">
        {[
          "Cash book",
          "Bills",
          "Reports",
          "Reconcile",
          "Activity",
          ...(ctx.config.private ? ["Sharing"] : []),
        ].map((t) => (
          <button
            key={t}
            className={tab === t ? "primary" : "secondary"}
            onClick={() => show(t)}
          >
            {t}
          </button>
        ))}
        {tab !== "Sharing" && tab !== "Activity" && tab !== "Bills" && (
          <input
            type="month"
            aria-label="Statement month"
            value={period}
            onChange={(e) => e.target.value && set(e.target.value)}
          />
        )}
        {tab === "Cash book" && (
          <>
            <select
              aria-label="Unit"
              value={unit}
              onChange={(e) => scope(e.target.value)}
            >
              <option value="">All units</option>
              {props.map((p) => (
                <option key={p.property_id} value={p.property_id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                csv("cash-book-" + period, [
                  [
                    "Posted",
                    "Unit",
                    "Type",
                    "Memo",
                    "Amount",
                    "Entry ID",
                    "Statement line",
                  ],
                  ...rows.map((e) => [
                    e.posted,
                    prop(e).name,
                    e.kind,
                    e.memo,
                    e.amount,
                    e.id,
                    e.line_id,
                  ]),
                ])
              }
            >
              Export
            </button>
          </>
        )}
      </div>
      {tab === "Sharing" ? (
        <Reviews {...ctx} />
      ) : tab === "Cash book" ? (
        <>
          <div className="panel balances">
            {[
              ["Cash income", income],
              ["Expenses", expenses],
              ["Net income", (cents(income) - cents(expenses)) / 100],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{money(v)}</b>
              </div>
            ))}
          </div>
          <p>
            Net deposit activity of{" "}
            {money(
              sum(
                rows.filter((e) =>
                  ["Deposit", "Deposit refund"].includes(e.kind),
                ),
              ),
            )}{" "}
            is excluded from income.
          </p>
          <section className="panel flush">
            {!rows.length && <Empty>No entries this month.</Empty>}
            {rows.map((e) => (
              <div className="bookItem" key={e.id}>
                <span>
                  {prop(e).name} · {e.kind}
                  <small>
                    {date(e.posted)} · {e.memo} ·{" "}
                    {e.opening
                      ? "Carried forward"
                      : e.line_id
                        ? "Matched"
                        : "Unmatched"}
                  </small>
                </span>
                <b>{money(e.amount)}</b>
              </div>
            ))}
          </section>
        </>
      ) : tab === "Bills" ? (
        <Bills {...ctx} />
      ) : tab === "Reports" ? (
        <Reports {...ctx} period={period} />
      ) : tab === "Activity" ? (
        <section className="panel flush">
          {!data.audit.length && <Empty>No statement activity yet.</Empty>}
          {data.audit.map((a) => (
            <div className="bookItem" key={a.id}>
              <span>
                {a.action} · {new Date(a.created).toLocaleString()}
                <small>{a.detail}</small>
              </span>
            </div>
          ))}
        </section>
      ) : (
        <Reconcile {...ctx} period={period} />
      )}
    </div>
  );
}

function Reconcile(ctx) {
  const [bank, set] = useState(defaultBank);
  return (
    <>
      <label>
        Bank nickname · use a distinct name for each account
        <input
          list="banks"
          value={bank}
          maxLength={100}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <datalist id="banks">
        {[
          ...new Set([defaultBank, ...ctx.data.bank.map((b) => b.account)]),
        ].map((b) => (
          <option key={b}>{b}</option>
        ))}
      </datalist>
      {bank.trim() && (
        <Statement key={bank + ctx.period} {...ctx} bank={bank.trim()} />
      )}
    </>
  );
}

function Statement({ data, bank, period, run, busy, prop, props, config }) {
  const lines = data.bank.filter(
    (b) => b.account === bank && b.posted.startsWith(period),
  );
  const closed = data.closes.find(
    (b) => b.account === bank && b.period.startsWith(period),
  );
  const [preview, set] = useState([]),
    [error, warn] = useState(""),
    [selected, pick] = useState(""),
    [opening, start] = useState(""),
    [ending, end] = useState("");
  const remaining = lines.filter((l) => !l.matched);
  const diff = (cents(ending) - cents(opening) - cents(sum(lines))) / 100;
  const book = data.book.filter(
    (e) => !e.opening && !e.line_id && e.posted.slice(0, 7) <= period,
  );
  const call = (path, more) =>
    run(path, { bank, date: period + "-01", ...more }, "Statement updated");
  async function read(file) {
    set([]);
    warn("");
    if (!file) return;
    try {
      if (file.size > 4000000) throw Error("Choose a CSV under 4 MB.");
      const rows = parseBank(await file.text());
      if (!rows.length || rows.some((r) => !r.date.startsWith(period)))
        throw Error(
          "Choose a file for " + period + " only, or change the month above.",
        );
      set(rows);
    } catch (e) {
      warn(e.message);
    }
  }
  return (
    <>
      {!closed && (
        <details className="panel" open={!lines.length || !!preview.length}>
          <summary>Import bank CSV</summary>
          <p>
            {config.demo && "Use fictional statements only. "}Choose a monthly
            export with Date, Description and signed Amount. Deposits should be
            positive. Matching imports skip repeated lines.
          </p>
          {config.demo && book.some((e) => e.posted.startsWith(period)) && (
            <button
              className="secondary"
              onClick={() =>
                csv("demo-statement-" + period, [
                  ["Date", "Description", "Amount"],
                  ...book
                    .filter((e) => e.posted.startsWith(period))
                    .map((e) => [
                      e.posted,
                      "Demo · " + label(e, prop),
                      e.amount,
                    ]),
                ])
              }
            >
              Download sample CSV
            </button>
          )}
          <input
            type="file"
            aria-label="Statement CSV"
            accept=".csv,text/csv"
            onChange={(e) => {
              read(e.target.files[0]);
              e.target.value = "";
            }}
          />
          {error && <p role="alert">{error}</p>}
          {!!preview.length && (
            <>
              <div className="entries">
                {preview.map((r, i) => (
                  <div className="bookItem" key={i}>
                    {r.date} · {r.description} <b>{money(+r.amount)}</b>
                  </div>
                ))}
              </div>
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  if (await call("bank-import", { lines: preview })) set([]);
                }}
              >
                Import {preview.length} lines · {money(sum(preview))} net
              </button>
            </>
          )}
        </details>
      )}
      {!!lines.length && (
        <>
          <section className="panel">
            <h3>
              {closed ? "Closed statement" : remaining.length + " unmatched"} ·{" "}
              {money(sum(lines))} net movement
            </h3>
            {closed ? (
              <>
                <p>
                  {money(closed.opening)} opening · {money(closed.ending)}{" "}
                  ending
                </p>
                <details>
                  <summary>Reopen statement</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      call("reopen-month", {
                        notes: e.currentTarget.notes.value,
                      });
                    }}
                  >
                    <Field label="Reason" name="notes" maxLength={240} />
                    <button disabled={busy} className="secondary">
                      Confirm reopen
                    </button>
                  </form>
                </details>
              </>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    call("close-month", { opening, ending });
                  }}
                >
                  <div className="pair">
                    <Field
                      type="number"
                      step=".01"
                      label="Opening balance"
                      name="opening"
                      onChange={(e) => start(e.target.value)}
                    />
                    <Field
                      type="number"
                      step=".01"
                      label="Ending balance"
                      name="ending"
                      onChange={(e) => end(e.target.value)}
                    />
                  </div>
                  <p>
                    {opening && ending ? money(diff) + " difference · " : ""}
                    Closing locks this statement’s matches. Unmatched book
                    entries carry forward.
                  </p>
                  <button
                    disabled={
                      busy ||
                      !!remaining.length ||
                      !opening ||
                      !ending ||
                      !!diff
                    }
                    className="primary"
                  >
                    Close statement
                  </button>
                </form>
              </>
            )}
            <button
              className="secondary"
              onClick={() =>
                csv("statement-" + period, [
                  [
                    "Bank",
                    bank,
                    "Month",
                    period,
                    "Status",
                    closed ? "Closed" : "Open",
                  ],
                  [
                    "Opening",
                    closed?.opening ?? opening,
                    "Net",
                    sum(lines),
                    "Ending",
                    closed?.ending ?? ending,
                  ],
                  ["Posted", "Description", "Amount", "Matched", "Entries"],
                  ...lines.map((l) => [
                    l.posted,
                    l.description,
                    l.amount,
                    l.matched,
                    data.book
                      .filter((e) => e.line_id === l.id)
                      .map((e) => e.id)
                      .join(" "),
                  ]),
                ])
              }
            >
              Export statement
            </button>
          </section>
          <section className="panel flush">
            {[...remaining, ...lines.filter((l) => l.matched)].map((l) => (
              <React.Fragment key={l.id}>
                <Row
                  title={l.description}
                  sub={date(l.posted)}
                  right={
                    <>
                      <b>{money(l.amount)}</b>
                      <Tag>{l.matched ? "Matched" : "Open"}</Tag>
                    </>
                  }
                  onClick={() => pick(selected === l.id ? "" : l.id)}
                />
                {selected === l.id && (
                  <Match
                    {...{ l, book, prop, data, closed, call, busy, props }}
                  />
                )}
              </React.Fragment>
            ))}
          </section>
        </>
      )}
      <details className="panel">
        <summary>
          {book.length} unmatched book entries through {period} · all accounts
        </summary>
        <div className="entries">
          {book.map((e) => (
            <div className="bookItem" key={e.id}>
              {date(e.posted)} · {label(e, prop)}
              <b>{money(e.amount)}</b>
            </div>
          ))}
        </div>
      </details>
    </>
  );
}
function Match({ l, book, prop, data, closed, call, busy, props }) {
  const [chosen, set] = useState([]),
    [q, search] = useState("");
  const selected = book.filter((e) => chosen.includes(e.id));
  const diff = (cents(l.amount) - cents(sum(selected))) / 100;
  const act = (path, extra) => call(path, { id: l.id, ...extra });
  return (
    <div className="match">
      {l.matched ? (
        <>
          {data.book
            .filter((e) => e.line_id === l.id)
            .map((e) => (
              <p key={e.id}>
                {label(e, prop)} · {money(e.amount)}
              </p>
            ))}
          {!closed && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => act("unmatch")}
            >
              Unmatch
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            {l.description} · Exact amounts appear first. Verify the payer
            before matching.
          </p>
          {l.amount < 0 &&
            data.bills
              .filter(
                (b) =>
                  b.approved && b.balance === -l.amount && b.issued <= l.posted,
              )
              .map((b) => (
                <div key={b.id} className="panel">
                  <b>
                    {b.vendor} · {b.invoice}
                  </b>
                  <p>
                    {prop(b).name} · {b.title}. Confirm this withdrawal paid the
                    invoice before posting.
                  </p>
                  <button
                    className="primary"
                    disabled={busy || !!chosen.length}
                    onClick={() =>
                      act("match", { bill: b.id, revision: b.revision })
                    }
                  >
                    Record and match bill
                  </button>
                </div>
              ))}
          {data.checks
            .filter(
              (c) =>
                c.bank === l.account &&
                c.amount === l.amount &&
                c.deposited &&
                c.deposited <= l.posted &&
                !c.returned &&
                !c.cleared,
            )
            .map((c) => (
              <div key={c.id} className="panel">
                <strong>
                  {
                    prop(
                      data.payments.find((p) => p.payment_id === c.payment_id),
                    ).name
                  }{" "}
                  · {c.authority} #{c.reference}
                </strong>
                <p>
                  Deposit {c.deposit_ref} · {date(c.deposited)}. This posts{" "}
                  {money(c.amount)} on {date(l.posted)} and credits the agency
                  share.
                </p>
                <button
                  className="primary"
                  disabled={busy || !!chosen.length}
                  onClick={() => act("match", { reference: c.id })}
                >
                  Clear and match check
                </button>
              </div>
            ))}
          <input
            aria-label="Find entries"
            placeholder="Search unit or memo"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="entries">
            {book
              .filter((e) =>
                label(e, prop).toLowerCase().includes(q.toLowerCase()),
              )
              .sort(
                (a, b) =>
                  Number(b.amount === l.amount) - Number(a.amount === l.amount),
              )
              .map((e) => (
                <label key={e.id} className="bookItem">
                  <input
                    type="checkbox"
                    checked={chosen.includes(e.id)}
                    onChange={(v) =>
                      set(
                        v.target.checked
                          ? [...chosen, e.id]
                          : chosen.filter((x) => x !== e.id),
                      )
                    }
                  />
                  <span>
                    {label(e, prop)}
                    <small>{date(e.posted)}</small>
                  </span>
                  <b>{money(e.amount)}</b>
                </label>
              ))}
          </div>
          <button
            className="primary"
            disabled={busy || !!diff}
            onClick={() => act("match", { entries: selected.map((e) => e.id) })}
          >
            {diff ? money(diff) + " remaining" : "Match selected entries"}
          </button>
          <details>
            <summary>
              New {l.amount < 0 ? "expense" : "non-rent income"}
            </summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  "bank-entry",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
              }}
            >
              <Field
                name="property"
                label="Unit"
                options={[
                  ["", "Choose a unit"],
                  ...props.map((p) => [p.property_id, p.name]),
                ]}
              />
              {l.amount < 0 && <ExpenseAccount data={data} />}
              <button className="secondary" disabled={busy}>
                Create and match
              </button>
            </form>
          </details>
          <details>
            <summary>Imported in error?</summary>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => act("remove-line")}
            >
              Remove unmatched line
            </button>
          </details>
        </>
      )}
    </div>
  );
}
