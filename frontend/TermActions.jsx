import React, { useState } from "react";
import { Field, date, money, today, sum } from "./common";

export default function TermActions({ lease, charges, submit, act }) {
  const [final, set] = useState("");
  if (lease.final_day || lease.end_date < today) return null;
  const continuing = lease.end_date === "9999-12-31";
  const rent = charges.filter(
    (c) => c.lease_id === lease.lease_id && c.payment_type === "Rent",
  );
  const removed = final ? rent.filter((p) => p.payment_date > final) : [];
  const conflict = removed.some(
    (p) =>
      p.prepaid ||
      p.resident_paid ||
      p.receipts.length ||
      p.pending_check ||
      p.payment_status !== "PENDING" ||
      p.transaction_id,
  );
  const last = rent[0];
  const action = (path, v) =>
    act(
      path,
      { id: lease.lease_id, current: lease.end_date, ...v },
      "Lease schedule updated",
    );
  return (
    <div className="termActions">
      {!continuing && (
        <details>
          <summary>Continue month-to-month</summary>
          <p>
            Record an agreed continuation from the day after{" "}
            {date(lease.end_date)}. Rent stays at {money(lease.rent_amount)} per
            month.{" "}
            {last?.assistance
              ? "The last scheduled housing share of " +
                money(last.assistance) +
                " will carry forward."
              : ""}{" "}
            No new deposit is charged.
          </p>
          {submit("Confirm continuation", (v) => action("continue-monthly", v))(
            <Field
              name="notes"
              label="Agreement reference or note"
              maxLength={240}
            />,
          )}
        </details>
      )}
      {lease.end_date > today && (
        <details>
          <summary>Record move-out</summary>
          <p>
            Use the agreed final day, within the next year. Keep full charges
            through that date. Handle any proration separately before recording
            a move-out. This cannot be undone here.
          </p>
          {submit("Confirm move-out", (v) => action("end-lease", v))(
            <>
              <Field
                label="Last day of tenancy"
                type="date"
                name="end"
                min={today}
                onChange={(e) => set(e.target.value)}
              />
              {!!final && (
                <p>
                  {removed.length} later installments totaling{" "}
                  {money(sum(removed))} will leave the payment schedule. The
                  deposit remains on the ledger.
                </p>
              )}
              {conflict && (
                <p role="alert">
                  A later payment has activity. Review the ledger before
                  proceeding.
                </p>
              )}
              <Field
                name="notes"
                label="Agreement reference or note"
                maxLength={240}
              />
            </>,
          )}
        </details>
      )}
      <small>
        These actions update records only. They do not issue legal notices or
        obtain consent.
      </small>
    </div>
  );
}
