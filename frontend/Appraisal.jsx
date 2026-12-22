import { validatedSales, parseSales, template } from "./comparable";
import React, { useState } from "react";
import { Plus, ArrowRight, Trash2 } from "lucide-react";
import { Disclosure, date, money, today, download, Field, Amount, Empty } from "./common";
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
        e.account !== "6000" &&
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
    [salesOpen, setSalesOpen] = useState(false),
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
  const saveModel = () =>
    run("model", { building, model }, "Valuation inputs saved");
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
          ["Annual operating income", usd(a.noi)],
          ["Cap rate", a.cap ? a.cap.toFixed(2) + "%" : "—"],
        ].map(([name, val]) => (
          <div key={name}>
            <span>{name}</span>
            <b>{val}</b>
          </div>
        ))}
      </section>
      <form
        className="assumptions"
        onSubmit={(e) => {
          e.preventDefault();
          saveModel();
        }}
      >
        <h2>Core inputs</h2>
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
                onChange={(e) => set({ ...model, [k]: +e.target.value || 0 })}
              />
            </label>
          ))}
        </div>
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
        <div className="saveBar">
          <button className="primary" disabled={busy || !dirty}>
            {busy ? "Saving…" : "Save assumptions & sales"}
          </button>
          <small>
            {dirty ? "Unsaved changes" : "Saved · " + date(saved?.updated)}
          </small>
        </div>
      </form>
      <Disclosure
        summary="Comparable sales"
        meta={
          `${a.count} eligible` +
          (model.sales.length !== a.count
            ? ` (${model.sales.length} total)`
            : !a.count
            ? " · Add sales to set cap rate"
            : "")
        }
        open={salesOpen || adding}
        onToggle={(e) => setSalesOpen(e.currentTarget.open)}
      >
          <div className="between">
            <p>
              {a.count} eligible sales.{" "}
              {a.salesValue
                ? "At comparable prices per unit, the complex would be worth " +
                  usd(a.salesValue) +
                  ". "
                : ""}
              {a.count < 3 ? "Limited evidence. Verify the rate locally. " : ""}
              Use sales of similar buildings in the same submarket. Demo sales
              are fictional.
            </p>
            <button
              type="button"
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
                  {date(r.sold)} · {r.units} units · {r.miles} mi ·{" "}
                  {usd(r.price)}
                </small>
              </div>
              <div>
                <b>{r.rate.toFixed(2)}%</b>
                <small>
                  {r.weight ? (r.cap ? "Reported" : "From NOI") : "Excluded"}
                </small>
              </div>
              <button
                type="button"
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
          {dirty && (
            <div className="between salesSave">
              <small>Unsaved sales or input changes.</small>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={saveModel}
              >
                {busy ? "Saving…" : "Save changes"}
              </button>
            </div>
          )}
          <Disclosure summary="Import sales from CSV" className="comp-import">
            <p>
              Use one row per sale. Enter dates as YYYY-MM-DD, distance in miles
              and either annual NOI or a cap rate in percentage points. Review
              imported sales and save your changes.
            </p>
            <button
              type="button"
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
          </Disclosure>
      </Disclosure>
      <Disclosure summary="Annual income math">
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
      </Disclosure>
      <Disclosure
        summary="Rent roll"
        meta={`${leased.length} of ${roll.length} leased`}
      >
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
            type="button"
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
      </Disclosure>
      <Disclosure summary="How Glen estimates value">
        <p>
          Operating costs should include taxes, insurance, management,
          maintenance and utilities, and exclude loan payments, depreciation and
          capital projects. Recorded expenses cover the previous 12 full months.
          The fallback cap rate applies only when no eligible comparable sales
          are included. Estimates do not replace recorded valuations.
        </p>
        <p>
          {a.value
            ? `Estimated value per unit: ${usd(a.value / roll.length)}. `
            : ""}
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
      </Disclosure>
    </div>
  );
}
