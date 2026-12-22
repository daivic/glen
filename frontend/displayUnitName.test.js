import test from "node:test";
import assert from "node:assert/strict";
import { formatUnitName } from "./displayUnitName.js";

test("formatUnitName formats numeric and alphanumeric unit suffixes with Unit prefix", () => {
  assert.equal(formatUnitName("Oak Court · 101"), "Oak Court, Unit 101");
  assert.equal(formatUnitName("Oak Terrace · 2B"), "Oak Terrace, Unit 2B");
  assert.equal(formatUnitName("The Meridian · 1A"), "The Meridian, Unit 1A");
  assert.equal(formatUnitName("Maple Fourplex · A"), "Maple Fourplex, Unit A");
  assert.equal(formatUnitName("Cedar Court · A-101"), "Cedar Court, Unit A-101");
  assert.equal(formatUnitName("Cedar Court · 101/102"), "Cedar Court, Unit 101/102");
});

test("formatUnitName preserves explicit unit prefixes and hash markers", () => {
  assert.equal(formatUnitName("Cedar Court · Unit 101"), "Cedar Court, Unit 101");
  assert.equal(formatUnitName("Cedar Court · Apt 3B"), "Cedar Court, Apt 3B");
  assert.equal(formatUnitName("Cedar Court · Suite 4"), "Cedar Court, Suite 4");
  assert.equal(formatUnitName("Cedar Court · #4B"), "Cedar Court, #4B");
  assert.equal(formatUnitName("Cedar Court · Studio"), "Cedar Court, Studio");
});

test("formatUnitName does not prefix alphabetic non-unit metadata suffixes with Unit", () => {
  assert.equal(formatUnitName("Austin Housing · Demo"), "Austin Housing, Demo");
  assert.equal(formatUnitName("Oak · North Wing"), "Oak, North Wing");
  assert.equal(formatUnitName("Cedar · Duplex · Standalone"), "Cedar, Duplex, Standalone");
  assert.equal(formatUnitName("Austin Housing · Section 8"), "Austin Housing, Section 8");
  assert.equal(formatUnitName("Cedar Court · Phase 2"), "Cedar Court, Phase 2");
  assert.equal(formatUnitName("Cedar Court · Main"), "Cedar Court, Main");
});

test("formatUnitName preserves extra segments and handles empty or plain names", () => {
  assert.equal(formatUnitName("Oak Court · 101 · Demo"), "Oak Court, Unit 101, Demo");
  assert.equal(formatUnitName("214 Maple St"), "214 Maple St");
  assert.equal(formatUnitName(""), "");
  assert.equal(formatUnitName("   "), "");
  assert.equal(formatUnitName(null), "");
  assert.equal(formatUnitName(undefined), "");
  assert.equal(formatUnitName("·"), "·");
});
