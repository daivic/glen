import React, { useState } from "react";
import { Field, Amount } from "./common";
import { PropertyAddressBlock } from "./PropertyStart";

export default function ComplexForm({ open, submit, run, x, existingProperties }) {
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
          onClick={(e) => {
            const els = e.currentTarget.form?.elements;
            open("Add property", {
              ...x,
              ...(els?.address ? { address_line1: els.address.value.trim() } : {}),
              ...(els?.city ? { city: els.city.value.trim() } : {}),
              ...(els?.state ? { state: els.state.value.trim() } : {}),
              ...(els?.zip ? { zip_code: els.zip.value.trim() } : {}),
              single: true,
            });
          }}
        >
          Single unit or home
        </button>
      </div>
      <PropertyAddressBlock
        label="Street address"
        maxLength={210}
        initial={x}
        existingProperties={existingProperties}
        stripUnit
        complex
        open={open}
        onCount={setCount}
      />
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
      <Amount
        label="Monthly asking rent per unit ($)"
        name="rent"
        optional
        placeholder="Set individually later"
      />
    </>,
  );
}
