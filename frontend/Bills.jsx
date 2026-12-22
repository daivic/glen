import React, { useState } from "react";
import { Plus, Download } from "lucide-react";
import {
  money,
  date,
  today,
  Field,
  Amount,
  Empty,
  Row,
  Tag,
  sum,
} from "./common";
import { csv } from "./Payments";
import { ExpenseAccount } from "./Reports";
import "./booksWalk.css";

const days = (b) =>
  Math.round((Date.parse(today) - Date.parse(b.due)) / 86400000);
const aging = (b) =>
  !b.balance
    ? b.status
    : days(b) > 90
      ? "91+ days"
      : days(b) > 60
        ? "61–90 days"
        : days(b) > 30
          ? "31–60 days"
          : days(b) > 0
            ? "1–30 days"
            : "Current";
const outstanding = (rows) => sum(rows.map((b) => ({ amount: b.balance })));
const payable = (b) => b.approved && b.balance > 0;

export function Bills({ data, props, prop, open }) {
  const [status, choose] = useState("Open"),
    [q, search] = useState(""),
    [vendor, filter] = useState("");
  const selected = data.bills.filter(
    (b) =>
      (!vendor || b.vendor_id === vendor) &&
      [b.vendor, b.invoice, b.title, prop(b).name]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const rows = selected.filter(
    (b) =>
      status === "All" ||
      status === b.status ||
      (status === "Open" && b.balance) ||
      (status === "Overdue" && b.balance && days(b) > 0) ||
      (status === "Ready to pay" && payable(b)),
  );
  const late = selected.filter((b) => days(b) > 0 && b.balance);
  return (
    <>
      <div className="tools">
        <button
          className="primary"
          disabled={!props.length}
          onClick={() => open("New bill", { vendor })}
        >
          <Plus />
          New bill
        </button>
        <button
          className="secondary"
          disabled={!props.length}
          onClick={() => open("New vendor")}
        >
          New vendor
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() =>
            csv("payables-" + today, [
              [
                "Vendor",
                "Invoice",
                "Unit",
                "Description",
                "Issued",
                "Due",
                "Account",
                "Amount",
                "Paid",
                "Open",
                "Status",
                "Aging",
              ],
              ...rows.map((b) => [
                b.vendor,
                b.invoice,
                prop(b).name,
                b.title,
                b.issued,
                b.due,
                b.account,
                b.amount,
                b.paid,
                b.balance,
                b.status,
                aging(b),
              ]),
            ])
          }
        >
          <Download size={15} />
          Export
        </button>
      </div>
      {!props.length && <p>Add a property to start tracking vendor bills.</p>}
      {data.bills.length > 0 && (
        <div className="panel balances billsBalances">
          {[
            ["Open", selected],
            ["Overdue", late],
            ["Ready to pay", selected.filter(payable)],
          ].map(([k, list]) => (
            <button
              key={k}
              type="button"
              aria-pressed={status === k}
              onClick={() => choose(k)}
            >
              <small>{k}</small>
              <b>{money(outstanding(list))}</b>
            </button>
          ))}
        </div>
      )}
      <section className="panel flush">
        {data.bills.length > 0 && (
          <div className="billsFilterBar">
            <input
              aria-label="Find bills"
              placeholder="Invoice, unit or vendor"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Bill status"
              value={status}
              onChange={(e) => choose(e.target.value)}
            >
              {[
                "Open",
                "Pending",
                "Ready to pay",
                "Overdue",
                "Partial",
                "Paid",
                "Void",
                "All",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
              aria-label="Filter vendor"
              value={vendor}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All vendors</option>
              {data.vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {rows.length ? (
          rows.map((b) => (
            <Row
              key={b.id}
              title={b.vendor + " · " + b.invoice}
              sub={
                <>
                  {b.title} · {prop(b).name}
                  <br />
                  {b.balance && days(b) > 0
                    ? days(b) + "d overdue"
                    : "Due " + date(b.due)}
                  {b.paid > 0 && b.balance > 0 && (
                    <> · {money(b.amount)} billed</>
                  )}
                </>
              }
              right={
                <>
                  <b>{money(b.balance > 0 ? b.balance : b.amount)}</b>
                  <Tag>{b.status}</Tag>
                </>
              }
              onClick={() => open("Bill details", b)}
            />
          ))
        ) : (
          <Empty>
            {data.bills.length ? "No matching bills" : "No bills yet"}
          </Empty>
        )}
      </section>
      <div className="panel flush booksAccordionGroup">
        <details>
          <summary>Payables aging · {date(today)}</summary>
          {["Current", "1–30 days", "31–60 days", "61–90 days", "91+ days"].map(
            (label) => (
              <div className="bookItem" key={label}>
                {label}
                <b>
                  {money(
                    outstanding(selected.filter((b) => aging(b) === label)),
                  )}
                </b>
              </div>
            ),
          )}
        </details>
        <details>
          <summary>Vendor directory · {data.vendors.length}</summary>
          {data.vendors.length ? (
            data.vendors.map((v) => (
              <Row
                key={v.id}
                title={v.name}
                sub={[v.trade, v.email, v.phone].filter(Boolean).join(" · ")}
                right={
                  <b>
                    {money(
                      outstanding(
                        data.bills.filter((b) => b.vendor_id === v.id),
                      ),
                    )}
                  </b>
                }
                onClick={() => open("Edit vendor", v)}
              />
            ))
          ) : (
            <Empty>No vendors yet</Empty>
          )}
        </details>
      </div>
    </>
  );
}

export function BillForm({
  title,
  x,
  data,
  props,
  open,
  run,
  submit,
  prop,
  busy,
}) {
  const [unit, set] = useState(x.property_id || "");
  const [vendor, pick] = useState(x.vendor || "");
  if (title === "New vendor" || title === "Edit vendor")
    return submit("Save vendor", (v) =>
      run("vendor", { ...v, id: x.id }, "Vendor saved"),
    )(
      <>
        <Field
          label="Vendor name"
          name="title"
          value={x.name}
          maxLength={100}
        />
        <Field
          label="Service"
          name="kind"
          value={x.trade}
          optional
          maxLength={80}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          value={x.email}
          optional
          maxLength={180}
        />
        <Field
          label="Phone"
          name="phone"
          type="tel"
          value={x.phone}
          optional
          maxLength={40}
        />
      </>,
    );
  if (title === "New bill")
    return submit("Save bill", (v) =>
      run("bill", v, "Bill submitted for review"),
    )(
      <>
        <Field
          label="Vendor"
          name="vendor"
          optional
          value={vendor}
          onChange={(e) => pick(e.target.value)}
          options={[
            ["", "New vendor…"],
            ...data.vendors.map((v) => [v.id, v.name]),
          ]}
        />
        {!vendor && (
          <Field name="vendorName" label="Vendor name" maxLength={100} />
        )}
        <Field
          name="property"
          label="Unit"
          value={unit}
          options={[
            ["", "Select unit"],
            ...props.map((p) => [p.property_id, p.name]),
          ]}
          onChange={(e) => set(e.target.value)}
        />
        <Field
          name="reference"
          label="Invoice number"
          value={x.parsed?.invoice}
          maxLength={64}
        />
        <Field
          name="title"
          label="Description"
          value={x.title || x.name}
          maxLength={150}
        />
        <Amount label="Invoice total" name="amount" value={x.parsed?.amount} />
        <ExpenseAccount data={data} />
        <div className="pair">
          <Field
            name="date"
            label="Invoice date"
            type="date"
            max={today}
            value={x.parsed?.date || today}
          />
          <Field
            name="end"
            label="Due date"
            type="date"
            value={x.parsed?.due}
          />
        </div>
        <Field
          key={"doc" + unit}
          label="Invoice in Documents"
          name="document"
          optional
          value={x.document}
          options={[
            ["", "No attachment"],
            ...data.files
              .filter((f) => !f.property_id || f.property_id === unit)
              .map((f) => [f.id, f.name]),
          ]}
        />
        <Field
          key={"job" + unit}
          label="Maintenance request"
          name="repair"
          optional
          value={x.repair}
          options={[
            ["", "None"],
            ...data.repairs
              .filter((r) => r.property_id === unit)
              .map((r) => [r.id, r.title]),
          ]}
        />
      </>,
    );
  const b = data.bills.find((i) => i.id === x.id);
  if (!b) return <Empty>Bill unavailable.</Empty>;
  const file = data.files.find((f) => f.id === b.file_id),
    job = data.repairs.find((r) => r.id === b.repair_id);
  return (
    <>
      <h3>
        {b.vendor} · {b.invoice}
      </h3>
      <p>
        {prop(b).name} · {b.title}
      </p>
      <dl>
        {[
          ["Status", b.status],
          ["Issued", date(b.issued)],
          ["Due", date(b.due)],
          ["Category", data.chart.find((a) => a.code === b.account)?.name],
          ["Invoice total", money(b.amount)],
          ...(b.paid > 0 ? [["Paid", money(b.paid)]] : []),
          ...(b.balance > 0 ? [["Outstanding", money(b.balance)]] : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {file && (
        <a href={"/api/files?id=" + file.id} download={file.name}>
          Download {file.name}
        </a>
      )}
      {job && (
        <button className="link" onClick={() => open("Request details", job)}>
          {job.title} · {job.status}
        </button>
      )}
      {data.expenses
        .filter((e) => e.bill_id === b.id)
        .map((e) => (
          <Row
            key={e.id}
            title={money(e.amount) + " · " + date(e.incurred)}
            sub={e.receipt}
            onClick={() => open("Expense", e)}
          />
        ))}
      {b.voided ? (
        <p>Void · {b.reason}</p>
      ) : !b.approved ? (
        <button
          className="primary"
          disabled={busy}
          onClick={() => run("approve-bill", { id: b.id }, "Bill approved")}
        >
          Approve bill
        </button>
      ) : (
        b.balance > 0 && (
          <>
            <p className="booksActionNote">
              Records funds already sent outside Glen — Glen does not send
              money. Match this expense when the withdrawal appears on your bank
              statement.
            </p>
            {submit("Record bill payment", (v) =>
              run(
                "pay-bill",
                { ...v, id: b.id, revision: b.revision },
                "Payment recorded",
              ),
            )(
              <>
                <Amount
                  label="Amount paid"
                  name="amount"
                  max={b.balance}
                  value={b.balance}
                />
                <Field
                  label="Paid on"
                  name="date"
                  type="date"
                  min={b.issued}
                  max={today}
                  value={today}
                />
                <Field
                  name="reference"
                  label="Check number or payment reference"
                  maxLength={120}
                />
              </>,
            )}
          </>
        )
      )}
      {!b.paid && !b.voided && (
        <details>
          <summary>Void unpaid bill</summary>
          {submit("Confirm void", (v) =>
            run(
              "void-bill",
              { ...v, id: b.id, revision: b.revision },
              "Bill voided",
            ),
          )(<Field label="Reason" name="notes" maxLength={240} />)}
        </details>
      )}
    </>
  );
}
