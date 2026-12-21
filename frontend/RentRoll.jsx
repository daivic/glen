import React from "react";
import { money, sum } from "./common";
import { label } from "./finance";
import { csv } from "./Payments";
import { Download } from "lucide-react";

export default function RentRoll({
  charges,
  selected,
  byLease,
  prop,
  open,
  data,
}) {
  const units = new Map(data.groups.map((g) => [g.property_id, g]));
  const lines = charges
    .filter(
      (c) => c.payment_type === "Rent" && c.payment_date.startsWith(selected),
    )
    .map((c) => {
      const unit = units.get(c.property_id);
      return {
        charge: c,
        building: unit?.building || prop(c).name,
        name: unit?.unit || prop(c).name,
        tenant: byLease(c)?.tenant || "—",
        amount: c.amount,
        prepaid: c.prepaid || 0,
        paid: c.resident_paid + c.agency_paid,
        resident: c.resident_due,
        agency: c.assistance - c.agency_paid,
        pending: c.pending_check,
      };
    })
    .sort(
      (a, b) =>
        a.building.localeCompare(b.building) ||
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
  if (!lines.length) return null;
  const multiple = new Set(lines.map((l) => l.building)).size > 1;
  const columns = [
    ["Rent", "amount"],
    ["Received", "paid"],
    ...(lines.some((l) => l.prepaid) ? [["Prepaid", "prepaid"]] : []),
    ["Resident due", "resident"],
    ["Agency due", "agency"],
  ];
  const total = (key) => sum(lines.map((l) => ({ amount: l[key] })));
  return (
    <section className="rentroll">
      <div className="between">
        <h2>Rent roll · {label(selected, true)}</h2>
        <button
          className="link"
          onClick={() =>
            csv("rent-roll-" + selected, [
              [
                "Building",
                "Unit",
                "Resident",
                "Due date",
                ...columns.map(([n]) => n),
                "Checks pending",
              ],
              ...lines.map((l) => [
                l.building,
                l.name,
                l.tenant,
                l.charge.payment_date,
                ...columns.map(([, k]) => Math.round(l[k] * 100) / 100),
                l.pending,
              ]),
            ])
          }
        >
          <Download size={16} /> Export
        </button>
      </div>
      <p>
        Current balances for rent due in this month. Pending checks are included
        in agency balances.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Unit</th>
              <th>Resident</th>
              {columns.map(([n]) => (
                <th key={n}>{n}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr
                key={l.charge.payment_id}
                onClick={() => open("Payment details", l.charge)}
              >
                <td>
                  <button className="link">
                    {multiple ? l.building + " · " : ""}
                    {l.name}
                  </button>
                </td>
                <td>{l.tenant}</td>
                {columns.map(([, k]) => (
                  <td key={k}>
                    {l[k] ? money(Math.round(l[k] * 100) / 100) : "—"}
                    {k === "agency" && l.pending > 0 && (
                      <small>{money(l.pending)} pending</small>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>Total</td>
              {columns.map(([, k]) => (
                <td key={k}>{money(total(k))}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
