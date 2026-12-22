import test from "node:test";
import assert from "node:assert/strict";
import {
  OTHER_GROUP_ID,
  booksExportScope,
  filterBooksRows,
  getBooksBarOpacity,
  isChartBarSelected,
  summarizeBooksCashFlow,
} from "./booksChart.js";

test("groups entries by data.groups -> complex_id -> data.complexes without splitting unit names", () => {
  const data = {
    complexes: [
      { id: "c1", building: "Oak · North Wing", address: "100 Oak St" },
    ],
    groups: [
      { property_id: "p1", complex_id: "c1", building: "Oak · North Wing", unit: "101" },
      { property_id: "p2", complex_id: "c1", building: "Oak · North Wing", unit: "102" },
    ],
    properties: [
      { property_id: "p1", name: "Oak · North Wing · Unit 101" },
      { property_id: "p2", name: "Completely Different Name · 102" },
      { property_id: "p3", name: "Cedar · Duplex · Standalone", address_line1: "22 Cedar Ave" },
    ],
  };
  const rows = [
    { id: "e1", property_id: "p1", kind: "Rent", amount: 1500 },
    { id: "e2", property_id: "p2", kind: "Expense", amount: -300 },
    { id: "e3", property_id: "p3", kind: "Rent", amount: 2200 },
  ];

  const res = summarizeBooksCashFlow({ rows, data, byComplex: true });
  assert.equal(res.summaryGroups.length, 2);

  const standalone = res.summaryGroups.find((g) => g.id === "unit:p3");
  const complex = res.summaryGroups.find((g) => g.id === "complex:c1");
  assert.ok(standalone);
  assert.ok(complex);
  // Standalone name is NOT split on " · "
  assert.equal(standalone.label, "Cedar · Duplex · Standalone");
  assert.equal(standalone.inflow, 2200);
  assert.equal(standalone.outflow, 0);
  // Complex groups both p1 and p2 by complex_id even when p2 has a different property name
  assert.equal(complex.label, "Oak · North Wing");
  assert.equal(complex.inflow, 1500);
  assert.equal(complex.outflow, 300);
  assert.equal(complex.count, 2);
});

test("duplicate names and matching numeric IDs between complexes and standalone units never collide", () => {
  const data = {
    complexes: [
      { id: "10", building: "The Meridian", address: "10 Main St" },
    ],
    groups: [
      { property_id: "u1", complex_id: "10", building: "The Meridian", unit: "1A" },
    ],
    properties: [
      { property_id: "u1", name: "The Meridian · 1A" },
      // Standalone unit whose property_id equals complex id "10" AND has the exact same name!
      { property_id: "10", name: "The Meridian", address_line1: "99 Pine Rd" },
      // Two standalone units with identical name and no address
      { property_id: "u2", name: "Garden Cottage" },
      { property_id: "u3", name: "Garden Cottage" },
    ],
  };
  const rows = [
    { id: "e1", property_id: "u1", kind: "Rent", amount: 1800 },
    { id: "e2", property_id: "10", kind: "Rent", amount: 1600 },
    { id: "e3", property_id: "u2", kind: "Rent", amount: 900 },
    { id: "e4", property_id: "u3", kind: "Rent", amount: 800 },
  ];

  const res = summarizeBooksCashFlow({ rows, data, byComplex: true });
  assert.equal(res.summaryGroups.length, 4);

  const ids = new Set(res.summaryGroups.map((g) => g.id));
  const labels = new Set(res.summaryGroups.map((g) => g.label));
  assert.equal(ids.size, 4);
  assert.equal(labels.size, 4);

  const meridianComplex = res.summaryGroups.find((g) => g.id === "complex:10");
  const meridianUnit = res.summaryGroups.find((g) => g.id === "unit:10");
  assert.equal(meridianComplex.inflow, 1800);
  assert.equal(meridianUnit.inflow, 1600);
  assert.notEqual(meridianComplex.label, meridianUnit.label);

  const filtered = filterBooksRows({
    rows,
    activeGroup: "unit:10",
    kindFilter: "all",
    otherGroup: res.otherGroup,
    resolveGroup: res.resolveGroup,
  });
  assert.deepEqual(
    filtered.map((r) => r.id),
    ["e2"],
  );
});

