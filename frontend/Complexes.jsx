import React, { useState } from "react";
import { ChevronRight, Pencil, Building2 } from "lucide-react";
import { money, sum, date, status, today, Thumb, Row, Empty } from "./common";
import { Listings } from "./Listings";
import { Documents } from "./Documents";
import Performance, { usePerformance } from "./Performance";
import RentRoll from "./RentRoll";
import "./complex.css";

const statuses = ["All", "Occupied", "Reserved", "Vacant", "Off market"];
const balance = (rows) =>
  sum(
    rows.map((c) => ({
      amount: c.resident_due + c.assistance - c.agency_paid,
    })),
  );
const monthly = ({ charges, selected }) =>
  charges.filter(
    (c) => c.payment_type === "Rent" && c.payment_date.startsWith(selected),
  );
function Search({ query, search, filter, change, placeholder }) {
  return (
    <div className="cxSearch">
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <select
        aria-label="Unit status"
        value={filter}
        onChange={(e) => change(e.target.value)}
      >
        {statuses.map((s) => (
          <option key={s} value={s}>
            {s === "All" ? "All statuses" : s}
          </option>
        ))}
      </select>
    </div>
  );
}
export function Directory(ctx) {
  const { data, props, open, go, compact, repairs } = ctx;
  const [query, search] = useState(""),
    [filter, change] = useState(
      statuses.includes(ctx.filter) ? ctx.filter : "All",
    );
  const groups = new Map(data.groups.map((g) => [g.property_id, g]));
  const complexes = new Map(
    (data.complexes || []).map((c) => [c.id, { ...c, units: [] }]),
  );
  const entries = [...complexes.values()];
  for (const p of props) {
    const c = complexes.get(groups.get(p.property_id)?.complex_id);
    if (c) c.units.push(p);
    else
      entries.push({
        building: p.name,
        address: p.address_line1,
        city: p.city,
        units: [p],
      });
  }
  const visible = entries.filter((c) =>
    c.units.some(
      (p) =>
        (filter === "All" || status(p) === filter) &&
        [
          c.building,
          p.name,
          p.address_line1,
          p.city,
          groups.get(p.property_id)?.unit,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ),
  );
  const charges = monthly(ctx);
  return (
    <section className="cxDirectory">
      <div className="between">
        <h2>Properties</h2>
        {compact ? (
          <button className="link" onClick={() => go("Properties")}>
            View all <ChevronRight size={15} />
          </button>
        ) : (
          <Search
            {...{ query, search, filter, change }}
            placeholder="Search properties or units"
          />
        )}
      </div>
      {visible.map((c) => {
        const ids = new Set(c.units.map((p) => p.property_id)),
          inBuilding = (r) => ids.has(r.property_id);
        const outstanding = balance(charges.filter(inBuilding));
        const tasks = repairs.filter(
          (r) => inBuilding(r) && r.status !== "Resolved",
        ).length;
        const photo = c.units.find((p) => p.images?.length);
        return (
          <button
            className="cxBuilding"
            key={c.id || c.units[0].property_id}
            aria-label={"Open " + c.building}
            onClick={() =>
              c.id
                ? go("Properties", c.id)
                : open("Property details", c.units[0])
            }
          >
            {photo ? (
              <Thumb p={photo} />
            ) : (
              <span className="thumb">
                <Building2 />
              </span>
            )}
            <span>
              <b>{c.building}</b>
              <small>
                {c.address}, {c.city}
              </small>
            </span>
            <span>
              <b>
                {c.units.filter((p) => p.occupied).length} / {ids.size}
              </b>
              <small>Occupied today</small>
            </span>
            <span>
              <b>{money(outstanding)}</b>
              <small>Rent outstanding</small>
            </span>
            <span>
              <b>{tasks}</b>
              <small>Open requests</small>
            </span>
            <ChevronRight size={17} />
          </button>
        );
      })}
      {!visible.length && (
        <Empty>
          {props.length
            ? "No matching properties"
            : "Add a complex or import a rent roll to begin."}
        </Empty>
      )}
    </section>
  );
}
function Units(ctx) {
  const { props, leases, open, data } = ctx;
  const [query, search] = useState(""),
    [filter, change] = useState("All");
  const groups = new Map(data.groups.map((g) => [g.property_id, g.unit]));
  const rents = monthly(ctx);
  const rows = props
    .map((p) => ({
      p,
      n: groups.get(p.property_id),
      l: leases.find(
        (l) =>
          l.property_id === p.property_id &&
          l.start_date <= today &&
          l.end_date >= today,
      ),
      charges: rents.filter((c) => c.property_id === p.property_id),
    }))
    .filter(
      ({ p, n, l }) =>
        (filter === "All" || status(p) === filter) &&
        [n, p.name, l?.tenant]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.n.localeCompare(b.n, undefined, { numeric: true }));
  return (
    <section className="cxUnits">
      <div className="between">
        <h2>Units</h2>
        <Search
          {...{ query, search, filter, change }}
          placeholder="Find unit or resident"
        />
      </div>
      <div className="cxLine cxHead">
        <span>Unit</span>
        <span>Resident today</span>
        <span>Layout</span>
        <span>Asking rent</span>
        <span>Outstanding</span>
      </div>
      {rows.map(({ p, n, l, charges }) => {
        const due = balance(charges);
        const resident = sum(charges.map((c) => ({ amount: c.resident_due })));
        const agency = Math.round((due - resident) * 100) / 100;
        const pending = sum(charges.map((c) => ({ amount: c.pending_check })));
        return (
          <div className="cxLine" key={p.property_id}>
            <button
              className="link"
              onClick={() => open("Property details", p)}
            >
              {n}
            </button>
            {l ? (
              <button onClick={() => open("Lease details", l)}>
                {l.tenant}
              </button>
            ) : (
              <span>{status(p)}</span>
            )}
            <span>
              {p.bedrooms == null
                ? "—"
                : (p.bedrooms || "Studio") +
                  (p.bedrooms ? " bd" : "") +
                  " · " +
                  p.bathrooms +
                  " ba"}
            </span>
            <span>{p.rent_amount ? money(p.rent_amount) : "Unset"}</span>
            {charges.length ? (
              <button
                onClick={() =>
                  open(
                    "Payment details",
                    charges.find((c) => balance([c]) > 0) || charges[0],
                  )
                }
                className={due ? "link" : ""}
              >
                {due ? (
                  <span className="cxDue">
                    {resident > 0 && <span>{money(resident)} resident</span>}
                    {agency > 0 && <span>{money(agency)} agency</span>}
                    {pending > 0 && <small>{money(pending)} pending</small>}
                  </span>
                ) : (
                  "Paid"
                )}
              </button>
            ) : (
              <span>No charge</span>
            )}
            <button
              className="cxEdit"
              aria-label={"Edit unit " + n}
              onClick={() => open("Edit property", p)}
            >
              <Pencil size={14} /> Edit
            </button>
          </div>
        );
      })}
      {!rows.length && <Empty>No matching units</Empty>}
    </section>
  );
}
function Landing(ctx) {
  const { complex: c, data, selected, go, open } = ctx;
  const [tab, setTab] = useState("Units");
  const report = usePerformance(selected, data, c.id),
    m = report?.months?.at(-1);
  const groups = data.groups.filter((g) => g.complex_id === c.id);
  const ids = new Set(groups.map((g) => g.property_id)),
    within = (x) => ids.has(x.property_id);
  const scoped = {
    ...ctx,
    data: {
      ...data,
      groups,
      channels: data.channels.filter(within),
      files: data.files.filter(within),
    },
  };
  for (const k of [
    "props",
    "charges",
    "payments",
    "applications",
    "leases",
    "repairs",
    "expenses",
  ])
    scoped[k] = ctx[k].filter(within);
  const { props, leases, applications, repairs, expenses } = scoped;
  const rows = (items, title, info) =>
    items.length ? (
      items.map((x) => (
        <Row
          key={
            x.id ||
            x.lease_id ||
            x.application_id ||
            x.repair_id ||
            x.expense_id
          }
          title={x.title || x.tenant || x.name}
          sub={ctx.prop(x).name + " · " + info(x)}
          onClick={() => open(title, x)}
        />
      ))
    ) : (
      <Empty />
    );
  return (
    <>
      <div className="cxIntro">
        {c.address}, {c.city}, {c.state} {c.zip}
      </div>
      <div className="cxSummary">
        <button onClick={() => setTab("Units")}>
          <small>Occupied today</small>
          <b>
            {props.filter((p) => p.occupied).length} of {props.length} units
          </b>
        </button>
        <button onClick={() => setTab("Rent roll")}>
          <small>Rent collected</small>
          <b>
            {m?.unit_days
              ? money(m.collected) + " of " + money(m.potential) + " potential"
              : "—"}
          </b>
        </button>
        <button onClick={() => setTab("Rent roll")}>
          <small>Outstanding rent</small>
          <b>{money(balance(monthly(scoped)))}</b>
        </button>
        <button onClick={() => setTab("Maintenance")}>
          <small>Open requests</small>
          <b>{repairs.filter((r) => r.status !== "Resolved").length}</b>
        </button>
      </div>
      {props.some((p) => !p.rent_amount) && (
        <p>
          Potential rent excludes units with no asking rent or scheduled
          charges.
        </p>
      )}
      <div className="cxTabs">
        {[
          "Units",
          "Rent roll",
          "Leasing",
          "Listings",
          "Maintenance",
          "Expenses",
          "Documents",
          "Insights",
        ].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Units" && <Units {...scoped} />}
      {tab === "Rent roll" &&
        (monthly(scoped).length ? (
          <RentRoll {...scoped} />
        ) : (
          <Empty>No scheduled rent for this month</Empty>
        ))}
      {tab === "Listings" && <Listings {...scoped} />}
      {tab === "Leasing" && (
        <>
          <section>
            <h2>Leases</h2>
            {rows(
              leases,
              "Lease details",
              (l) => date(l.start_date) + " – " + date(l.end_date),
            )}
          </section>
          <section>
            <h2>Applications</h2>
            {rows(applications, "Application", (a) => a.status)}
          </section>
        </>
      )}
      {tab === "Maintenance" && (
        <section>
          <div className="between">
            <h2>Maintenance</h2>
            <button
              className="link"
              onClick={() =>
                open("New request", { property_id: props[0].property_id })
              }
            >
              New request
            </button>
          </div>
          {rows(
            repairs,
            "Request details",
            (r) => r.priority + " · " + r.status,
          )}
        </section>
      )}
      {tab === "Expenses" && (
        <section>
          <div className="between">
            <h2>Expenses</h2>
            <button
              className="link"
              onClick={() =>
                open("Add expense", { property_id: props[0].property_id })
              }
            >
              Add expense
            </button>
          </div>
          {rows(
            expenses,
            "Expense",
            (e) => date(e.incurred) + " · " + money(e.amount),
          )}
        </section>
      )}
      {tab === "Documents" && <Documents {...scoped} />}
      {tab === "Insights" && (
        <>
          <button className="link" onClick={() => go("Valuation", c.building)}>
            View property valuation <ChevronRight size={15} />
          </button>
          <Performance key={selected} ctx={scoped} report={report} />
        </>
      )}
    </>
  );
}
export default function Complexes(ctx) {
  return ctx.complex ? <Landing {...ctx} /> : <Directory {...ctx} />;
}
