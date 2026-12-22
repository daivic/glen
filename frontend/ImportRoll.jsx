import React, { useState } from "react";
import { api, readFile, Field, today, money, date, sum, Parts } from "./common";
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
export default function ImportRoll({
  data,
  run,
  busy,
  go,
  config,
  appfolio,
  draft = {},
}) {
  const [source, set] = useState(null),
    [balanceFile, selectBalances] = useState(null),
    [error, warn] = useState(""),
    [building, name] = useState(draft.title || draft.address || ""),
    [batch, batchSet] = useState(null),
    [group, chooseGroup] = useState(null),
    [loading, wait] = useState(false),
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
  const activeGroup = batch?.groups.indexOf(group) ?? 0;
  function editCell(i, k, v) {
    confirm(false);
    set((prev) => ({
      ...prev,
      edits: { ...prev.edits, [i]: { ...prev.edits?.[i], [k]: v } },
    }));
  }
  function selectGroup(g) {
    warn("");
    confirm(false);
    set(null);
    selectBalances(null);
    chooseGroup(g);
    name(g.Building || draft.title || draft.address || building);
    try {
      set(readRoll(g.CSV));
    } catch (e) {
      warn(e.message);
    }
  }
  const address = {
    ...(batch?.groups.length > 1 ? {} : draft),
    ...group?.Fields,
  };
  async function load(file) {
    batchSet(null);
    chooseGroup(null);
    warn("");
    set(null);
    selectBalances(null);
    confirm(false);
    if (!file) return;
    wait(true);
    try {
      if (file.size > 2000000) throw Error("Choose a CSV under 2 MB.");
      if (appfolio) {
        const parsed = await api("onboarding", {
          kind: "appfolio",
          document: await readFile(file),
        });
        batchSet(parsed);
        selectGroup(parsed.groups[0]);
      } else set(readRoll(await file.text()));
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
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
      {appfolio ? (
        <div className="migrationIntro">
          <b>1. Export your Rent Roll</b>
          <p>
            In AppFolio, open Reports → Rent Roll. Include unit, tenant, lease
            dates, rent and deposits held. Export as CSV. Glen separates
            properties and leaves totals out of the import.
          </p>
          <p>
            {config.demo && "Demo only. Use fictional records. "}Review one
            building at a time. Existing units stay unchanged. No invitations or
            payments are sent.
          </p>
          {draft.units && <p>Memorandum: {draft.units} units expected</p>}
        </div>
      ) : (
        <p>
          {config.demo && "Use fictional information only. "}Start with a flat
          CSV for one building. Existing units are compared by building and
          unit. New units stay off market. Nobody receives an invitation.
        </p>
      )}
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
        disabled={loading}
        accept=".csv,text/csv"
        onChange={(e) => load(e.target.files[0])}
      />
      {loading && <p role="status">Reading units and lease terms…</p>}
      {batch && (
        <>
          <b>2. Review a property</b>
          <label>
            Property in file
            <select
              value={batch.groups.indexOf(group)}
              onChange={(e) => selectGroup(batch.groups[+e.target.value])}
            >
              {batch.groups.map((g, i) => (
                <option key={i} value={i}>
                  {g.Building || "Rent roll"} ({g.Rows}{" "}
                  {g.Rows === 1 ? "row" : "rows"})
                </option>
              ))}
            </select>
          </label>
          <p>
            {batch.skipped} header, group or summary lines skipped.{" "}
            {draft.units &&
              +draft.units !== group.Rows &&
              "Unit count differs from the memorandum. "}
            Vacancies with no contract rent use the market rent column if
            present. Verify mapped columns, names and balances. Reopen this file
            for the next building.
          </p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {source && (
        <>
          {appfolio &&
            source.labels.some((h) =>
              /^(past due|balance|delinquent|amount due|unpaid rent)$/i.test(h),
            ) && (
              <p role="alert">
                This file includes balances. Enter any outstanding rent by
                original due month below. Summary balances may include fees or
                deposits and are never applied automatically.
              </p>
            )}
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
              key={activeGroup}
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
              <Parts
                items={[
                  money(sum(prior.map((b) => ({ amount: +b.residentDue })))) +
                    " resident due",
                  money(sum(prior.map((b) => ({ amount: +b.agencyDue })))) +
                    " agency due",
                ]}
              />
            </p>
          )}
          <h3>
            {fresh.length} new, {comparison.length} existing
          </h3>
          {missing.length > 0 && (
            <p>
              In Glen but absent from the file:{" "}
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
                    <Parts
                      items={[
                        r.unit || "Row " + index,
                        r.vacant ? "Vacant" : r.resident,
                        Number.isFinite(+r.rent) ? money(+r.rent) : "Check rent",
                      ]}
                    />
                  </b>
                  {g ? (
                    <small>
                      <Parts
                        items={[
                          "Existing (skipped)",
                          Number.isFinite(delta)
                            ? money(Math.round(delta * 100) / 100) +
                              " rent difference"
                            : "Check rent",
                          r.vacant === !!lease && "occupancy differs",
                          lease &&
                            r.end &&
                            (r.monthly ? "9999-12-31" : r.end) !==
                              lease.end_date &&
                            "Glen lease ends " + date(lease.end_date),
                          due &&
                            +r.assistance !== due.assistance &&
                            "Glen assistance " + money(due.assistance),
                        ]}
                      />
                    </small>
                  ) : (
                    !r.vacant && (
                      <small>
                        {date(r.start)} –{" "}
                        {r.monthly ? "Month-to-month" : date(r.end)}, first
                        full rent due {date(r.firstDue)}
                        <br />
                        Held {money(+r.held)}, Assistance{" "}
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
                            {date(b.due)}: Resident owes{" "}
                            {money(+b.residentDue)}
                            {+b.agencyDue > 0
                              ? ", " +
                                b.authority +
                                " owes " +
                                money(+b.agencyDue)
                              : ""}
                          </span>
                        ))}
                      </small>
                    )
                  )}
                  {appfolio && !g && (
                    <details key={activeGroup + "-" + index}>
                      <summary>Edit row {index}</summary>
                      <div className="corrections">
                        {Object.entries(rollFields).map(([k, aliases]) => (
                          <label key={k}>
                            {aliases[0]}
                            <input
                              aria-label={aliases[0] + " for row " + index}
                              value={
                                source.edits?.[index - 1]?.[k] ??
                                source.rows[index - 1][source.map[k]] ??
                                ""
                              }
                              placeholder={
                                k === "end"
                                  ? "Date or MTM"
                                  : k === "status"
                                    ? "Occupied or Vacant"
                                    : undefined
                              }
                              onChange={(e) =>
                                editCell(index - 1, k, e.target.value)
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <p>
                        Corrections apply to this preview only. Switching
                        properties discards them.
                      </p>
                    </details>
                  )}
                  {problems.length > 0 && (
                    <small role="alert">{problems.join("; ")}</small>
                  )}
                </div>
              ),
            )}
          </div>
          {!!fresh.length && (
            <>
              {appfolio && <b>3. Confirm the address and opening amounts</b>}
              <Field
                key={"a" + activeGroup}
                value={address.address}
                label="Street address without unit"
                name="address"
                maxLength={205}
              />
              <Field
                key={"c" + activeGroup}
                value={address.city}
                label="City"
                name="city"
                maxLength={100}
              />
              <div className="pair">
                <Field
                  key={"s" + activeGroup}
                  value={address.state}
                  label="State"
                  name="state"
                  maxLength={50}
                />
                <Field
                  key={"z" + activeGroup}
                  value={address.zip}
                  label="ZIP code"
                  name="zip"
                  maxLength={20}
                />
              </div>
              {blocked ? (
                <p role="alert">
                  Enter a building and resolve all new row errors to continue.
                </p>
              ) : (
                <>
                  <p>
                    {money(total("rent"))} monthly leased rent,{" "}
                    {money(total("assistance"))} housing assistance,{" "}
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
                    Import {fresh.length}{" "}
                    {fresh.length === 1 ? "unit" : "units"}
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
