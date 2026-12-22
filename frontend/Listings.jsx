import React, { useState } from "react";
import { ArrowUpRight, Copy, Download, Plus } from "lucide-react";
import { Field, Thumb, download, money, date, Empty, status } from "./common";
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
const live = (p) => p.is_available && !p.booked;
const alertFor = (p, c) =>
  c.status === "Live" ? (p.booked ? "Withdraw" : c.stale ? "Update" : "") : "";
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
export function Listings({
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
    [filter, choose] = useState("All units"),
    [token, setToken] = useState(""),
    [message, show] = useState("");
  const all = props.map((p) => ({
    p,
    channels: data.channels.filter((c) => c.property_id === p.property_id),
  }));
  const needs = ({ p, channels }) => channels.some((c) => alertFor(p, c));
  const rows = all
    .filter(
      ({ p, channels }) =>
        [p.name, p.city, p.address_line1, ...channels.map((c) => c.channel)]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (filter === "All units" ||
          (filter === "Available" && !p.booked) ||
          (filter === "Needs action" && needs({ p, channels })) ||
          (filter === "Glen live" && live(p))),
    )
    .sort(
      (a, b) =>
        Number(needs(b)) - Number(needs(a)) ||
        Number(a.p.booked) - Number(b.p.booked),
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
      <div className="tools">
        <input
          placeholder="Search units or platforms"
          aria-label="Search listings"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Listings filter"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          {["All units", "Available", "Glen live", "Needs action"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button className="secondary" onClick={() => exportRows(rows)}>
          <Download />
          Export CSV
        </button>
      </div>
      <div className="channel-summary">
        <b>{props.filter(live).length} live on Glen</b>
        <span>
          {data.channels.filter((c) => c.status === "Live").length} external ads
          marked live
        </span>
        <button className="link" onClick={() => choose("Needs action")}>
          {all.filter(needs).length}{" "}
          {all.filter(needs).length === 1 ? "unit needs" : "units need"} action
        </button>
      </div>
      <p className="explain">
        Glen listings update here. For external ads, make changes on the
        platform and record their status below, or connect a feed partner.
      </p>
      {!complex && (
        <details className="feed">
          <summary>Partner inventory feed</summary>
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
        </details>
      )}
      {!rows.length && <Empty>No matching units</Empty>}
      {rows.map(({ p, channels }) => (
        <section key={p.property_id} className="listing-unit">
          <div className="listing-title">
            <Thumb p={p} />
            <button className="grow" onClick={() => open("Edit property", p)}>
              <span>
                <b>{p.name}</b>
                <small>
                  {p.rent_amount ? money(p.rent_amount) + "/mo" : "Rent unset"}{" "}
                  · {status(p)} · Edit listing
                </small>
              </span>
            </button>
            <button
              aria-label={"Copy listing " + p.name}
              className="link"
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
              Copy
            </button>
            <button className="secondary" onClick={() => open("Track ad", p)}>
              <Plus />
              Track ad
            </button>
          </div>
          <div className="channel">
            <b>Glen</b>
            <span>{live(p) ? "Live" : p.booked ? "Leased" : "Off"}</span>
            {!p.rent_amount ? (
              <button className="link" onClick={() => open("Edit property", p)}>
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
                {c.status} · {date(c.checked)}
              </span>
              <button
                className="link"
                onClick={() => open("Update ad", { ...p, ad: c })}
              >
                {alertFor(p, c) || "Manage"}
              </button>
            </div>
          ))}
        </section>
      ))}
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
      <p>
        This saves your tracking record. Confirm the ad on the platform first.
        Connected feed partners can read these instructions.
      </p>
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
