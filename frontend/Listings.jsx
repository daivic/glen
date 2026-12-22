import { externalLiveLabel, inListingsQueue, listingAlert, uniformCheckedDate } from "./owner";
import React, { useEffect, useState } from "react";
import { ArrowUpRight, Copy, Download, Plus } from "lucide-react";
import { Field, Thumb, download, money, date, Empty, status } from "./common";
import { Choice } from "./Choice.jsx";
import "./listings.css";
import { formatUnitName } from "./displayUnitName.js";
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
  if (days == null) return "Live";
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
      " bed, " +
      p.bathrooms +
      " bath" +
      (p.square_footage ? ", " + p.square_footage + " sq ft" : ""),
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
  filter: initial,
  complex,
  props,
  data,
  open,
  run,
  busy,
  toast,
}) {
  const [q, search] = useState(""),
    [filter, choose] = useState(
      initial === "Vacant" ? "Vacant" : "Open & exceptions",
    );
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
  const allChannels = all.flatMap((r) => r.channels);
  const commonChecked = uniformCheckedDate(allChannels);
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
          <Choice
            label="Listings filter"
            value={filter}
            onChange={choose}
            options={[
              "Open & exceptions",
              "All units",
              "Vacant",
              "Available",
              "Glen live",
              "Needs action",
            ].map((k) => [k, k])}
          />
          <button type="button" className="secondary" onClick={() => exportRows(rows)}>
            <Download size={15} />
            Export CSV
          </button>
        </div>
      </div>
      <div className="channel-summary lsSummary">
        <div className="lsSummaryStats">
          <b>{props.filter(live).length} live on Glen</b>
          <span>{externalLiveLabel(externalLive)}</span>
          {commonChecked && (
            <span className="lsCheckedGlobal">
              Ads checked {date(commonChecked)}
            </span>
          )}
        </div>
        <div className="lsSummaryActions">
          {actionCount > 0 && (
            <button type="button" className="link" onClick={() => choose("Needs action")}>
              {actionCount} {actionCount === 1 ? "unit needs" : "units need"} action
            </button>
          )}
          {filter !== "All units" ? (
            <button type="button" className="link" onClick={() => choose("All units")}>
              See all {all.length} {all.length === 1 ? "unit" : "units"}
            </button>
          ) : (
            queueCount < all.length && (
              <button type="button" className="link" onClick={() => choose("Open & exceptions")}>
                Back to queue ({queueCount})
              </button>
            )
          )}
        </div>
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
          const unitTitle =
            complex?.building && p.name.startsWith(complex.building + " · ")
              ? "Unit " + p.name.slice(complex.building.length + 3)
              : formatUnitName(p.name);
          const cardChecked = !commonChecked ? uniformCheckedDate(channels) : null;
          const showPerRowChecked = !commonChecked && !cardChecked;
          return (
            <section
              key={p.property_id}
              className={`listing-unit${unitAlert ? " listing-unit--alert" : ""}`}
            >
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
                  <b>{unitTitle}</b>
                </div>
              </div>
              <div className="lsChannels">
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
                      type="button"
                      className="link"
                      onClick={() => open("Edit property", p)}
                    >
                      Set rent
                    </button>
                  ) : (
                    !p.booked && (
                      <button
                        type="button"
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
                      {showPerRowChecked && c.checked && (
                        <small className="lsRowChecked">Checked {date(c.checked)}</small>
                      )}
                    </span>
                    <button
                      type="button"
                      className="link"
                      onClick={() => open("Update ad", { ...p, ad: c })}
                    >
                      {alertFor(p, c) || "Manage"}
                    </button>
                  </div>
                ))}
              </div>
              <div className="lsCardFoot">
                <div className="lsCardLinks">
                  <button
                    type="button"
                    aria-label={"Copy listing " + formatUnitName(p.name)}
                    className="lsCardLink"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(listing(p));
                        toast("Listing copied");
                      } catch {
                        open("Listing text", { text: listing(p) });
                      }
                    }}
                  >
                    <Copy size={13} />
                    Copy text
                  </button>
                  <button
                    type="button"
                    className="lsCardLink"
                    onClick={() => open("Edit property", p)}
                  >
                    Edit listing
                  </button>
                </div>
                <div className="lsCardMeta">
                  {cardChecked && (
                    <span className="lsCardChecked">Checked {date(cardChecked)}</span>
                  )}
                  <button
                    type="button"
                    className="secondary lsTrackBtn"
                    onClick={() => open("Track ad", p)}
                  >
                    <Plus size={14} />
                    Track ad
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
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
      <div className="between">
        <b>{formatUnitName(p.name)}</b>
        <span>{p.rent_amount ? money(p.rent_amount) + "/mo" : "Rent unset"}</span>
      </div>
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
