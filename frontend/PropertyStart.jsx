import React, { useState } from "react";
import { MapPin, FileUp, ArrowRight } from "lucide-react";
import { api, readFile, money, Parts } from "./common";
import { ThresholdMark } from "./ArchitecturalMotifs";
import "./impressions.css";

export default function PropertyStart({
  open,
  welcome = false,
  complex,
  onCount,
}) {
  const [results, set] = useState([]),
    [address, change] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [focused, setFocused] = useState(false),
    [intent, setIntent] = useState("");
  async function preview(file) {
    wait(true);
    warn("");
    set([]);
    try {
      if (file?.size > 8388608) throw Error("Choose a document under 8 MB.");
      set(
        await api(
          "onboarding",
          file
            ? { kind: "document", document: await readFile(file) }
            : { kind: "address", address },
        ),
      );
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  function apply(e, d) {
    if (welcome) {
      set([]);
      change("");
      open("Add property", {
        title: d.title,
        units: d.units,
        address_line1: d.address,
        city: d.city,
        state: d.state,
        zip_code: d.zip,
        bedrooms: d.beds,
        bathrooms: d.baths,
        rent_amount: d.rent,
        square_footage: d.area,
        is_available: false,
        source: d.source,
      });
      return;
    }
    const form = e.currentTarget.form;
    for (const k of [
      "title",
      "address",
      "city",
      "state",
      "zip",
      "beds",
      "baths",
      "rent",
      "area",
    ]) {
      if (!(complex && k === "rent") && d[k] && form.elements[k])
        form.elements[k].value = d[k];
    }
    if (complex) {
      if (d.title) form.elements.building.value = d.title;
      if (d.units) {
        form.elements.count.value = d.units;
        onCount(d.units);
      }
    } else form.elements.available.checked = false;
    form.elements.address.focus();
    set([]);
    warn(
      complex
        ? "Review the address and unit count. Confirm per-unit rent separately."
        : "Review the filled fields. This unit will stay off market unless you list it.",
    );
  }
  return (
    <div className={"propertyStart" + (welcome ? " propertyStart--welcome" : "")}>
      <div className="propertyStartHead">
        <b>Start with an address</b>
        <ThresholdMark
          compact={!welcome}
          lit={focused || Boolean(address.trim())}
          open={intent === "find"}
          memo={intent === "memo"}
          busy={busy}
          arrived={results.length > 0}
        />
      </div>
      <div className="lookup">
        <input
          aria-label="Search a US address"
          value={address}
          onChange={(e) => change(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (!busy && address) preview();
            }
          }}
          placeholder="Street, city, state and ZIP"
        />
        <button
          type="button"
          className="secondary"
          disabled={busy || !address.trim()}
          onClick={() => preview()}
          onMouseEnter={() => setIntent("find")}
          onMouseLeave={() => setIntent((v) => (v === "find" ? "" : v))}
          onFocus={() => setIntent("find")}
          onBlur={() => setIntent((v) => (v === "find" ? "" : v))}
        >
          <MapPin size={16} /> Find
        </button>
      </div>
      <small>
        Address search uses the U.S. Census geocoder. You can also enter the
        details manually.
      </small>
      <div className="startActions">
        <label
          onMouseEnter={() => setIntent("memo")}
          onMouseLeave={() => setIntent((v) => (v === "memo" ? "" : v))}
          onFocus={() => setIntent("memo")}
          onBlur={() => setIntent((v) => (v === "memo" ? "" : v))}
        >
          <FileUp size={16} /> Read a memorandum
          <input
            aria-label="Property memorandum"
            type="file"
            disabled={busy}
            accept=".pdf,.txt,.jpg,.jpeg,.png"
            onChange={(e) => {
              const f = e.target.files[0];
              if (f) preview(f);
              e.target.value = "";
            }}
          />
        </label>
        <button
          type="button"
          className="link"
          onClick={() => open("Migrate from AppFolio")}
        >
          Migrate from AppFolio <ArrowRight size={15} />
        </button>
      </div>
      <small>
        PDF, photo or text (8 MB max). Parsed on this server without saving the
        file.
      </small>
      {busy && <p role="status">Looking for property details…</p>}
      {error && <p role="status">{error}</p>}
      {results.map((d, i) => (
        <div className="draftResult" key={i}>
          <small>{d.source}</small>
          <b>
            {[d.title, d.address, d.city, d.state, d.zip]
              .filter(Boolean)
              .join(", ") || "Property details"}
          </b>
          <p>
            <Parts
              items={[
                d.units && d.units + " units",
                d.rent && money(+d.rent) + " monthly rent",
                d.asking && money(+d.asking) + " asking price",
                d.noi && money(+d.noi) + " NOI",
                d.beds && d.beds + " bedrooms",
                d.baths && d.baths + " baths",
                d.area && d.area + " sq ft",
              ]}
            />
          </p>
          {d.asking && <small>Asking price and NOI are for review only.</small>}
          <div className="startActions">
            <button
              type="button"
              className="secondary"
              onClick={(e) => apply(e, d)}
            >
              {complex || welcome ? "Fill complex" : "Fill one unit"}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => open("Migrate from AppFolio", { draft: d })}
            >
              Add a rent roll
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
