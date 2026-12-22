import { inListingsQueue, leaseTradeoff, listingAlert } from "./owner";
import React, { useEffect, useState } from "react";
import { ArrowUpRight, Copy, Download, Plus } from "lucide-react";
import { Disclosure, Field, Thumb, download, money, date, Empty, status } from "./common";
const providers = [
  "Zillow",
  "Apartments.com",
  "Realtor.com",
  "Facebook Marketplace",
  "Other",
];
const links = {
  Zillow: "https://www.zillow.com/rental-manager/",
  "Apartments.com": "https://www.apartments.com/advertise/",
};
const link = (p) => location.origin + "/?listing=" + p.property_id;
const ageLabel = (days, external = false) => {
  if (days == null) return external ? "Live" : "Live · start unknown";
  const since =
    days === 0 ? "today" : `for ${days} ${days === 1 ? "day" : "days"}`;
  return (external ? "Tracked live " : "Live ") + since;
};
const live = (p) => p.is_available && !p.booked;
const alertFor = listingAlert;
const absolute = (url) => new URL(url, location.origin).href;
function listing(p) {
  return [
    p.name,
    p.address_line1 + ", " + p.city + ", " + p.state + " " + p.zip_code,
    money(p.rent_amount) + "/month",
    p.bedrooms +
      " bed · " +
      p.bathrooms +
      " bath" +
      (p.square_footage ? " · " + p.square_footage + " sq ft" : ""),
    p.description,
    p.amenities?.join(", "),
    live(p) ? link(p) : "",
  ]
    .filter(Boolean)
    .join("\n");
}
function exportRows(rows) {
  const header = [
    "Unit ID",
    "Listing",
    "Address",
    "City",
    "State",
    "ZIP",
    "Rent",
    "Bedrooms",
    "Bathrooms",
    "Area",
    "Description",
    "Amenities",
    "Photos",
    "Glen URL",
    "Channel",
    "Status",
    "External URL",
    "Action",
  ];
  const data = rows.flatMap(({ p, channels }) =>
    [
      { channel: "Glen", status: live(p) ? "Live" : "Off", url: "" },
      ...channels,
    ].map((c) => [
      p.property_id,
      p.name,
      p.address_line1,
      p.city,
      p.state,
      p.zip_code,
      p.rent_amount,
      p.bedrooms,
      p.bathrooms,
      p.square_footage,
      p.description,
      p.amenities?.join(", "),
      p.images?.map((i) => absolute(i.url)).join(" "),
      live(p) ? link(p) : "",
      c.channel,
      c.status,
      c.url,
      alertFor(p, c),
    ]),
  );
  const csv = [header, ...data]
    .map((row) =>
      row
        .map(
          (x) =>
            '"' +
            String(x ?? "")
              .replace(/^(?=\s*[=+@-])/, "'")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  download(new Blob([csv], { type: "text/csv" }), "glen-listings.csv");
}
function Pricing({ p }) {
  const [rent, setRent] = useState(String(Math.round(p.rent_amount * 0.95))),
    [days, setDays] = useState("30");
  const valid =
    +rent > 0 &&
    +rent <= p.rent_amount &&
    days !== "" &&
    Number.isInteger(+days) &&
    +days >= 0 &&
    +days <= 365;
  const delta = leaseTradeoff(p.rent_amount, +rent, +days);
  return (
    <Disclosure summary="Would a lower rent pay off?" className="pricing">
      <div className="pair">
        <label>
          Rent if filled now ($/mo)
          <input
            type="number"
            min="0.01"
            step="0.01"
            max={p.rent_amount}
            value={rent}
            onChange={(e) => setRent(e.target.value)}
          />
        </label>
        <label>
          Days to wait at full rent
          <input
            type="number"
            min="0"
            max="365"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
      </div>
      <p aria-live="polite">
        {!valid ? (
          "Enter a positive rent up to asking and 0–365 whole days."
        ) : delta === 0 ? (
          "Both options bring in the same rent."
        ) : (
          <>
            Filling now brings in{" "}
            <b>
              {money(Math.abs(delta))} {delta > 0 ? "more" : "less"}
            </b>{" "}
            over the next year.
          </>
        )}
      </p>
      {valid && (
        <small>
          Break-even: {(365 * (1 - rent / p.rent_amount)).toFixed(1)} days
          vacant. Assumes daily proration, full collection and no additional
          costs. Asking rent stays unchanged.
        </small>
      )}
    </Disclosure>
  );
}
export function Listings({
  filter: initial,
  complex,
  props,
  data,
  open,
  run,
  busy,
  toast,
  refresh,
}) {
  const [q, search] = useState(""),
    [filter, choose] = useState(
      initial === "Vacant" ? "Vacant" : "Open & exceptions",
    ),
    [token, setToken] = useState(""),
    [message, show] = useState("");
  useEffect(() => {
    if (initial === "Vacant") choose("Vacant");
  }, [initial]);
  const all = props.map((p) => ({
    p,
    channels: data.channels.filter((c) => c.property_id === p.property_id),
  }));
  const needs = ({ p, channels }) => channels.some((c) => alertFor(p, c));
  const queued = ({ p, channels }) => inListingsQueue(p, channels);
  const actionCount = all.filter(needs).length;
  const queueCount = all.filter(queued).length;
  const externalLive = all
    .flatMap((x) => x.channels)
    .filter((c) => c.status === "Live").length;
  const rows = all
    .filter(
      ({ p, channels }) =>
        [p.name, p.city, p.address_line1, ...channels.map((c) => c.channel)]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (filter === "All units" ||
          (filter === "Open & exceptions" && queued({ p, channels })) ||
          (filter === "Vacant" && !p.occupied) ||
          (filter === "Available" && !p.booked) ||
          (filter === "Needs action" && needs({ p, channels })) ||
          (filter === "Glen live" && live(p))),
    )
    .sort(
      (a, b) =>
        Number(needs(b)) - Number(needs(a)) ||
        Number(a.p.booked) - Number(b.p.booked) ||
        Number(a.p.occupied) - Number(b.p.occupied),
    );
  async function key(method) {
    show("");
    try {
      const res = await fetch("/api/distribution", {
        method,
        headers: { "X-Glen": "1" },
      });
      if (!res.ok) throw Error(await res.text());
      const result = await res.json();
      setToken(result.key || "");
      await refresh();
    } catch (e) {
      show(e.message);
    }
  }
  return (
    <>
      <div className="tools listingsTools">
        <input
          placeholder="Search units or platforms"
          aria-label="Search listings"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <div className="toolPair">
          <select
            aria-label="Listings filter"
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            {[
              "Open & exceptions",
              "All units",
              "Vacant",
              "Available",
              "Glen live",
              "Needs action",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <button type="button" className="secondary" onClick={() => exportRows(rows)}>
            <Download size={15} />
            Export CSV
          </button>
        </div>
      </div>
      <div className="channel-summary">
        <b>{props.filter(live).length} live on Glen</b>
        <span>{externalLive} external ads marked live</span>
        <button className="link" onClick={() => choose("Needs action")}>
          {actionCount} {actionCount === 1 ? "unit needs" : "units need"} action
        </button>
        {filter !== "All units" ? (
          <button className="link" onClick={() => choose("All units")}>
            See all {all.length} {all.length === 1 ? "unit" : "units"}
          </button>
        ) : (
          queueCount < all.length && (
            <button className="link" onClick={() => choose("Open & exceptions")}>
              Back to queue ({queueCount})
            </button>
          )
        )}
      </div>
      <div className="marketGrid">
        {!rows.length && (
          <Empty>
            {filter === "Open & exceptions" && !q && all.length > 0 ? (
              <>
                No vacancies or ad exceptions right now.{" "}
                <button className="link" onClick={() => choose("All units")}>
                  See all {all.length} units
                </button>
              </>
            ) : (
              "No matching units"
            )}
          </Empty>
        )}
        {rows.map(({ p, channels }) => {
          const unitAlert = channels.map((c) => alertFor(p, c)).find(Boolean);
          return (
            <section key={p.property_id} className="listing-unit">
              <div className="listing-title">
                <Thumb p={p} />
                <div className="listing-lead">
                  <div className="listing-price">
                    <strong>
                      {p.rent_amount ? money(p.rent_amount) + "/mo" : "Rent unset"}
                    </strong>
                    <span
                      className={
                        "listing-badge" + (unitAlert ? " alert" : !p.occupied ? " open" : "")
                      }
                    >
                      {unitAlert ? `${unitAlert} ad` : status(p)}
                    </span>
                  </div>
                  <b>{p.name}</b>
                </div>
                <button className="secondary" onClick={() => open("Track ad", p)}>
                  <Plus />
                  Track ad
                </button>
              </div>
            {!p.occupied && !p.booked && p.rent_amount > 0 && (
              <Pricing key={p.rent_amount} p={p} />
            )}
            <div className="channel">
              <b>Glen</b>
              <span>
                {live(p)
                  ? ageLabel(p.listed_days)
                  : p.booked
                  ? "Leased"
                  : "Off"}
              </span>
              {!p.rent_amount ? (
                <button
                  className="link"
                  onClick={() => open("Edit property", p)}
                >
                  Set rent
                </button>
              ) : (
                !p.booked && (
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() =>
                      run(
                        "market",
                        { property: p.property_id, available: !live(p) },
                        live(p) ? "Unlisted on Glen" : "Listed on Glen",
                      )
                    }
                  >
                    {live(p) ? "Unlist" : "List on Glen"}
                  </button>
                )
              )}
            </div>
            {channels.map((c) => (
              <div className="channel" key={c.channel}>
                {c.url ? (
                  <a href={c.url} target="_blank" rel="noreferrer">
                    {c.channel} <ArrowUpRight size={13} />
                  </a>
                ) : (
                  <b>{c.channel}</b>
                )}
                <span>
                  {c.status === "Live"
                    ? ageLabel(c.tracked_days, true)
                    : c.status}
                  <small>Checked {date(c.checked)}</small>
                </span>
                <button
                  className="link"
                  onClick={() => open("Update ad", { ...p, ad: c })}
                >
                  {alertFor(p, c) || "Manage"}
                </button>
              </div>
            ))}
            <Disclosure summary="Listing text & unit details" className="listingMore">
              <div className="listingMoreActions">
                <button
                  aria-label={"Copy listing " + p.name}
                  className="secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(listing(p));
                      toast("Listing copied");
                    } catch {
                      open("Listing text", { text: listing(p) });
                    }
                  }}
                >
                  <Copy />
                  Copy listing text
                </button>
                <button
                  className="secondary"
                  onClick={() => open("Edit property", p)}
                >
                  Edit listing
                </button>
              </div>
            </Disclosure>
          </section>
        );
        })}
      </div>
      {!complex && (
        <Disclosure summary="Partner inventory feed" className="feed">
          <p>
            Connect your own integration using GET {location.origin}
            /api/inventory with a bearer key. It includes all tracked external
            channels except drafts. Live ads for unbooked units include current
            listing content. Booked, paused and removed ads request withdrawal.
            A receiving partner must process these requests. No direct platform
            connection is enabled by Glen.
          </p>
          {data.distribution.length ? (
            <>
              <small>
                Active since {date(data.distribution[0].created)} · Revocation
                stops future access.
              </small>
              <button className="link" onClick={() => key("DELETE")}>
                Revoke feed key
              </button>
            </>
          ) : (
            <button className="link" onClick={() => key("POST")}>
              Create read-only feed key
            </button>
          )}
          {token && (
            <label>
              Copy this private key now. It appears only once.
              <input
                readOnly
                value={token}
                onFocus={(e) => e.target.select()}
              />
            </label>
          )}
          {message && <p role="alert">{message}</p>}
        </Disclosure>
      )}
    </>
  );
}