test("deposit-only months hide empty series and zero-only months hide chart cleanly", () => {
  const data = {
    complexes: [],
    groups: [],
    properties: [{ property_id: "p1", name: "Maple House" }],
  };

  // Deposit-only inflow
  const depIn = summarizeBooksCashFlow({
    rows: [{ id: "d1", property_id: "p1", kind: "Deposit", amount: 1500 }],
    data,
    byComplex: true,
  });
  assert.equal(depIn.hasInflow, true);
  assert.equal(depIn.hasOutflow, false);
  assert.equal(depIn.hasChartData, true);
  assert.equal(depIn.chartGroups[0].inflow, 1500);
  assert.equal(depIn.chartGroups[0].outflow, 0);

  // Deposit-refund-only outflow
  const depOut = summarizeBooksCashFlow({
    rows: [{ id: "d2", property_id: "p1", kind: "Deposit refund", amount: -750 }],
    data,
    byComplex: true,
  });
  assert.equal(depOut.hasInflow, false);
  assert.equal(depOut.hasOutflow, true);
  assert.equal(depOut.hasChartData, true);
  assert.equal(depOut.chartGroups[0].outflow, 750);

  // Zero-only entries
  const zeroOnly = summarizeBooksCashFlow({
    rows: [{ id: "z1", property_id: "p1", kind: "Other income", amount: 0 }],
    data,
    byComplex: true,
  });
  assert.equal(zeroOnly.hasInflow, false);
  assert.equal(zeroOnly.hasOutflow, false);
  assert.equal(zeroOnly.hasChartData, false);
  assert.equal(zeroOnly.summaryGroups.length, 1);
});

test("bounds chart bars at scale, truncates long labels, and highlights selected bar pair including Other tail", () => {
  const properties = Array.from({ length: 12 }, (_, i) => ({
    property_id: `p${i + 1}`,
    name: `Very Long Property Name Number ${i + 1}`,
  }));
  const rows = properties.map((p, i) => ({
    id: `e${i + 1}`,
    property_id: p.property_id,
    kind: "Rent",
    amount: (12 - i) * 100,
  }));

  const res = summarizeBooksCashFlow({
    rows,
    data: { complexes: [], groups: [], properties },
    byComplex: true,
    maxBars: 6,
    maxLabelLen: 14,
  });

  // All 12 groups remain selectable in dropdown summaryGroups
  assert.equal(res.summaryGroups.length, 12);
  // Chart is bounded to 6 bars (top 5 + Other (7))
  assert.equal(res.chartGroups.length, 6);
  assert.equal(res.otherGroup.id, OTHER_GROUP_ID);
  assert.equal(res.otherGroup.label, "Other (7)");
  assert.equal(res.otherGroup.count, 7);
  assert.equal(res.otherGroup.inflow, 100 + 200 + 300 + 400 + 500 + 600 + 700);

  // Long labels are truncated for axis legibility
  assert.ok(res.chartGroups[0].shortLabel.length <= 14);
  assert.ok(res.chartGroups[0].shortLabel.endsWith("…"));

  // Selecting top bar highlights only it
  assert.equal(getBooksBarOpacity(res.chartGroups[0], "unit:p1"), 1);
  assert.equal(getBooksBarOpacity(res.chartGroups[1], "unit:p1"), 0.28);

  // Selecting a tail property highlights the Other bar
  assert.equal(isChartBarSelected(res.otherGroup, "unit:p12"), true);
  assert.equal(getBooksBarOpacity(res.otherGroup, "unit:p12"), 1);
  assert.equal(getBooksBarOpacity(res.chartGroups[0], "unit:p12"), 0.28);

  // Filtering by OTHER_GROUP_ID returns all 7 tail rows
  const otherRows = filterBooksRows({
    rows,
    activeGroup: OTHER_GROUP_ID,
    kindFilter: "all",
    otherGroup: res.otherGroup,
    resolveGroup: res.resolveGroup,
  });
  assert.equal(otherRows.length, 7);
});

test("booksExportScope labels unit vs month CSV scope clearly", () => {
  const props = [{ property_id: "u1", name: "The Meridian · 101" }];
  const monthScope = booksExportScope({ period: "2026-12", unit: "", props });
  assert.equal(monthScope.buttonText, "Export month CSV");
  assert.match(monthScope.ariaLabel, /all units/i);
  assert.equal(monthScope.filename, "cash-book-2026-12");

  const unitScope = booksExportScope({ period: "2026-12", unit: "u1", props });
  assert.equal(unitScope.buttonText, "Export unit CSV");
  assert.match(unitScope.ariaLabel, /The Meridian · 101/);
  assert.equal(unitScope.filename, "cash-book-2026-12-u1");
});
