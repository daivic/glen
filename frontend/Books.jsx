import Reviews from "./Reviews";
import { Bills } from "./Bills";
import Reports, { ExpenseAccount } from "./Reports";
import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Rectangle,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { formatAxisCurrency } from "./owner";
import { useCompactChart } from "./Analytics";
import {
  INCOME_KINDS,
  EXPENSE_KINDS,
  DEPOSIT_KINDS,
  OTHER_GROUP_ID,
  cents,
  booksExportScope,
  filterBooksRows,
  getBooksBarOpacity,
  isChartBarSelected,
  summarizeBooksCashFlow,
} from "./booksChart";
import { date, month, money, Field, sum, Empty, Row, Tag } from "./common";
import { csv } from "./Payments";
import { parseBank } from "./statement";
import "./books.css";
import "./booksWalk.css";
const defaultBank = "Bank of America";
const label = (e, prop) => prop(e).name + " · " + e.kind + " · " + e.memo;
const INITIAL_LEDGER_ROWS = 6;

function BooksChartTooltip({ active, payload, hasInflow, hasOutflow }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="chartTip">
      <div className="chartTipHead">
        <span>{row.label}</span>
        <small>
          {row.count} {row.count === 1 ? "entry" : "entries"}
        </small>
      </div>
      <div className="booksTipLines">
        {hasInflow && (
          <span>
            <i className="booksDot in" /> Cash in <b>{money(row.inflow)}</b>
          </span>
        )}
        {hasOutflow && (
          <span>
            <i className="booksDot out" /> Cash out <b>{money(row.outflow)}</b>
          </span>
        )}
      </div>
    </div>
  );
}
export default function Books(ctx) {
  const { data, prop, props } = ctx;
  const [period, set] = useState(month),
    [unit, scope] = useState(""),
    [kindFilter, setKindFilter] = useState("all"),
    [groupFilter, setGroupFilter] = useState(""),
    [expanded, setExpanded] = useState(false),
    [tab, show] = useState(
      ctx.filter === "Sharing" && ctx.config.private
        ? "Sharing"
        : ctx.filter === "Bills"
          ? "Bills"
          : "Cash book",
    );
  const compact = useCompactChart();
  useEffect(() => {
    setGroupFilter("");
    setKindFilter("all");
    setExpanded(false);
  }, [period, unit]);
  const rows = data.book.filter(
    (e) => e.posted.startsWith(period) && (!unit || unit === e.property_id),
  );
  const income = sum(rows.filter((e) => INCOME_KINDS.includes(e.kind))),
    expenses = -sum(rows.filter((e) => EXPENSE_KINDS.includes(e.kind))),
    deposits = sum(rows.filter((e) => DEPOSIT_KINDS.includes(e.kind)));

  const byComplex = !unit;
  const {
    summaryGroups,
    chartGroups,
    otherGroup,
    hasInflow,
    hasOutflow,
    hasChartData,
    resolveGroup,
  } = summarizeBooksCashFlow({
    rows,
    data,
    prop,
    byComplex,
    maxBars: compact ? 5 : 8,
    maxLabelLen: compact ? 13 : 16,
  });
  const activeGroup =
    summaryGroups.some((g) => g.id === groupFilter) ||
    (otherGroup && groupFilter === OTHER_GROUP_ID)
      ? groupFilter
      : "";
  const filteredRows = filterBooksRows({
    rows,
    activeGroup,
    kindFilter,
    otherGroup,
    resolveGroup,
  });
  const hasDeposits = rows.some((e) => DEPOSIT_KINDS.includes(e.kind));
  const shownRows = expanded
    ? filteredRows
    : filteredRows.slice(0, INITIAL_LEDGER_ROWS);
  const kpis = [
    ["Cash income", income],
    ["Expenses", expenses],
    ["Net income", (cents(income) - cents(expenses)) / 100],
    ...(hasDeposits || deposits !== 0 ? [["Net deposits", deposits]] : []),
  ];
  const exportScope = booksExportScope({ period, unit, props });
  const toggleGroup = (id) => {
    if (!id) return;
    setGroupFilter((cur) => (cur === id ? "" : id));
    setExpanded(false);
  };
  const renderBarShape = (fill, selectedStroke) => (barProps) => {
    const { x, y, width, height, payload } = barProps;
    if (!payload || width <= 0 || height <= 0) return null;
    const selected = isChartBarSelected(payload, activeGroup);
    const opacity = getBooksBarOpacity(payload, activeGroup);
    return (
      <Rectangle
        x={x}
        y={y}
        width={width}
        height={height}
        radius={[4, 4, 0, 0]}
        fill={fill}
        fillOpacity={opacity}
        stroke={selected ? selectedStroke : "none"}
        strokeWidth={selected ? 1.5 : 0}
        style={{ cursor: "pointer" }}
        onClick={(e) => {
          e.stopPropagation();
          toggleGroup(payload.id);
        }}
      />
    );
  };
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
              type="button"
              className="secondary"
              aria-label={exportScope.ariaLabel}
              title={exportScope.ariaLabel}
              onClick={() =>
                csv(exportScope.filename, [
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
              <Download size={15} />
              {exportScope.buttonText}
            </button>
          </>
        )}
      </div>
      {tab === "Sharing" ? (
        <Reviews {...ctx} />
      ) : tab === "Cash book" ? (
        <>
          <section className="panel booksSummaryPanel">
            <div className="booksKpiStrip">
              {kpis.map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{money(v)}</b>
                </div>
              ))}
            </div>
            {hasChartData && (
              <div className="booksChartSection">
                <div className="booksChartHead">
                  <div className="booksChartTitleRow">
                    <h3>
                      {byComplex
                        ? "Cash flow by property"
                        : "Cash flow by category"}
                    </h3>
                    <div className="booksLegend">
                      {hasInflow && (
                        <span>
                          <i className="booksDot in" /> Cash in
                        </span>
                      )}
                      {hasOutflow && (
                        <span>
                          <i className="booksDot out" /> Cash out
                        </span>
                      )}
                    </div>
                  </div>
                  {summaryGroups.length > 1 && (
                    <div className="booksGroupControl">
                      <select
                        className="booksGroupSelect"
                        aria-label={
                          byComplex
                            ? "Filter ledger by property"
                            : "Filter ledger by category"
                        }
                        value={activeGroup}
                        onChange={(e) => {
                          setGroupFilter(e.target.value);
                          setExpanded(false);
                        }}
                      >
                        <option value="">
                          {byComplex ? "All properties" : "All categories"}
                        </option>
                        {summaryGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.label}
                          </option>
                        ))}
                        {otherGroup && (
                          <option value={otherGroup.id}>
                            {otherGroup.label}
                          </option>
                        )}
                      </select>
                    </div>
                  )}
                </div>
                <div
                  className="booksChartWrap"
                  role="img"
                  aria-label="Cash in and cash out summary chart"
                >
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart
                      data={chartGroups}
                      margin={{ left: 0, right: 8, top: 8, bottom: 0 }}
                      onClick={(state) => {
                        const clicked = state?.activeLabel;
                        if (clicked) toggleGroup(clicked);
                      }}
                    >
                      <CartesianGrid
                        vertical={false}
                        stroke="#ece6dd"
                        strokeDasharray="2 4"
                      />
                      <XAxis
                        dataKey="id"
                        interval={0}
                        tickFormatter={(id) =>
                          chartGroups.find((g) => g.id === id)?.shortLabel || id
                        }
                        tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        width={compact ? 44 : 52}
                        tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={formatAxisCurrency}
                      />
                      <Tooltip
                        cursor={{ fill: "#f4efe7", radius: 6 }}
                        content={
                          <BooksChartTooltip
                            hasInflow={hasInflow}
                            hasOutflow={hasOutflow}
                          />
                        }
                        isAnimationActive={false}
                      />
                      {hasInflow && (
                        <Bar
                          dataKey="inflow"
                          name="Cash in"
                          fill="#627251"
                          maxBarSize={32}
                          isAnimationActive={false}
                          shape={renderBarShape("#627251", "#3d4931")}
                        />
                      )}
                      {hasOutflow && (
                        <Bar
                          dataKey="outflow"
                          name="Cash out"
                          fill="#b6552d"
                          maxBarSize={32}
                          isAnimationActive={false}
                          shape={renderBarShape("#b6552d", "#7d3518")}
                        />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </section>
          <section className="panel flush">
            {rows.length > 0 && (
              <div className="booksLedgerHead">
                <span>
                  <b>Ledger</b>
                  <small>
                    {filteredRows.length === rows.length
                      ? `${rows.length} ${rows.length === 1 ? "entry" : "entries"}`
                      : `${filteredRows.length} of ${rows.length} entries`}
                  </small>
                  {activeGroup && (
                    <span className="booksActiveFilter">
                      {summaryGroups.find((g) => g.id === activeGroup)?.label ||
                        otherGroup?.label}
                      <button
                        type="button"
                        aria-label="Clear property filter"
                        onClick={() => {
                          setGroupFilter("");
                          setExpanded(false);
                        }}
                      >
                        ×
                      </button>
                    </span>
                  )}
                </span>
                <div className="booksFilterPills" role="group" aria-label="Entry type">
                  {[
                    ["all", "All"],
                    ["income", "Income"],
                    ["expense", "Expenses"],
                    ...(hasDeposits ? [["deposit", "Deposits"]] : []),
                  ].map(([k, text]) => (
                    <button
                      key={k}
                      type="button"
                      className={kindFilter === k ? "pill active" : "pill"}
                      onClick={() => {
                        setKindFilter(k);
                        setExpanded(false);
                      }}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!filteredRows.length && (
              <Empty>
                {rows.length
                  ? "No entries match this filter."
                  : "No entries this month."}
              </Empty>
            )}
            {shownRows.map((e) => (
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
                <b className={e.amount < 0 ? "neg" : ""}>{money(e.amount)}</b>
              </div>
            ))}
            {filteredRows.length > INITIAL_LEDGER_ROWS && (
              <div className="listRevealBar">
                <button
                  type="button"
                  className="link"
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded
                    ? "Show fewer entries"
                    : `Show all ${filteredRows.length} entries`}
                </button>
              </div>
            )}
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
      <label className="booksBankField">
        Bank account
        <input
          list="banks"
          value={bank}
          placeholder="Distinct account name"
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
            {config.demo && "Fictional statements only. "}Monthly CSV with Date,
            Description, and signed Amount (deposits positive). Duplicate lines
            are skipped.
          </p>
          <div className="booksImportActions">
            {config.demo && book.some((e) => e.posted.startsWith(period)) && (
              <button
                type="button"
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
          </div>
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
                    Closing locks this statement’s matches; unmatched entries
                    carry forward.
                  </p>
                  <div className="booksStmtActions">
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
                    <button
                      type="button"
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
                  </div>
                </form>
              </>
            )}
            {closed && (
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  csv("statement-" + period, [
                    [
                      "Bank",
                      bank,
                      "Month",
                      period,
                      "Status",
                      "Closed",
                    ],
                    [
                      "Opening",
                      closed.opening,
                      "Net",
                      sum(lines),
                      "Ending",
                      closed.ending,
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
            )}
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
          <p>Exact amounts appear first. Verify the payer before matching.</p>
          {l.amount < 0 &&
            data.bills
              .filter(
                (b) =>
                  b.approved && b.balance === -l.amount && b.issued <= l.posted,
              )
              .map((b) => (
                <div key={b.id} className="matchSuggestion">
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
              <div key={c.id} className="matchSuggestion">
                <strong>
                  {
                    prop(
                      data.payments.find((p) => p.payment_id === c.payment_id),
                    ).name
                  }{" "}
                  · {c.authority} #{c.reference}
                </strong>
                <p>
                  Deposit {c.deposit_ref} · {date(c.deposited)}. Posts{" "}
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