export function ChannelForm({ item: p, run, busy }) {
  const c = p.ad;
  const [platform, set] = useState(c?.channel || providers[0]);
  const prompt = c && alertFor(p, c);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        run(
          "channel",
          {
            property: p.property_id,
            channel: f.custom || platform,
            url: f.url,
            status: f.status,
          },
          "Ad record saved",
        );
      }}
    >
      <b>
        {p.name} · {p.rent_amount ? money(p.rent_amount) + "/mo" : "Rent unset"}
      </b>
      {c ? (
        <h2>{platform}</h2>
      ) : (
        <Field
          label="Platform"
          name="platform"
          value={platform}
          options={providers}
          onChange={(e) => set(e.target.value)}
        />
      )}
      {platform === "Other" && !c && (
        <Field label="Platform name" name="custom" maxLength={50} />
      )}
      <Field
        label="Listing URL (optional)"
        type="url"
        name="url"
        optional
        value={c?.url}
        placeholder="https://…"
      />
      <Field
        label="External status"
        name="status"
        options={["Draft", "Live", "Paused", "Removed"]}
        value={c?.status || "Draft"}
      />
      {prompt && (
        <p role="alert">
          {prompt === "Withdraw"
            ? "This unit is booked. Remove the external ad."
            : "Listing details changed. Update the external ad before confirming."}
        </p>
      )}
      {(c?.url || links[platform]) && (
        <a href={c?.url || links[platform]} target="_blank" rel="noreferrer">
          Open {platform} ↗
        </a>
      )}
      <button className="primary" disabled={busy}>
        {c ? "Confirm status" : "Save ad"}
      </button>
      {["Draft", "Removed"].includes(c?.status) && (
        <button
          type="button"
          className="link"
          onClick={() =>
            run(
              "untrack",
              { property: p.property_id, channel: platform },
              "Tracking stopped",
            )
          }
        >
          Stop tracking
        </button>
      )}
    </form>
  );
}
