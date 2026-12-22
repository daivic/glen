import React, { useState } from "react";
import { Field, Amount } from "./common";
import PropertyStart from "./PropertyStart";

export default function ComplexForm({ open, submit, run, x }) {
  const [count, setCount] = useState(x.units || ""),
    [labels, setLabels] = useState("");
  const units = labels.trim()
    ? labels.split(",").map((s) => s.trim())
    : undefined;
  return submit("Create complex", (v) => {
    if (units && units.length !== Number(count))
      throw Error("Enter one label per unit, separated by commas.");
    return run(
      "complex",
      {
        building: v.building,
        address: v.address,
        city: v.city,
        state: v.state,
        zip: v.zip,
        rent: v.rent,
        count: Number(count),
        units,
      },
      "Complex created",
    );
  })(
    <>
      <div className="between">
        <h3>Apartment complex</h3>
        <button
          type="button"
          className="link"
          onClick={() => open("Add property", { ...x, single: true })}
        >
          Single unit or home
        </button>
      </div>
      <div className="pair">
        <Field
          label="Complex name"
          name="building"
          value={x.title}
          maxLength={90}
        />
        <Field
          label="Number of units"
          name="count"
          type="number"
          min={1}
          max={300}
          value={count}
          onChange={(e) => setCount(e.target.value)}
        />
      </div>
      <Field
        label="Unit labels (optional)"
        name="labels"
        placeholder={
          +count > 0 ? "Defaults to 1 through " + count : "1A, 1B, 2A, 2B"
        }
        optional
        onChange={(e) => setLabels(e.target.value)}
      />
      {x.source ? (
        <small>{x.source} · Review these details before creating units.</small>
      ) : (
        <PropertyStart open={open} complex onCount={setCount} />
      )}
      <Field
        label="Street address"
        name="address"
        value={x.address_line1}
        maxLength={210}
      />
      <div className="triple">
        <Field label="City" name="city" value={x.city} />
        <Field label="State" name="state" value={x.state} />
        <Field label="ZIP code" name="zip" value={x.zip_code} />
      </div>
      <Amount
        label="Monthly asking rent per unit ($)"
        name="rent"
        optional
        placeholder="Set individually later"
      />
      <small>
        Units start off market. You can edit rent, bedrooms and availability in
        each unit.
      </small>
    </>,
  );
}
