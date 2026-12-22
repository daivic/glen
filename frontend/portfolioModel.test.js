import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPortfolioEntries,
  filterAndSortEntries,
  buildComplexUnits,
  MAX_COMPACT_PROPERTIES,
} from "./portfolioModel.js";

const makeUnit = (id, overrides = {}) => ({
  property_id: id,
  name: `Unit ${id}`,
  address_line1: `100 Main St, Apt ${id}`,
  city: "Austin",
  state: "TX",
  zip_code: "78701",
  occupied: true,
  booked: false,
  is_available: false,
  bedrooms: 2,
  bathrooms: 1,
  rent_amount: 1800,
  images: [],
  ...overrides,
});

test("buildPortfolioEntries picks distinct representative photos across complexes", () => {
  const ctx = {
    selected: "2026-12",
    data: {
      complexes: [
        { id: "c1", building: "Cypress Court", address: "124 Willow Creek Dr", city: "Austin" },
        { id: "c2", building: "The Meridian", address: "810 Congress Ave", city: "Austin" },
      ],
      groups: [
        { property_id: "u1", complex_id: "c1", unit: "101" },
        { property_id: "u2", complex_id: "c1", unit: "102" },
        { property_id: "u3", complex_id: "c2", unit: "201" },
        { property_id: "u4", complex_id: "c2", unit: "202" },
      ],
    },
    props: [
      makeUnit("u1", { images: [{ url: "/1.jpg" }, { url: "/2.jpg" }] }),
      makeUnit("u2", { images: [{ url: "/3.jpg" }] }),
      makeUnit("u3", { images: [{ url: "/1.jpg" }, { url: "/4.jpg" }] }),
      makeUnit("u4", { images: [{ url: "/5.jpg" }] }),
    ],
    charges: [],
    repairs: [],
  };

  const entries = buildPortfolioEntries(ctx);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].heroPhoto, "/1.jpg");
  assert.equal(entries[1].heroPhoto, "/4.jpg");
  assert.notEqual(entries[0].heroPhoto, entries[1].heroPhoto);
});

test("buildPortfolioEntries surfaces only meaningful exceptions and omits zero-noise", () => {
  const ctx = {
    selected: "2026-12",
    data: {
      complexes: [
        { id: "calm", building: "Calm Place", address: "10 Oak St", city: "Austin" },
        { id: "busy", building: "Busy Place", address: "20 Oak St", city: "Austin" },
      ],
      groups: [
        { property_id: "u1", complex_id: "calm", unit: "1A" },
        { property_id: "u2", complex_id: "busy", unit: "1A" },
        { property_id: "u3", complex_id: "busy", unit: "1B" },
      ],
    },
    props: [
      makeUnit("u1", { occupied: true }),
      makeUnit("u2", { occupied: true }),
      makeUnit("u3", { occupied: false, is_available: true }),
    ],
    charges: [
      {
        property_id: "u2",
        payment_type: "Rent",
        payment_date: "2026-12-01",
        resident_due: 1500,
        assistance: 0,
        agency_paid: 0,
      },
    ],
    repairs: [
      { property_id: "u2", status: "Open", priority: "Urgent" },
    ],
  };

  const entries = buildPortfolioEntries(ctx);
  const calm = entries.find((e) => e.id === "calm");
  const busy = entries.find((e) => e.id === "busy");

  assert.deepEqual(calm.exceptions, []);
  assert.equal(busy.exceptions.length, 3);
  assert.deepEqual(
    busy.exceptions.map((e) => e.kind),
    ["urgent", "rent", "vacant"],
  );
  assert(busy.attentionScore > calm.attentionScore);
});

test("filterAndSortEntries bounds compact overview by attention priority and scales with search/sort", () => {
  const complexes = Array.from({ length: 9 }, (_, i) => ({
    id: `c${i}`,
    building: `Building ${String.fromCharCode(65 + i)}`,
    address: `${100 + i} Main St`,
    city: "Austin",
  }));
  const groups = complexes.map((c, i) => ({
    property_id: `u${i}`,
    complex_id: c.id,
    unit: "101",
  }));
  const props = complexes.map((c, i) =>
    makeUnit(`u${i}`, {
      occupied: i !== 7,
      is_available: i === 7,
    }),
  );
  const charges = [
    {
      property_id: "u8",
      payment_type: "Rent",
      payment_date: "2026-12-01",
      resident_due: 2400,
      assistance: 0,
      agency_paid: 0,
    },
  ];
  const entries = buildPortfolioEntries({
    selected: "2026-12",
    data: { complexes, groups },
    props,
    charges,
    repairs: [],
  });

  const compactRes = filterAndSortEntries(entries, {
    compact: true,
    maxCompact: MAX_COMPACT_PROPERTIES,
  });
  assert.equal(compactRes.items.length, MAX_COMPACT_PROPERTIES);
  assert.equal(compactRes.totalCount, 9);
  assert.equal(compactRes.hiddenCount, 3);
  // Building I (u8 with $2400 due) and Building H (u7 vacant) must rank at the top
  assert.equal(compactRes.items[0].id, "c8");
  assert.equal(compactRes.items[1].id, "c7");

  const alpha = filterAndSortEntries(entries, { sort: "name" });
  assert.equal(alpha.items[0].building, "Building A");
  assert.equal(alpha.items[8].building, "Building I");

  const searched = filterAndSortEntries(entries, { query: "building c" });
  assert.equal(searched.items.length, 1);
  assert.equal(searched.items[0].building, "Building C");
});

test("buildComplexUnits computes status counts, accurate scheduledRent without double-counting assistance, and unscheduled occupied units", () => {
  const scoped = {
    selected: "2026-12",
    data: {
      groups: [
        { property_id: "u1", complex_id: "c1", unit: "101" },
        { property_id: "u2", complex_id: "c1", unit: "102" },
        { property_id: "u3", complex_id: "c1", unit: "201" },
        { property_id: "u4", complex_id: "c1", unit: "202" },
      ],
    },
    props: [
      makeUnit("u1", { occupied: true, rent_amount: 1900 }),
      makeUnit("u2", { occupied: true, rent_amount: 0 }),
      makeUnit("u3", { occupied: false, is_available: true, rent_amount: 2100 }),
      makeUnit("u4", { occupied: false, booked: true, rent_amount: 2000 }),
    ],
    leases: [],
    charges: [
      {
        property_id: "u1",
        payment_type: "Rent",
        payment_date: "2026-12-01",
        amount: 1900,
        resident_due: 0,
        assistance: 800,
        agency_paid: 800,
        pending_check: 0,
      },
    ],
    repairs: [{ property_id: "u1", status: "Open", priority: "Normal" }],
  };

  const model = buildComplexUnits(scoped);
  assert.equal(model.total, 4);
  assert.equal(model.occupancyPct, 50);
  assert.equal(model.missingRentCount, 1);
  assert.equal(model.openRepairsCount, 1);
  // amount already includes assistance in payment_balances API; never double-count
  assert.equal(model.scheduledRent, 1900);
  assert.equal(model.scheduledCount, 1);
  // u2 is Occupied with no scheduled rent charge for 2026-12
  assert.equal(model.unscheduledOccupiedCount, 1);
  assert.deepEqual(model.counts, {
    Occupied: 2,
    Vacant: 1,
    Reserved: 1,
    "Off market": 0,
  });
});
