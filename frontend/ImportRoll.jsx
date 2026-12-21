import React, { useState } from "react";
import { Field, today, money, date, sum } from "./common";
import { csv } from "./Payments";
import {
  attachBalances,
  balanceHeaders,
  rollFields,
  readRoll,
  reviewRoll,
} from "./importRoll";
import { monthAt } from "./finance";

const normalize = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
export default function ImportRoll({ data, run, busy, go, config }) {
  const [source, set] = useState(null),
    [balanceFile, selectBalances] = useState(null),
    [error, warn] = useState(""),
    [building, name] = useState(""),
    [first, start] = useState(""),
    [request] = useState(() => crypto.randomUUID()),
    [confirmation, confirm] = useState(false);
  const next = monthAt(today.slice(0, 7), 1) + "-01";
  const existing = data.groups.filter(
    (g) => normalize(g.building) === normalize(building),
  );
  const result = source
    ? reviewRoll(source, first, today).map((r) => {
        const g = existing.find(
          (g) => normalize(g.unit) === normalize(r.row.unit),
        );
        const lease =
          g &&
          data.leases.find(
            (l) =>
              l.property_id === g.property_id &&
              l.start_date <= today &&
              l.end_date >= today,
          );
        const due =
          lease &&
          data.payments.find(
            (p) =>
              p.lease_id === lease.lease_id &&
              p.payment_type === "Rent" &&
              p.payment_date.slice(0, 7) ===
                (r.row.firstDue || today).slice(0, 7),
          );
        const current =
          lease?.rent_amount ??
          data.properties.find((p) => p.property_id === g?.property_id)
            ?.rent_amount;
        const delta = g && +r.row.rent - current;
        return { ...r, g, lease, due, delta };
      })
    : [];
  const missing = existing.filter(
    (g) => !result.some((r) => r.g?.property_id === g.property_id),
  );
  const fresh = result.filter((r) => !r.g);
  let prior = [],
    problem = "";
  if (balanceFile) {
    try {
      if (balanceFile.error) throw Error(balanceFile.error);
      prior = attachBalances(fresh, balanceFile.text, today);
    } catch (e) {
      problem = e.message;
    }
  }
  const blocked =
    !!problem ||
    fresh.some((r) => r.problems.length) ||
    !fresh.length ||
    !building.trim();
  const total = (key) =>
    sum(
      fresh.filter((r) => !r.row.vacant).map((r) => ({ amount: +r.row[key] })),
    );
  const comparison = result.filter((r) => r.g);
  async function load(file) {
    warn("");
    set(null);
    selectBalances(null);
    confirm(false);
    if (!file) return;
    try {
      if (file.size > 2000000) throw Error("Choose a CSV under 2 MB.");
      set(readRoll(await file.text()));
    } catch (e) {
      warn(e.message);
    }
  }
  return (
    <form
      className="rentImport"
      onChange={() => confirm(false)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (blocked || !confirmation) return;
        if (
          await run(
            "import-roll",
            {
              ...Object.fromEntries(new FormData(e.currentTarget)),
              building,
              request,
              roll: fresh.map((r) => r.row),
            },
            "Rent roll imported",
          )
        )
          go("Properties");
      }}
    >
      <p>
        {config.demo && "Use fictional information only. "}Start with a flat CSV
        for one building. Existing units are compared by building and unit. New
        units stay off market. Nobody receives an invitation.
      </p>
      <button
        type="button"
        className="link"
        onClick={() =>
          csv("rent-roll-template", [
            Object.values(rollFields).map((x) => x[0]),
            [
              "101",
              "Sample Resident",
              "sample@example.invalid",
              "Occupied",
              2400,
              monthAt(today.slice(0, 7), -2) + "-01",
              monthAt(today.slice(0, 7), 12) + "-28",
              next,
              1200,
              1400,
              "Demo Authority",
              2,
              1,
              125,
            ],
            [
              "102",
              "",
              "",
              "Vacant",
              2100,
              "",
              "",
              "",
              "",
              "",
              "",
              "1",
              "1",
              "",
            ],
          ])
        }
      >
        Download sample CSV
      </button>
      <label>
        Building
        <input
          required
          maxLength={90}
          list="buildings"
          value={building}
          onChange={(e) => name(e.target.value)}
        />
      </label>
      <datalist id="buildings">
        {[...new Set(data.groups.map((g) => g.building))].map((b) => (
          <option key={b}>{b}</option>
        ))}
      </datalist>
      <Field
        label="Rent roll CSV"
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => load(e.target.files[0])}
      />
      {error && <p role="alert">{error}</p>}
      {source && (
        <>
          <details>
            <summary>Review column mapping</summary>
            {Object.keys(rollFields).map((key) => (
              <label key={key}>
                {rollFields[key][0]}
                <select
                  value={source.map[key]}
                  onChange={(e) =>
                    set({
                      ...source,
                      map: { ...source.map, [key]: +e.target.value },
                    })
                  }
                >
                  <option value={-1}>Unused</option>
                  {source.labels.map((h, i) => (
                    <option key={i} value={i}>
                      {h || "Column " + (i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </details>
          <label>
            First full rent date for blank rows
            <input
              type="date"
              value={first}
              onChange={(e) => start(e.target.value)}
            />
          </label>
          <p>
            Enter MTM in Lease End for a month-to-month tenancy. Use the first
            full installment Glen should collect. Enter earlier unpaid rent
            separately below. Confirm that the deposit column contains funds
            actually held.
          </p>
          <details>
            <summary>Bring forward unpaid rent (optional)</summary>
            <p>
              One row per new unit and month. Enter only the remaining rent owed
              through today, before the first full month. Use 0 for a paid
              share. Exclude fees, credits and payments in transit. No income is
              recorded until payment.
            </p>
            <button
              type="button"
              className="link"
              onClick={() =>
                csv("prior-rent", [
                  balanceHeaders,
                  [
                    "101",
                    "Sample Resident",
                    today.slice(0, 7) + "-01",
                    150,
                    700,
                    "Demo Authority",
                  ],
                ])
              }
            >
              Download balances template
            </button>
            <Field
              label="Unpaid rent CSV"
              type="file"
              accept=".csv,text/csv"
              optional
              onChange={async (e) => {
                const input = e.target,
                  file = input.files[0];
                confirm(false);
                if (!file) {
                  selectBalances(null);
                  return;
                }
                selectBalances({ error: "Reading balances…" });
                try {
                  if (file.size > 1000000)
                    throw Error("Use a balances CSV under 1 MB.");
                  const text = await file.text();
                  if (input.files[0] === file) selectBalances({ text });
                } catch (e) {
                  if (input.files[0] === file)
                    selectBalances({ error: e.message });
                }
              }}
            />
          </details>
          {problem && <p role="alert">{problem}</p>}
          {!!prior.length && (
            <p>
              <strong>{prior.length} prior rent balances</strong>
              <br />
              {money(sum(prior.map((b) => ({ amount: +b.residentDue }))))}{" "}
              resident due ·{" "}
              {money(sum(prior.map((b) => ({ amount: +b.agencyDue }))))} agency
              due
            </p>
          )}
          <h3>
            {fresh.length} new · {comparison.length} existing
          </h3>
          {missing.length > 0 && (
            <p>
              In Glen but absent from the file ·{" "}
              {missing.map((g) => g.unit).join(", ")}. These units stay
              unchanged.
            </p>
          )}
          {existing.length > 0 && (
            <button
              type="button"
              className="link"
              onClick={() =>
                csv("rent-comparison", [
                  [
                    "Unit",
                    "CSV rent",
                    "Glen rent",
                    "Rent difference",
                    "CSV assistance",
                    "Glen assistance",
                    "CSV occupied",
                    "Glen occupied",
                    "CSV lease end",
                    "Glen lease end",
                    "Review",
                  ],
                  ...comparison.map((r) => [
                    r.row.unit,
                    r.row.rent,
                    r.lease?.rent_amount ??
                      data.properties.find(
                        (p) => p.property_id === r.g.property_id,
                      )?.rent_amount,
                    Number.isFinite(r.delta)
                      ? Math.round(r.delta * 100) / 100
                      : "",
                    r.row.assistance,
                    r.due?.assistance ?? "",
                    !r.row.vacant,
                    !!r.lease,
                    r.row.end,
                    r.lease?.end_date === "9999-12-31"
                      ? "MTM"
                      : r.lease?.end_date,
                    r.problems.join(" · "),
                  ]),
                  ...missing.map((g) => [
                    g.unit,
                    "",
                    data.properties.find((p) => p.property_id === g.property_id)
                      ?.rent_amount,
                    "",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "",
                    "Missing from CSV",
                  ]),
                ])
              }
            >
              Export comparison
            </button>
          )}
          <div className="reviewRows">
            {result.map(
              ({
                row: r,
                allocation,
                problems,
                index,
                g,
                lease,
                due,
                delta,
              }) => (
                <div key={index}>
                  <b>
                    {r.unit || "Row " + index} ·{" "}
                    {r.vacant ? "Vacant" : r.resident} ·{" "}
                    {Number.isFinite(+r.rent) ? money(+r.rent) : "Check rent"}
                  </b>
                  {g ? (
                    <small>
                      Existing · skipped ·{" "}
                      {Number.isFinite(delta)
                        ? money(Math.round(delta * 100) / 100) +
                          " rent difference"
                        : "Check rent"}
                      {r.vacant === !!lease ? " · occupancy differs" : ""}
                      {lease &&
                      r.end &&
                      (r.monthly ? "9999-12-31" : r.end) !== lease.end_date
                        ? " · Glen lease ends " + date(lease.end_date)
                        : ""}
                      {due && +r.assistance !== due.assistance
                        ? " · Glen assistance " + money(due.assistance)
                        : ""}
                    </small>
                  ) : (
                    !r.vacant && (
                      <small>
                        {date(r.start)} –{" "}
                        {r.monthly ? "Month-to-month" : date(r.end)} · first
                        full rent due {date(r.firstDue)}
                        <br />
                        Held {money(+r.held)} · Assistance{" "}
                        {money(+r.assistance)} {r.authority}
                        {allocation && (
                          <span>
                            <br />
                            {money(+r.prepaid)} prepaid across{" "}
                            {allocation.count} installment
                            {allocation.count === 1 ? "" : "s"}. Resident owes{" "}
                            {money(allocation.due)} on {date(allocation.last)}{" "}
                            after credit.
                          </span>
                        )}
                        {r.arrears?.map((b) => (
                          <span key={b.due}>
                            <br />
                            {date(b.due)} · Resident owes{" "}
                            {money(+b.residentDue)}
                            {+b.agencyDue > 0
                              ? " · " +
                                b.authority +
                                " owes " +
                                money(+b.agencyDue)
                              : ""}
                          </span>
                        ))}
                      </small>
                    )
                  )}
                  {problems.length > 0 && (
                    <small role="alert">{problems.join(" · ")}</small>
                  )}
                </div>
              ),
            )}
          </div>
          {!!fresh.length && (
            <>
              <Field
                label="Street address without unit"
                name="address"
                maxLength={205}
              />
              <Field label="City" name="city" maxLength={100} />
              <div className="pair">
                <Field label="State" name="state" maxLength={50} />
                <Field label="ZIP code" name="zip" maxLength={20} />
              </div>
              {blocked ? (
                <p role="alert">
                  Enter a building and resolve all new row errors to continue.
                </p>
              ) : (
                <>
                  <p>
                    {money(total("rent"))} monthly leased rent ·{" "}
                    {money(total("assistance"))} housing assistance ·{" "}
                    {money(total("held"))} deposits already held. Exclude these
                    deposits from any additional opening cash entry.
                  </p>
                  {total("prepaid") > 0 && (
                    <p>
                      <strong>{money(total("prepaid"))} prepaid rent</strong>{" "}
                      applies to resident shares from the first full rent date,
                      oldest first. Earlier balances and agency amounts stay
                      due. Use only funds already recorded in your prior books.
                      Glen creates no cash receipt.
                    </p>
                  )}
                  <label className="importConfirm">
                    <input
                      type="checkbox"
                      checked={confirmation}
                      onChange={(e) => {
                        e.stopPropagation();
                        confirm(e.target.checked);
                      }}
                    />
                    I verified the new units, dates and balances. This creates
                    records immediately.
                  </label>
                  <button className="primary" disabled={busy || !confirmation}>
                    Import {fresh.length} {fresh.length === 1 ? "unit" : "units"}
                  </button>
                </>
              )}
            </>
          )}
        </>
      )}
    </form>
  );
}
