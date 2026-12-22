import { daysLate, rentAging } from "./aging";
import { CollectionsStackedBar } from "./CollectionsCharts";
import {
  buildPaymentSegments,
  filterPaymentRows,
  formatAgencyDueText,
  formatAgencyLabel,
  formatPropertyLabel,
  paidRowAmount,
  paymentRowSegmentDisplay,
  residentShare,
} from "./collectionsChart";
import {
  chargeDueBalance,
  formatPeriodRangeLabel,
  isCancelledCharge,
  isOverdueRentRangeDrill,
  isPeriodRange,
  matchesOverdueRentRange,
  matchesPeriod,
  monthInputValue,
} from "./paymentPeriod";
import React, { useEffect, useState } from "react";
import {
  date,
  money,
  month,
  today,
  Field,
  Amount,
  Row,
  Tag,
  Empty,
  download,
  sum,
} from "./common";
import { Choice } from "./Choice.jsx";
import "./booksWalk.css";
import "./payments.css";

const round = (n) => Math.round(n * 100) / 100;
const agency = (p) => round(p.assistance - p.agency_paid);
export function events(charges, host) {
  return charges.flatMap((p) => [
    ...p.receipts
      .filter((r) => host || r.kind !== "Assistance")
      .map((r) => ({
        ...p,
        amount: r.amount,
        paid_on: r.posted,
        payer: r.kind === "Assistance" ? p.authority : "Resident",
      })),
    ...(p.resident_due
      ? [{ ...p, amount: p.resident_due, paid_on: null, payer: "Resident" }]
      : []),
    ...(host && agency(p)
      ? [{ ...p, amount: agency(p), paid_on: null, payer: p.authority }]
      : []),
  ]);
}
export function csv(name, rows) {
  download(
    new Blob(
      [
        rows
          .map((row) =>
            row
              .map(
                (x) =>
                  '"' +
                  (typeof x === "number"
                    ? String(x)
                    : String(x ?? "")
                        .replace(/^\s*[=+@-]/, "'$&")
                        .replaceAll('"', '""')) +
                  '"',
              )
              .join(","),
          )
          .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
    name + ".csv",
  );
}
export function paymentState(p, host) {
  if (p.payment_status === "CHECKOUT" && p.ach_state === "processing") return "Processing";
  if (!p.resident_due) return host && agency(p) ? "Agency pending" : "Paid";
  return p.payment_date < today
    ? "Overdue"
    : p.payment_date > today
      ? "Scheduled"
      : "Due";
}
export function Payments({
  charges,
  host,
  byLease,
  prop,
  open,
  period,
  setPeriod,
  filter,
  setFilter,
  rentOnly,
  setRentOnly,
  search,
  setSearch,
}) {
  const [segment, setSegment] = useState(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    setSegment(null);
    setExpanded(false);
  }, [filter, period, rentOnly]);
  useEffect(() => {
    setExpanded(false);
  }, [search, segment]);
  const aging = host && filter === "Rent aging";
  const isRangedPeriod = isPeriodRange(period);
  const rangeLabel = isRangedPeriod ? formatPeriodRangeLabel(period) : "";
  const overdueRentRange = isOverdueRentRangeDrill({
    host,
    rentOnly,
    filter,
    period,
  });
  const outstandingOnly = aging || overdueRentRange;
  const monthMatch = (d) => matchesPeriod(d, period);
  const selected = charges.filter(
    (p) =>
      !isCancelledCharge(p) &&
      (!rentOnly || p.payment_type === "Rent") &&
      [
        prop(p).name,
        byLease(p)?.tenant,
        p.authority,
        p.carried ? "Prior rent" : p.payment_type,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const dueBalance = (p) => chargeDueBalance(p, { host });
  const rows = selected
    .filter((p) =>
      aging
        ? p.payment_type === "Rent" &&
          daysLate(p, today) > 0 &&
          dueBalance(p) > 0
        : overdueRentRange
          ? matchesOverdueRentRange(p, { period, asOf: today, host })
          : filter === "Collected"
            ? p.receipts.some(
                (r) => (host || r.kind !== "Assistance") && monthMatch(r.posted),
              )
            : monthMatch(p.payment_date) &&
              (filter === "All" ||
                filter === paymentState(p, host) ||
                (filter === "Assisted" && p.assistance) ||
                (filter === "Agency due" && agency(p)) ||
                (filter === "Unpaid" && (p.resident_due || (host && agency(p))))),
    )
    .sort(
      (a, b) =>
        Number(!dueBalance(a)) - Number(!dueBalance(b)) ||
        a.payment_date.localeCompare(b.payment_date) ||
        prop(a).name.localeCompare(prop(b).name),
    );

  const total = (fn) => sum(rows.map((p) => ({ amount: fn(p) })));
  const breakdown =
    host && filter !== "Collected"
      ? buildPaymentSegments(rows, { host, aging: outstandingOnly })
      : null;
  const singleSegment = breakdown?.singleSegment || null;
  const activeSegment =
    breakdown &&
    !singleSegment &&
    segment &&
    breakdown.segments.some((s) => s.key === segment && s.amount > 0)
      ? segment
      : null;
  const visibleRows = activeSegment
    ? filterPaymentRows(rows, activeSegment)
    : rows;
  const canCollapse =
    filter === "All" && !activeSegment && !search.trim() && visibleRows.length > 6;
  const unpaidCount = visibleRows.filter((p) => dueBalance(p) > 0).length;
  const initialLimit = Math.max(5, unpaidCount + 3);
  const displayRows =
    canCollapse && !expanded
      ? visibleRows.slice(0, initialLimit)
      : visibleRows;
  return (
    <div className="collections">
      <div className="tools payTools">
        <input
          className="paySearch"
          placeholder="Search payments"
          aria-label="Filter results"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Choice
          className="payStatusChoice"
          label="Status"
          value={filter}
          onChange={setFilter}
          options={[
            "All",
            "Unpaid",
            "Overdue",
            "Paid",
            "Scheduled",
            "Collected",
            ...(host ? ["Assisted", "Agency due", "Rent aging"] : []),
          ].map((s) => [s, !host && s === "Collected" ? "Payments made" : s])}
        />
        {rentOnly && (
          <button
            type="button"
            className="secondary"
            onClick={() => setRentOnly(false)}
          >
            Rent only ×
          </button>
        )}
        {!aging &&
          (isRangedPeriod ? (
            <button
              type="button"
              className="secondary payPeriodBtn payRangeBtn"
              aria-label={`Clear period ${rangeLabel}`}
              onClick={() => setPeriod("All dates")}
            >
              {rangeLabel} ×
            </button>
          ) : (
            <>
              {" "}
              <input
                className="payMonthInput"
                aria-label="Month"
                type="month"
                value={monthInputValue(period)}
                onChange={(e) => setPeriod(e.target.value || "All dates")}
              />
              <button
                type="button"
                className="secondary payPeriodBtn"
                onClick={() =>
                  setPeriod(period === "All dates" ? month : "All dates")
                }
              >
                {period === "All dates" ? "This month" : "All dates"}
              </button>
            </>
          ))}
        <button
          className="secondary payExportBtn"
          onClick={() =>
            !host ? csv("payments", [
              ["Unit", "Item", "Due date", "Your share", "You paid", "You owe"],
              ...rows.map(p => [prop(p).name, p.carried ? "Prior rent" : p.payment_type,
                p.payment_date, residentShare(p), p.resident_paid, p.resident_due]),
            ]) : csv(aging ? "rent-aging-" + today : "payments", [
              [
                "Unit",
                "Resident",
                "Item",
                "Due date",
                ...(aging ? ["Days past due"] : []),
                "Charge",
                "Prepaid rent",
                "Resident paid",
                "Resident due",
                "Assistance",
                "Agency cleared",
                "Check pending",
                "Agency due",
              ],
              ...visibleRows.map((p) => [
                prop(p).name,
                byLease(p)?.tenant,
                p.carried ? "Prior rent" : p.payment_type,
                p.payment_date,
                ...(aging ? [daysLate(p, today)] : []),
                p.amount,
                p.prepaid,
                p.resident_paid,
                p.resident_due,
                p.assistance,
                p.agency_paid,
                p.pending_check,
                agency(p),
              ]),
            ])
          }
        >
          Export
        </button>
      </div>
      {rows.length > 0 &&
        (breakdown ? (
          <div className="panel payBreakdown">
            <div className="payBreakdownHead">
              <div className="payBreakdownLead">
                <small>
                  {singleSegment
                    ? singleSegment.label
                    : breakdown.headlineLabel}
                </small>
                <b>
                  {money(
                    singleSegment
                      ? singleSegment.amount
                      : breakdown.headlineValue,
                  )}
                </b>
                {singleSegment?.pending > 0 && (
                  <span className="payBreakdownSub">
                    {money(singleSegment.pending)} pending
                  </span>
                )}
              </div>
              <span className="payBreakdownSub">
                {outstandingOnly
                  ? `${rows.length} past due ${rows.length === 1 ? "charge" : "charges"}`
                  : `${rows.length} ${rows.length === 1 ? "charge" : "charges"}`}
              </span>
            </div>
            {!singleSegment && (
              <CollectionsStackedBar
                segments={breakdown.segments}
                total={breakdown.totalValue}
                activeKey={activeSegment}
                onSelect={setSegment}
                countLabel="charge"
                ariaLabel={
                  outstandingOnly
                    ? "Past due rent breakdown by payer. Select a segment to filter charges."
                    : "Payment balances breakdown. Select a segment to filter charges."
                }
              />
            )}
          </div>
        ) : (
          <div className="panel balances payBalances">
            {(filter === "Collected"
              ? [
                  [
                    host ? "Received in period" : "Paid in period",
                    sum(
                      events(rows, host).filter(
                        (e) => e.paid_on && monthMatch(e.paid_on),
                      ),
                    ),
                  ],
                ]
              : host
                ? [
                    outstandingOnly
                      ? ["Total outstanding", total(dueBalance)]
                      : [
                          "Collected",
                          total((p) => p.resident_paid + p.agency_paid),
                        ],
                    ["Resident due", total((p) => p.resident_due)],
                    ["Agency due", total(agency)],
                  ]
                : [
                    ["Your share", total(residentShare)],
                    ["You paid", total((p) => p.resident_paid)],
                    ["You owe", total((p) => p.resident_due)],
                  ]
            ).map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{money(v)}</b>
              </div>
            ))}
          </div>
        ))}
      {aging && rows.length > 0 && (
        <section className="panel payAgingPanel">
          <div className="agingHead">
            <div className="agingTitle">
              <h3>Rent aging</h3>
              <span className="agingDate">{date(today)}</span>
            </div>
            <small>Agency balances include pending checks.</small>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Past due</th>
                  <th>Resident</th>
                  <th>Agency</th>
                  <th>Of which pending</th>
                </tr>
              </thead>
              <tbody>
                {rentAging(rows, today).map((b) => (
                  <tr key={b.label}>
                    <td>{b.label}</td>
                    <td>{money(b.resident)}</td>
                    <td>{money(b.agency)}</td>
                    <td>{money(b.pending)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="panel flush">
        {!visibleRows.length && (
          <Empty>
            {search.trim()
              ? "No charges match this search."
              : aging
                ? "No past-due rent."
                : filter === "Collected"
                  ? period === "All dates"
                    ? host
                      ? "No payments collected yet."
                      : "No payments made yet."
                    : isRangedPeriod
                      ? host
                        ? "No payments collected in this period."
                        : "No payments made in this period."
                      : host
                        ? "No payments collected in this month."
                        : "No payments made this month."
                  : filter !== "All"
                    ? `No ${filter.toLowerCase()} charges${period === "All dates" ? "." : isRangedPeriod ? " for this period." : " for this month."}`
                    : "No charges match this view."}
          </Empty>
        )}
        {displayRows.map((p) => {
          const segView =
            host && filter !== "Collected"
              ? paymentRowSegmentDisplay(p, activeSegment)
              : null;
          const rowState = paymentState(p, host);
          const receivedInPeriod =
            filter === "Collected"
              ? sum(
                  p.receipts.filter(
                    (r) =>
                      (host || r.kind !== "Assistance") && monthMatch(r.posted),
                  ),
                )
              : 0;
          const paidAmount = paidRowAmount(p, host);
          const chargeBasis = host ? p.amount : residentShare(p);
          const agencyBal = agency(p);
          const pendingBal = round(p.pending_check);
          const fullAgencyPending = agencyBal > 0 && pendingBal >= agencyBal;
          const rightAmount = segView
            ? segView.amount
            : filter === "Collected"
              ? receivedInPeriod
              : rowState === "Paid"
                ? paidAmount
                : rowState === "Agency pending"
                  ? agency(p)
                  : p.resident_due;
          const rightAmountText = segView
            ? money(segView.amount)
            : filter === "Collected"
              ? money(receivedInPeriod)
              : rowState === "Paid"
                ? money(paidAmount)
                : rowState === "Agency pending"
                  ? money(agency(p))
                  : money(p.resident_due);
          const rightQualifier = segView
            ? segView.suffix.trim()
            : filter === "Collected"
              ? "received"
              : rowState === "Paid"
                ? ""
                : rowState === "Agency pending"
                  ? fullAgencyPending
                    ? "agency pending"
                    : "agency due"
                  : host && p.assistance
                    ? "resident due"
                    : "due";
          const showBilledInSub =
            chargeBasis > 0 && round(rightAmount) !== round(chargeBasis);
          const rightShowsResidentDue =
            segView?.subAssistanceMode === "resident_filtered" ||
            (!segView &&
              filter !== "Collected" &&
              rowState !== "Paid" &&
              rowState !== "Agency pending");
          const rightShowsAgencyDue =
            segView?.subAssistanceMode === "agency_filtered" ||
            (!segView &&
              filter !== "Collected" &&
              rowState === "Agency pending");
          return (
            <Row
              key={p.payment_id}
              title={
                <span className="payRowTitle">
                  <span className="payRowName">
                    {host ? byLease(p)?.tenant : formatPropertyLabel(prop(p).name)}
                  </span>
                  <span className="payRowKind">
                    {p.carried ? "Prior rent" : p.payment_type}
                  </span>
                </span>
              }
              sub={
                <span className="paySub">
                  <span className="paySubLine">
                    {host && (
                      <span className="paySubItem">
                        {formatPropertyLabel(prop(p).name)}
                      </span>
                    )}
                    <span className="paySubItem">{date(p.payment_date)}</span>
                    {aging && (
                      <span className="paySubItem">
                        {daysLate(p, today)}d past due
                      </span>
                    )}
                    {showBilledInSub && (
                      <span className="paySubItem">
                        {money(chargeBasis)} {host ? "billed" : "share"}
                      </span>
                    )}
                    {!!p.prepaid && !segView?.hidePrepaidInSub && (
                      <span className="paySubItem">
                        {money(p.prepaid)} prepaid
                      </span>
                    )}
                  </span>
                  {!!p.assistance &&
                    (rightShowsResidentDue ? (
                      <span className="paySubLine paySubAssist">
                        <span className="paySubAuth">
                          {formatAgencyLabel(p.authority)}
                        </span>
                        <span className="paySubItem">
                          {agencyBal > 0
                            ? formatAgencyDueText(agencyBal, pendingBal, money)
                            : "paid"}
                        </span>
                      </span>
                    ) : rightShowsAgencyDue ? (
                      <span className="paySubLine paySubAssist">
                        <span className="paySubAuth">
                          {formatAgencyLabel(p.authority)}
                        </span>
                        {pendingBal > 0 && !fullAgencyPending && (
                          <span className="paySubItem">
                            includes {money(pendingBal)} pending
                          </span>
                        )}
                        {p.resident_due > 0 && (
                          <span className="paySubItem">
                            Resident due {money(p.resident_due)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="paySubLine paySubAssist">
                        <span className="paySubAuth">
                          {formatAgencyLabel(p.authority)}
                        </span>
                        <span className="paySubItem">
                          {money(p.assistance)} assistance
                        </span>
                        {p.resident_due > 0 && (
                          <span className="paySubItem">
                            {host ? "Resident" : "You"} due{" "}
                            {money(p.resident_due)}
                          </span>
                        )}
                        {agencyBal > 0 && (
                          <span className="paySubItem">
                            {formatAgencyDueText(agencyBal, pendingBal, money, {
                              agencyPrefix: true,
                            })}
                          </span>
                        )}
                      </span>
                    ))}
                </span>
              }
              right={
                <div className="payRowRight">
                  <div className="payRowFigure">
                    <b className="payRowAmount">{rightAmountText}</b>
                    {rightQualifier && (
                      <span className="payRowQualifier">{rightQualifier}</span>
                    )}
                  </div>
                  <span className="payRowStatus">
                    <Tag>{rowState}</Tag>
                  </span>
                </div>
              }
              onClick={() => open("Payment details", p)}
            />
          );
        })}
        {canCollapse && visibleRows.length > initialLimit && (
          <div className="listRevealBar">
            <button
              type="button"
              className="link"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded
                ? "Show fewer charges"
                : `Show all ${visibleRows.length} charges`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function Scan({ available, demo }) {
  const [scan, set] = useState({}),
    [loading, wait] = useState(false);
  async function read(file) {
    set({});
    if (!file) return;
    wait(true);
    try {
      const r = await fetch("/api/check-scan", {
        method: "POST",
        headers: { "X-Glen": "1" },
        body: file,
      });
      if (!r.ok) throw Error(await r.text());
      set(await r.json());
    } catch (e) {
      set({ error: e.message });
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p>
        {demo && "Fictional checks only. "}Optional scan for data entry; image
        is discarded. Deposit separately through your bank.
      </p>
      <Field
        label="Check image or PDF (up to 8 MB)"
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        disabled={loading}
        optional
        onChange={(e) => read(e.target.files[0])}
      />
      {loading ? (
        <p>Reading check…</p>
      ) : (
        <div key={scan.fingerprint || "manual"} className="checkfields">
          {scan.error && <p role="alert">{scan.error}</p>}
          {scan.fingerprint && (
            <p>
              Verify both fields against the original.{" "}
              {scan.amount ? "" : "Amount defaults to the unrecorded balance."}
            </p>
          )}
          <input
            type="hidden"
            name="fingerprint"
            value={scan.fingerprint || ""}
          />
          <Field
            label="Check number"
            name="reference"
            value={scan.reference}
            maxLength={64}
          />
          <Amount
            label="Check amount"
            name="amount"
            max={available}
            value={scan.amount || available}
          />
        </div>
      )}
      <input type="hidden" disabled={!loading} name="loading" value="1" />
    </>
  );
}
export function PaymentDetails({ p, owner, act, byLease, config, busy, data }) {
  const [request] = useState(() => crypto.randomUUID());
  const history = p.receipts.filter(r => owner || r.kind !== "Assistance");
  const held = sum(p.receipts),
    refunded = p.receipts.some((r) => r.kind === "Deposit refund");
  const id = p.payment_id,
    available = round(agency(p) - p.pending_check);
  function form(label, path, children, extra = {}) {
    return (
      <form
        className="collectionForm"
        onSubmit={(e) => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.currentTarget));
          if (!v.loading)
            act(
              path,
              {
                id,
                ...v,
                ...extra,
                ...(path === "share" ? { future: v.future === "yes" } : {}),
              },
              path === "pay" ? "Payment recorded" : "Ledger updated",
            );
        }}
      >
        {children}
        <button disabled={busy} className="primary">
          {label}
        </button>
      </form>
    );
  }
  const when = (label, min) => (
    <Field
      type="date"
      label={label}
      name="date"
      min={min}
      max={today}
      value={today}
    />
  );
  return (
    <div className="paymentDetail">
      <h3 className="payDetailTitle">
        <span>{byLease(p)?.tenant}</span>
        <span className="payDetailMeta">
          {p.payment_type} due {date(p.payment_date)}
        </span>
      </h3>
      {p.carried && (
        <p>
          Carried forward from the prior ledger. Amounts reflect the unpaid
          balance at import and activity since.
        </p>
      )}
      <dl>
        {[
          [p.carried ? "Opening balance" : "Total", p.amount],
          ...(p.payment_type === "Deposit" ? [["Deposit held", held]] : []),
          [
            owner ? "Resident share" : "Your share",
            round(p.amount - p.assistance),
          ],
          ...(p.prepaid ? [["Prepaid before import", p.prepaid]] : []),
          ...(p.resident_paid > 0
            ? [[owner ? "Resident paid" : "You paid", p.resident_paid]]
            : []),
          [owner ? "Resident due" : "You owe", p.resident_due],
          ...(p.assistance
            ? [
                [formatAgencyLabel(p.authority), p.assistance],
                ...(p.agency_paid > 0
                  ? [["Agency cleared", p.agency_paid]]
                  : []),
                ...(p.pending_check > 0
                  ? [["Checks pending", p.pending_check]]
                  : []),
                ...(agency(p) > 0 || !p.pending_check
                  ? [
                      [
                        p.pending_check > 0
                          ? "Agency due (incl. pending)"
                          : "Agency due",
                        agency(p),
                      ],
                    ]
                  : []),
              ]
            : []),
        ].map(([label, n], i) => (
          <div key={i}>
            <dt>{label}</dt>
            <dd>{money(n)}</dd>
          </div>
        ))}
      </dl>
      {owner &&
        p.payment_type === "Rent" &&
        p.payment_status === "PENDING" &&
        !p.resident_paid &&
        !p.prepaid &&
        !p.pending_check &&
        !p.agency_paid && (
          <details>
            <summary>
              {p.assistance ? "Edit" : "Set"} Section 8 housing assistance
            </summary>
            {form(
              "Save rent split",
              "share",
              <>
                <Field
                  name="authority"
                  label="Housing authority"
                  value={p.authority}
                  maxLength={140}
                  optional
                />
                <Amount
                  label="Monthly assistance (enter 0 to remove)"
                  name="amount"
                  min={0}
                  max={p.amount}
                  value={p.assistance}
                />
                <Field
                  label="Apply to"
                  name="future"
                  options={[
                    ["no", "This installment"],
                    ["yes", "This and future rent on this lease"],
                  ]}
                />
              </>,
            )}
          </details>
        )}
      {owner && available > 0 && (
        <details>
          <summary>
            Record agency check ({money(available)} outstanding)
          </summary>
          {form(
            "Record check",
            "check",
            <>
              <Scan available={available} demo={config.demo} />
              {when("Received on")}
            </>,
          )}
        </details>
      )}
      {!owner &&
        data.checkStatus
          .filter((c) => c.payment_id === id)
          .map((c, i) => (
            <p key={i} className="payCheckLine">
              <span>Housing assistance</span>
              <b>{money(c.amount)}</b>
              <span>
                {c.returned
                  ? "Returned " + date(c.returned)
                  : c.cleared
                    ? "Cleared " + date(c.cleared)
                    : c.deposited
                      ? "Deposited " + date(c.deposited)
                      : "Received " + date(c.received)}
              </span>
            </p>
          ))}
      {owner &&
        data.checks
          .filter((c) => c.payment_id === id)
          .map((c) => (
            <details key={c.id}>
              <summary className="payCheckSummary">
                <span>Check #{c.reference}</span>
                <b>{money(c.amount)}</b>
                <span>
                  {c.returned
                    ? "Returned"
                    : c.cleared
                      ? "Cleared"
                      : c.deposited
                        ? "Deposited"
                        : "Received"}
                </span>
              </summary>
              <p className="payCheckLine">
                <span>Received {date(c.received)}</span>
                {c.deposited && (
                  <span>
                    {c.bank} #{c.deposit_ref} {date(c.deposited)}
                  </span>
                )}
                {c.cleared && <span>Cleared {date(c.cleared)}</span>}
              </p>
              {c.returned ? (
                <p className="payCheckLine">
                  <span>{date(c.returned)}</span>
                  <span>{c.reason}</span>
                </p>
              ) : (
                <>
                  {!c.deposited ? (
                    <>
                      <p>
                        Submit the original through your bank first.{" "}
                        <a
                          href="https://www.bankofamerica.com/smallbusiness/online-banking/cash-management/remote-deposit/"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Bank of America deposit instructions ↗
                        </a>
                      </p>
                      {form(
                        "Confirm external deposit",
                        "deposit",
                        <>
                          <Field
                            label="Bank"
                            name="bank"
                            value="Bank of America"
                            maxLength={100}
                          />
                          <Field
                            label="Deposit confirmation"
                            name="reference"
                            maxLength={100}
                          />
                          {when("Deposited on", c.received)}
                        </>,
                        { id: c.id },
                      )}
                    </>
                  ) : (
                    !c.cleared &&
                    form(
                      "Confirm cleared funds",
                      "clear",
                      when("Bank posting date", c.deposited),
                      { id: c.id },
                    )
                  )}
                  <details>
                    <summary>Return or void check</summary>
                    {form(
                      "Confirm return",
                      "return",
                      <>
                        {when(
                          "Returned on",
                          c.cleared || c.deposited || c.received,
                        )}
                        <Field label="Reason" name="notes" maxLength={240} />
                      </>,
                      { id: c.id },
                    )}
                  </details>
                </>
              )}
            </details>
          ))}
      {p.resident_due > 0 && p.payment_status === "PENDING" && (
        <p role="status">{({
          failed: "The bank payment failed. The balance is still due.",
          returned: "The bank returned this payment. The balance is due again.",
          expired: "Checkout expired. You can start a new payment.",
        })[p.ach_state]}</p>
      )}
      {p.resident_due > 0 &&
        (p.payment_status === "CHECKOUT" && p.ach_state === "processing" ? (
          <p role="status">ACH processing. Confirmation can take several business days. Do not pay again.</p>
        ) : !owner && config.ach && p.payment_type === "Rent" &&
          (p.payment_status === "PENDING" || p.ach_state === "open") ? (
          <>
            <p>One-time ACH debit · No tenant fee. Authorize with Stripe using test bank details only. No real money moves.</p>
            <button className="primary" disabled={busy}
              onClick={() => act("ach-checkout", { id, revision: p.revision })}>
              {p.ach_state === "open" ? "Resume checkout" : "Pay by bank"} · {money(p.resident_due)}
            </button>
          </>
        ) : p.payment_status === "CHECKOUT" ? (
          <p>Awaiting Stripe confirmation or session expiry.</p>
        ) : owner ? (
          form(
            "Record payment",
            "pay",
            <>
              <Amount
                name="amount"
                label="Resident funds received today"
                max={p.resident_due}
                value={p.resident_due}
              />
              <Field
                label="Payment received by"
                name="method"
                options={["Bank transfer", "Check", "Cash"]}
              />
              <p className="booksActionNote">
                Records funds already received outside Glen. Does not charge the
                resident or move money.
              </p>
            </>,
            { revision: p.revision },
          )
        ) : config.stripe ? (
          <button
            className="primary"
            disabled={busy}
            onClick={() => act("checkout", { id })}
          >
            Pay with Stripe
          </button>
        ) : config.demo ? (
          <>
            <p>Demo only. No money will move.</p>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act("pay", { id, method: "Simulation", revision: p.revision })
              }
            >
              Simulate payment
            </button>
          </>
        ) : (
          <p>Contact your host to arrange payment.</p>
        ))}
      {owner && p.payment_type === "Deposit" && held > 0 && (
        <details>
          <summary>Record deposit refund</summary>
          <p className="booksActionNote">
            Records funds already returned outside Glen without reopening the
            original charge.
          </p>
          {form(
            "Record refund",
            "refund-deposit",
            <>
              <Amount
                label="Returned amount"
                name="amount"
                max={held}
                value={held}
              />
              {when("Refund date")}
              <Field
                name="notes"
                label="Reference visible to resident"
                maxLength={240}
              />
            </>,
            { request },
          )}
        </details>
      )}
      {!!history.length && (
        <>
          <h3>Payment history</h3>
          {history.map((r) => (
            <div key={r.id}>
              <div className="payReceiptLine">
                <b>{money(r.amount)}</b>
                <span>{r.kind}</span>
                <span>{date(r.posted)}</span>
                <span>{r.method}</span>
              </div>
              {owner &&
                r.amount > 0 &&
                r.kind !== "Assistance" &&
                !refunded &&
                !r.reversed &&
                r.method !== "Stripe" &&
                r.method !== "Opening balance" && (
                  <details>
                    <summary>Reverse entry</summary>
                    {form(
                      "Confirm reversal",
                      "reverse-receipt",
                      <Field label="Reason" name="notes" maxLength={240} />,
                      { id: r.id },
                    )}
                  </details>
                )}
            </div>
          ))}
          <button className="secondary" onClick={() => window.print()}>
            Print receipt
          </button>
        </>
      )}
    </div>
  );
}
