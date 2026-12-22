import { validatedSales, parseSales, template } from "./comparable";
import React, { useEffect, useState } from "react";
import { Plus, ArrowRight, Trash2 } from "lucide-react";
import { Disclosure, date, money, today, download, Field, Amount, Empty } from "./common";
import { rentRoll, appraise } from "./appraisal";
import { monthAt } from "./finance";
import { ValuationRangeChart } from "./OutlookCharts.jsx";
import { PropertyDropdown } from "./PropertyDropdown.jsx";
import "./multifamily.css";
const usd = (n) => money(Math.round(n));
export function Appraisal(ctx) {
  const names = [...new Set(ctx.data.groups.map((g) => g.building))];
  const [selected, set] = useState(ctx.filter);
  useEffect(() => {
    if (ctx.filter) set(ctx.filter);
  }, [ctx.filter]);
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
        <PropertyDropdown
          label="Property"
          value={building}
          onChange={set}
          options={names}
        />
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
  const [inputsOpen, setInputsOpen] = useState(null);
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
            Set rent for Unit {r.unit}
          </button>
        ))}
      </section>
    );
  const a = appraise(roll, model, today);
  const showInputs = inputsOpen ?? (!saved || !a.value);
  const savedA = saved?.model ? appraise(roll, saved.model, today) : null;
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
      <ValuationRangeChart
        appraisal={a}
        savedAppraisal={savedA}
        model={model}
        saved={saved}
        dirty={dirty}
      />
      <Disclosure
        summary="Core inputs"
        meta={`${model.loss}% vacancy, ${usd(model.cost)}/yr costs`}
        open={showInputs}
        onToggle={(e) => setInputsOpen(e.currentTarget.open)}
      >
        <form
          className="assumptions"
          onSubmit={(e) => {
            e.preventDefault();
            saveModel();
          }}
        >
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
                  onChange={(e) => {
                    set({ ...model, [k]: +e.target.value || 0 });
                    setInputsOpen(true);
                  }}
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
              setInputsOpen(true);
            }}
          >
            Use recorded expenses ({money(Math.round(recorded * 100) / 100)})
          </button>
          <div className="saveBar">
            <button className="primary" disabled={busy || !dirty}>
              {busy ? "Saving…" : "Save assumptions & sales"}
            </button>
          </div>
        </form>
      </Disclosure>
      <Disclosure
        summary="Comparable sales"
        meta={
          `${a.count} eligible` +
          (model.sales.length !== a.count
            ? ` (${model.sales.length} total)`
            : "")
        }
        open={salesOpen || adding}
        onToggle={(e) => setSalesOpen(e.currentTarget.open)}
      >
          <div className="between">
            {a.count < 3 ? (
              <p>Limited evidence — verify cap rate locally.</p>
            ) : (
              <span />
            )}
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
                  Sold {date(r.sold)}, {r.units} units, {r.miles} mi,{" "}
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
            <div className="salesSave">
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
              One row per sale: YYYY-MM-DD date, distance (mi), and NOI or cap
              rate %.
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
              <span>{r.lease ? "In place" : "Vacant, asking"}</span>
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
      <Disclosure summary="Valuation basis">
        <p>
          {a.value ? `${usd(a.value / roll.length)} per unit. ` : ""}
          Stabilized NOI uses active leases and vacant asking rents, less
          vacancy and operating costs (excl. debt &amp; capex). Recorded
          expenses cover the prior 12 full months.
        </p>
        <p>
          Eligible comps: within 15 mi, 730 days, and 0.25×–4× unit count.
          Scenario estimate, not a certified appraisal.
        </p>
      </Disclosure>
    </div>
  );
}
