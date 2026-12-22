import { validatedSales, parseSales, template } from "./comparable";
import React, { useState } from "react";
import { Plus, ArrowRight, Trash2 } from "lucide-react";
import { date, money, today, download, Field, Amount, Empty } from "./common";
import { rentRoll, appraise } from "./appraisal";
import { monthAt } from "./finance";
import "./multifamily.css";
const usd = (n) => money(Math.round(n));
export function Appraisal(ctx) {
  const names = [...new Set(ctx.data.groups.map((g) => g.building))];
  const [selected, set] = useState(ctx.filter);
  const building = names.includes(selected) ? selected : names[0];
  if (!building)
    return (
      <section className="panel">
        <Empty>
          Assign a complex name and unit number when adding or editing an
          apartment. Glen will use its rent roll here.
        </Empty>
        <button className="primary" onClick={() => ctx.go("Properties")}>
          Manage properties <ArrowRight />
        </button>
      </section>
    );
  return (
    <>
      <div className="between model-select">
        <select
          aria-label="Complex"
          value={building}
          onChange={(e) => set(e.target.value)}
        >
          {names.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <small>Income approach · {date(today)}</small>
      </div>
      <Analysis key={building} {...ctx} building={building} />
    </>
  );
}
function Analysis(ctx) {
  const { building, data, busy, run, open } = ctx;
  const roll = rentRoll(ctx, building, today);
  const saved = data.models.find((m) => m.building === building);
  const leased = roll.filter((r) => r.lease);
  const period = monthAt(today, -12);
  const recorded = ctx.expenses
    .filter(
      (e) =>
        roll.some((r) => r.p.property_id === e.property_id) &&
        e.incurred >= period + "-01" &&
        e.incurred < today.slice(0, 7) + "-01",
    )
    .reduce((s, e) => s + e.amount, 0);
  const [model, set] = useState(
    saved?.model || {
      loss: Math.round(1000 * (1 - leased.length / roll.length)) / 10,
      other: 0,
      cost: 0,
      fallback: 0,
      sales: [],
    },
  );
  const [recordedKey, bump] = useState(0);
  const [adding, toggle] = useState(false),
    [error, warn] = useState("");
  const missing = roll.filter((r) => !r.rent);
  if (missing.length)
    return (
      <section>
        <h2>Complete the rent roll</h2>
        <p>
          Set asking rent for these units before estimating the complex value.
        </p>
        {missing.map((r) => (
          <button
            key={r.p.property_id}
            className="link"
            onClick={() => open("Edit property", r.p)}
          >
            Unit {r.unit} · Set rent
          </button>
        ))}
      </section>
    );
  const a = appraise(roll, model, today);
  const signature = (m) =>
    JSON.stringify(m, [
      "cost",
      "loss",
      "other",
      "fallback",
      "sales",
      "label",
      "sold",
      "units",
      "price",
      "miles",
      "noi",
      "cap",
    ]);
  const dirty = !saved || signature(model) !== signature(saved.model);
  function add(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const [sale] = validatedSales([f], model.sales, today);
      set({ ...model, sales: [...model.sales, sale] });
      toggle(false);
      warn("");
    } catch (err) {
      warn(err.message);
    }
  }
  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 500000) return warn("Choose a CSV under 500 KB.");
    try {
      const rows = parseSales(await file.text(), model.sales, today);
      set({ ...model, sales: [...model.sales, ...rows] });
      warn("");
    } catch (err) {
      warn(err.message);
    }
  }
  return (
    <div className="analysis">
      <section className="estimate">
        <div>
          <span>Estimated complex value</span>
          <strong>{a.value ? usd(a.value) : "—"}</strong>
          <p>
            {a.value
              ? usd(a.low) + " – " + usd(a.high) + " sensitivity range"
              : !model.cost
                ? "Enter annual operating costs."
                : a.noi <= 0
                  ? "A positive NOI is needed."
                  : "Add comparable sales or a market cap rate."}
          </p>
        </div>
        {[
          ["Annual NOI", usd(a.noi)],
          ["Cap rate", a.cap ? a.cap.toFixed(2) + "%" : "—"],
          ["Per unit", a.value ? usd(a.value / roll.length) : "—"],
        ].map(([name, val]) => (
          <div key={name}>
            <span>{name}</span>
            <b>{val}</b>
          </div>
        ))}
      </section>
      <div className="building-grid">
        <div>
          <div className="between">
            <h2>Rent roll</h2>
            <small>
              {leased.length} of {roll.length} leased
            </small>
          </div>
          {roll.map((r) => (
            <button
              className="rent-line"
              key={r.unit}
              onClick={() => open("Property details", r.p)}
            >
              <b>Unit {r.unit}</b>
              <span>{r.lease ? "In place" : "Vacant · asking"}</span>
              <b>{money(r.rent)}</b>
            </button>
          ))}
          <button
            className="link"
            onClick={() => {
              const { city, state, zip_code, address_line1 } = roll[0].p;
              open("Add property", {
                building,
                city,
                state,
                zip_code,
                address_line1: address_line1.replace(
                  /,?\s+(?:apt|unit|#)\s*[^,]+$/i,
                  "",
                ),
              });
            }}
          >
            <Plus />
            Add unit to {building}
          </button>
          <div className="between">
            <b>Potential monthly rent</b>
            <b>{money(a.gross / 12)}</b>
          </div>
          <h2>Annual income</h2>
          {[
            ["Potential rent", a.gross],
            ["Vacancy and credit loss", -a.loss],
            ["Other income", model.other],
            ["Operating costs", -model.cost],
            ["Net operating income", a.noi],
          ].map(([label, val]) => (
            <div className="between" key={label}>
              <span>{label}</span>
              <b>{usd(val)}</b>
            </div>
          ))}
        </div>
        <form
          className="assumptions"
          onSubmit={(e) => {
            e.preventDefault();
            run("model", { building, model }, "Valuation inputs saved");
          }}
        >
          <h2>Assumptions</h2>
          <div className="pair">
            {[
              ["loss", "Vacancy & loss (%)"],
              ["other", "Other income ($/yr)"],
              ["cost", "Operating costs ($/yr)"],
              ["fallback", "Fallback cap (%)"],
            ].map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  type="number"
                  name={k}
                  min={k === "cost" ? 0.01 : 0}
                  max={["loss", "fallback"].includes(k) ? 100 : 1e12}
                  step=".01"
                  required
                  defaultValue={model[k]}
                  key={k === "cost" ? recordedKey : undefined}
                  placeholder="0"
                  onChange={(e) => set({ ...model, [k]: +e.target.value })}
                />
              </label>
            ))}
          </div>
          <small>
            Include taxes, insurance, management, maintenance and utilities.
            Exclude loan payments, depreciation and capital projects.
          </small>
          <button
            type="button"
            className="link"
            onClick={() => {
              set({ ...model, cost: Math.round(recorded * 100) / 100 });
              bump(recordedKey + 1);
            }}
          >
            Use recorded expenses · {money(Math.round(recorded * 100) / 100)}
          </button>
          <small>
            Previous 12 full months. Review for missing costs and non-operating
            entries. Fallback cap applies only without eligible sales.
          </small>
          <button className="primary" disabled={busy || !dirty}>
            {busy ? "Saving…" : "Save assumptions & sales"}
          </button>
          <small>
            {dirty
              ? "Unsaved scenario · Save before switching buildings."
              : "Saved · " + date(saved?.updated) + "."}{" "}
            Estimates do not replace recorded valuations.
          </small>
        </form>
      </div>
      <div className="between">
        <h2>Comparable sales</h2>
        <button
          className="secondary"
          onClick={() => {
            toggle(!adding);
            warn("");
          }}
        >
          <Plus />
          {adding ? "Cancel" : "Add sale"}
        </button>
      </div>
      <details className="comp-import">
        <summary>Import sales from CSV</summary>
        <p>
          Use one row per sale. Enter dates as YYYY-MM-DD, distance in miles and
          either annual NOI or a cap rate in percentage points. Review imported
          sales and save the assumptions above.
        </p>
        <button
          className="link"
          onClick={() =>
            download(
              new Blob([template], { type: "text/csv" }),
              "comparable-sales.csv",
            )
          }
        >
          Download template
        </button>
        <input
          aria-label="Import sales CSV"
          type="file"
          accept=".csv"
          onChange={upload}
        />
      </details>
      {error && <p role="alert">{error}</p>}
      {adding && (
        <form className="sale-form" onSubmit={add}>
          <Field name="label" label="Address or source" maxLength={160} />
          <Field type="date" name="sold" label="Sold on" max={today} />
          <Field name="units" type="number" min="1" label="Units" />
          <Field
            name="miles"
            type="number"
            min="0"
            step=".01"
            label="Distance (mi)"
          />
          <Amount name="price" label="Sale price ($)" />
          <Amount name="noi" label="Annual NOI ($)" optional />
          <Field
            type="number"
            name="cap"
            label="Or cap rate (%)"
            min=".01"
            step=".01"
            max="100"
            optional
          />
          <button className="secondary">Include sale</button>
        </form>
      )}
      {a.rows.map((r, j) => (
        <div className="comp-line" key={j}>
          <div>
            <b>{r.label}</b>
            <small>
              {date(r.sold)} · {r.units} units · {r.miles} mi · {usd(r.price)}
            </small>
          </div>
          <div>
            <b>{r.rate.toFixed(2)}%</b>
            <small>
              {r.weight ? (r.cap ? "Reported" : "From NOI") : "Excluded"}
            </small>
          </div>
          <button
            aria-label={"Remove " + r.label}
            onClick={() =>
              set({
                ...model,
                sales: model.sales.filter((_, idx) => idx !== j),
              })
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <p>
        {a.count} eligible sales.{" "}
        {a.salesValue
          ? "At comparable prices per unit, the complex would be worth " +
            usd(a.salesValue) +
            ". "
          : ""}
        {a.count < 3 ? "Limited evidence. Verify the rate locally. " : ""}Use
        sales of similar buildings in the same submarket. Demo sales are
        fictional.
      </p>
      <details>
        <summary>How Glen estimates value</summary>
        <p>
          Potential rent combines active leases with asking rents for vacant
          units. Glen subtracts expected vacancy and credit losses, adds other
          income and deducts operating costs. Dividing that stabilized NOI by
          the cap rate estimates the entire building’s value. Per-unit value is
          an average, not a condo price.
        </p>
        <p>
          Sales must be within 15 miles, 730 days and one quarter to four times
          the unit count. Glen uses the weighted median of reported rates or
          sale NOI divided by price. Weight halves after one year, falls with
          distance and favors similar unit counts. Price per unit is a separate
          cross-check. Check condition, concessions and taxes before relying on
          results.
        </p>
        {a.value && (
          <p>
            Range at {a.lowRate.toFixed(2)}% to {a.highRate.toFixed(2)}% cap.
            Glen uses the middle half of weighted rates and at least ±
            {a.count < 3 ? "1" : "0.5"} percentage points, with a lower bound of
            half the base rate. This is a scenario estimate, not a certified
            appraisal or statistical confidence interval.
          </p>
        )}
      </details>
    </div>
  );
}
