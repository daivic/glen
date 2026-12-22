import React, { useEffect, useState } from "react";
import { api, date, month, Field, Parts } from "./common";
import Reports from "./Reports";
import { label } from "./finance";

export default function Reviews({ data, run, busy }) {
  const [selected, select] = useState(""),
    [building, choose] = useState("");
  const incoming = data.reviews.filter((x) => !x.outgoing);
  const outgoing = data.reviews.filter((x) => x.outgoing);
  const active = incoming.find((x) => x.id === selected);
  const buildings = [...new Set(data.groups.map((g) => g.building))];
  const units = data.groups.filter((g) => g.building === building);
  if (active)
    return (
      <Reader
        key={active.id}
        grant={active}
        chart={data.chart}
        close={() => select("")}
      />
    );
  return (
    <>
      {incoming.length > 0 && (
        <section className="panel">
          <h2>Shared with you</h2>
          {incoming.map((g) => (
            <div className="bookItem" key={g.id}>
              <span>
                {g.building} — {g.contact}
                <small>
                  <Parts
                    items={[
                      "Through " + label(g.through_month.slice(0, 7), true),
                      "Access ends " + date(g.expires),
                    ]}
                  />
                </small>
              </span>
              <button className="secondary" onClick={() => select(g.id)}>
                View reports
              </button>
            </div>
          ))}
        </section>
      )}
      {outgoing.length > 0 && (
        <section className="panel">
          <h2>Readers</h2>
          {outgoing.map((g) => (
            <div className="bookItem" key={g.id}>
              <span>
                {g.contact} — {g.building}
                <small>
                  <Parts
                    items={[
                      g.count + " units",
                      "Through " + label(g.through_month.slice(0, 7), true),
                      "Access ends " + date(g.expires),
                    ]}
                  />
                </small>
              </span>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  run("revoke-review", { id: g.id }, "Access revoked")
                }
              >
                Revoke access
              </button>
            </div>
          ))}
        </section>
      )}
      {buildings.length > 0 ? (
        <section className="panel">
          <h2>Share financial reports</h2>
          <p>
            Give an enrolled Glen user 30 days to view and export financial
            reports. They can see the building, unit labels and journal amounts
            and current bank-match status from the first posting through the
            selected month, including later corrections. Notes, resident files
            and bank statements stay private. Revoking access cannot recall
            downloads.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const v = Object.fromEntries(new FormData(form));
              if (
                await run(
                  "grant-review",
                  {
                    ...v,
                    date: v.date + "-01",
                    units: units.map((g) => g.property_id).sort(),
                  },
                  "Read-only access granted",
                )
              ) {
                form.reset();
                choose("");
              }
            }}
          >
            <div className="pair">
              <Field
                label="Accountant email"
                name="email"
                type="email"
                autoComplete="off"
              />
              <Field
                label="Share through"
                type="month"
                value={month}
                max={month}
                name="date"
              />
            </div>
            <Field
              label="Building"
              name="building"
              options={[
                ["", "Select a building"],
                ...buildings.map((b) => [b, b]),
              ]}
              onChange={(e) => choose(e.target.value)}
            />
            {!!units.length && (
              <p>Included units: {units.map((g) => g.unit).join(", ")}</p>
            )}
            <Field
              label="Your current password"
              name="current"
              type="password"
              autoComplete="current-password"
            />
            <label className="importConfirm">
              <input type="checkbox" required key={building} /> I verified the
              recipient and the scope of access.
            </label>
            <button className="primary" disabled={busy || !units.length}>
              Share reports
            </button>
          </form>
        </section>
      ) : (
        !incoming.length && (
          <p>
            No reports shared yet. Incoming reports appear here. Owners can
            share a building after assigning its units.
          </p>
        )
      )}
    </>
  );
}

function Reader({ grant, chart, close }) {
  const limit = grant.through_month.slice(0, 7);
  const [period, set] = useState(limit),
    [rows, load] = useState(null),
    [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    async function read() {
      try {
        const next = await api("review?id=" + grant.id);
        if (live) {
          load(next);
          warn("");
        }
      } catch (e) {
        if (live) {
          load(null);
          warn(e.message);
        }
      }
    }
    read();
    const timer = setInterval(read, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [grant.id]);
  const props = rows?.groups.map((g) => ({
    ...g,
    name: grant.building + ", " + g.unit,
  }));
  return (
    <>
      <div className="tools">
        <button onClick={close}>Back to sharing</button>
        <input
          type="month"
          aria-label="Review month"
          max={limit}
          value={period}
          onChange={(e) => {
            if (e.target.value && e.target.value <= limit) set(e.target.value);
          }}
        />
      </div>
      <h2>{grant.building}</h2>
      <p>
        <Parts
          items={[
            "Read only",
            grant.contact,
            "Through " + label(limit, true),
            "Journal notes omitted",
          ]}
        />
      </p>
      {error && <p role="alert">{error}</p>}
      {rows && (
        <Reports
          readOnly
          period={period}
          props={props}
          prop={(e) => props.find((g) => g.property_id === e.property_id)}
          data={{ ...rows, chart, locks: [] }}
        />
      )}
    </>
  );
}
