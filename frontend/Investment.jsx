import React, { useState } from "react";
import { Landmark, ArrowUpRight, Trash2 } from "lucide-react";
import { api, money, date, today, Amount, Field, Disclosure } from "./common";
import { position } from "./investment";
import { buildGrowthTimeline } from "./outlook";
import { GrowthTimelineChart } from "./OutlookCharts.jsx";
import "./investment.css";

export function PurchaseFields({ record: i }) {
  const [active, toggle] = useState(!!i),
    [kind, setKind] = useState(i?.financing || "unknown"),
    [rows, setRows] = useState([]),
    [note, message] = useState(""),
    [busy, wait] = useState(false);
  const [dirty, mark] = useState(false);
  const enabled = active || dirty;
  const [source, showSource] = useState("");
  async function lookup(e) {
    const form = e.currentTarget.form;
    const address = () =>
      Object.fromEntries(
        ["address", "city", "state", "zip"].map((k) => [
          k,
          form.elements[k].value,
        ]),
      );
    const request = address();
    wait(true);
    message("");
    setRows([]);
    try {
      const results = await api("sales", request);
      if (JSON.stringify(address()) !== JSON.stringify(request))
        return message("Address changed. Search again.");
      setRows(results);
      showSource(JSON.stringify(request));
      if (!results.length)
        message(
          "No exact sale found. Check street abbreviations or enter the details below.",
        );
    } catch (e) {
      message(e.message);
    } finally {
      wait(false);
    }
  }
  function useSale(e, r) {
    const f = e.currentTarget.form.elements;
    if (
      source !==
      JSON.stringify(
        Object.fromEntries(
          ["address", "city", "state", "zip"].map((k) => [k, f[k].value]),
        ),
      )
    ) {
      message("Address changed. Search again.");
      setRows([]);
      return;
    }
    mark(true);
    f.price.value = r.Price;
    f.purchased.value = r.Date;
    message(
      "From " +
        r.Source +
        ". Confirm the price and closing date before saving.",
    );
    setRows([]);
  }
  return (
    <section className="purchase">
      <button
        type="button"
        aria-expanded={active}
        onClick={(e) => {
          const f = e.currentTarget.form.elements;
          if (
            active &&
            !i &&
            !f.price.value &&
            !f.purchased.value &&
            !f.valuation?.value &&
            kind === "unknown"
          )
            mark(false);
          toggle(!active);
        }}
      >
        <Landmark />
        Purchase &amp; loan <span>{active ? "−" : "+"}</span>
      </button>
      <small>
        Private to you ·{" "}
        {active
          ? "Review sale records or enter details manually."
          : dirty
            ? "Changes will be saved with the property."
            : i
              ? "Purchase details saved."
              : "Optional · Track value, debt and equity."}
      </small>
      <div
        className="purchase-body"
        hidden={!active}
        onChange={() => mark(true)}
        onInvalidCapture={() => toggle(true)}
      >
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={lookup}
        >
          {busy ? "Searching…" : "Find public sales"}
        </button>
        <small>
          Search shares the address above with the records provider. Connecticut
          and NYC have public feeds. Other US areas require a connected
          provider.
        </small>
        {note && <p role="status">{note}</p>}
        {rows.map((r, n) => (
          <button
            key={n}
            type="button"
            className="sale"
            onClick={(e) => useSale(e, r)}
          >
            <span>
              {r.Address}
              <small>
                {r.Source} · {date(r.Date)}
              </small>
            </span>
            <b>{money(r.Price)}</b>
            <ArrowUpRight />
          </button>
        ))}
        <div className="pair">
          <Amount
            name="price"
            label="Purchase price ($)"
            value={i?.price}
            optional={!enabled}
            disabled={!enabled}
          />
          <Field
            type="date"
            name="purchased"
            label="Purchase date"
            value={i?.purchased}
            max={today}
            optional={!enabled}
            disabled={!enabled}
          />
        </div>
        <Field
          name="financing"
          label="Financing"
          value={kind}
          disabled={!enabled}
          onChange={(e) => setKind(e.target.value)}
          options={[
            ["unknown", "Add loan details later"],
            ["cash", "No outstanding loan"],
            ["fixed", "Fixed-rate mortgage"],
          ]}
        />
        {kind === "fixed" && (
          <div className="pair">
            <Amount
              name="principal"
              label="Original loan ($)"
              disabled={!enabled}
              value={i?.principal}
            />
            <Field
              name="rate"
              label="Annual rate (%)"
              type="number"
              disabled={!enabled}
              value={i?.rate}
              step=".0001"
              min="0"
              max="100"
            />
            <Field
              name="months"
              label="Term (months)"
              type="number"
              disabled={!enabled}
              value={i?.months ?? 360}
              min="1"
              max="600"
            />
            <Field
              name="firstDue"
              label="First payment"
              type="date"
              disabled={!enabled}
              value={i?.first_due}
            />
          </div>
        )}
        {!i && (
          <Amount
            name="valuation"
            label="Estimated value today ($) · Optional"
            disabled={!enabled}
            optional
          />
        )}
        {i && (
          <label className="check">
            <input type="checkbox" name="clearInvestment" disabled={!enabled} />
            Remove purchase, loan and all valuations on save
          </label>
        )}
      </div>
    </section>
  );
}
function Stats({ items }) {
  return (
    <div className="positions">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
const dollars = (v) => (v == null ? "—" : money(v));
export function Investment({ record: i, property, open, run, busy }) {
  const [editing, edit] = useState(null),
    [confirm, ask] = useState(null);
  if (!i)
    return (
      <button
        className="secondary"
        onClick={() => open("Edit property", property)}
      >
        <Landmark />
        Add purchase &amp; loan details
      </button>
    );
  const a = position(i, today);
  return (
    <section className="purchase">
      <div className="between">
        <h2>Investment</h2>
        <button
          className="link"
          onClick={() => open("Edit property", property)}
        >
          Edit details
        </button>
      </div>
      <small>
        Purchased {date(i.purchased)} for {money(i.price)}
      </small>
      <Stats
        items={[
          [
            a.asOf ? "Value · " + date(a.asOf) : "Purchase basis",
            money(a.value),
          ],
          [
            "Value change",
            a.change === null ? "—" : money(a.change) + " (" + a.percent + "%)",
          ],
          ["Est. debt", dollars(a.balance)],
          ["Est. equity", dollars(a.equity)],
        ]}
      />
      {i.financing === "fixed" ? (
        <p>
          {money(i.principal)} at {i.rate}% over {i.months} months ·{" "}
          {money(a.monthly)}/mo principal and interest. Estimated principal
          repaid {money(a.paid)}.
        </p>
      ) : (
        <p>
          {i.financing === "cash"
            ? "No outstanding loan."
            : "Add financing details to estimate equity."}
        </p>
      )}
      <small>
        Assumes scheduled on-time payments without extra principal.
      </small>
      {i.history.length > 0 && (
        <div className="value-log">
          {i.history
            .slice()
            .reverse()
            .map((v) => (
              <div className="between" key={v.valued}>
                <button className="link" onClick={() => edit(v)}>
                  {date(v.valued)}
                </button>
                <b>{money(v.amount)}</b>
                {confirm === v.valued ? (
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() =>
                      run(
                        "remove-value",
                        { property: i.property_id, valued: v.valued },
                        "Valuation removed",
                      )
                    }
                  >
                    Confirm removal
                  </button>
                ) : (
                  <button
                    aria-label={"Remove " + v.valued}
                    onClick={() => ask(v.valued)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
        </div>
      )}
      <form
        key={editing?.valued || "new"}
        onSubmit={(e) => {
          e.preventDefault();
          run(
            "valuation",
            {
              property: i.property_id,
              ...Object.fromEntries(new FormData(e.currentTarget)),
            },
            "Valuation saved",
          );
        }}
      >
        <div className="pair">
          <Amount
            name="valuation"
            label="Market value ($)"
            value={editing?.amount}
          />
          <Field
            type="date"
            label="As of"
            name="valued"
            value={editing?.valued || today}
            min={i.purchased}
            max={today}
          />
        </div>
        <small>Saving a date already listed replaces its value.</small>
        <button className="secondary" disabled={busy}>
          Save valuation
        </button>
      </form>
    </section>
  );
}

export function Growth({ records, prop, open, horizon }) {
  const [rate, setRate] = useState(0);
  if (!records.length)
    return (
      <p className="explain">
        Add purchase details under Properties to project equity alongside cash
        flow.
      </p>
    );
  const timeline = buildGrowthTimeline(records, today, horizon, rate);
  const { rows } = timeline;
  return (
    <section className="growth">
      <GrowthTimelineChart timeline={timeline} horizon={horizon} />
      <div className="growthScenario">
        <label>
          <div className="between">
            <span>
              Annual value change · {rate > 0 ? "+" : ""}
              {rate}%
            </span>
            {rate !== 0 && (
              <button
                type="button"
                className="link"
                onClick={() => setRate(0)}
              >
                Reset
              </button>
            )}
          </div>
          <input
            aria-label="Annual value change"
            type="range"
            min="-15"
            max="15"
            step="0.5"
            value={rate}
            onChange={(e) => setRate(+e.target.value)}
          />
        </label>
      </div>
      <Disclosure
        summary="Properties in projection"
        meta={`${rows.length} ${rows.length === 1 ? "property" : "properties"}`}
      >
        {rows.map(({ i, a, value, equity }) => (
          <button
            key={i.property_id}
            className="sale"
            onClick={() => open("Property details", prop(i))}
          >
            <span>
              {prop(i).name}
              <small>
                {money(a.value)} today → {money(value)} ·{" "}
                {a.asOf ? date(a.asOf) : "Purchase price"}
              </small>
            </span>
            <b className={equity !== null && equity < 0 ? "neg" : ""}>
              {equity === null ? "Add financing" : money(equity) + " equity"}
            </b>
            <ArrowUpRight />
          </button>
        ))}
      </Disclosure>
    </section>
  );
}
