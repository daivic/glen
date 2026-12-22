import test from "node:test";
import assert from "node:assert/strict";
import {
  buildApplicationGroups,
  buildRenewalCalendar,
  buildTenantGroups,
  filterLeasesForView,
  isExpiringSoon,
  leaseState,
  matchedContactDetail,
  shouldShowLeaseTag,
} from "./peopleViews.js";

const TODAY = "2026-12-22";

const complexes = [
  { id: "cx-1", building: "Cypress Court", address: "124 Willow Creek Dr", city: "Austin" },
  { id: "cx-2", building: "The Meridian", address: "230 Juniper St", city: "Austin" },
];

const groups = [
  { property_id: "p1", complex_id: "cx-1", building: "Cypress Court", unit: "101" },
  { property_id: "p2", complex_id: "cx-1", building: "Cypress Court", unit: "302" },
  { property_id: "p3", complex_id: "cx-2", building: "The Meridian", unit: "101" },
  { property_id: "p4", complex_id: "cx-2", building: "The Meridian", unit: "202" },
];

const props = [
  { property_id: "p1", name: "Cypress Court · 101", rent_amount: 2850, bedrooms: 2, bathrooms: 2 },
  { property_id: "p2", name: "Cypress Court · 302", rent_amount: 2350, bedrooms: 1, bathrooms: 1 },
  { property_id: "p3", name: "The Meridian · 101", rent_amount: 2700, bedrooms: 2, bathrooms: 2 },
  { property_id: "p4", name: "The Meridian · 202", rent_amount: 2400, bedrooms: 2, bathrooms: 1 },
];

const leases = [
  {
    lease_id: "l-old",
    guest_id: "g1",
    property_id: "p1",
    tenant: "Olivia Chen",
    email: "olivia@example.org",
    start_date: "2025-01-01",
    end_date: "2025-12-31",
    rent_amount: 2700,
  },
  {
    lease_id: "l-active",
    guest_id: "g1",
    property_id: "p1",
    tenant: "Olivia Chen",
    email: "olivia@example.org",
    start_date: "2026-01-01",
    end_date: "2027-01-31",
    rent_amount: 2850,
  },
  {
    lease_id: "l-soon",
    guest_id: "g2",
    property_id: "p2",
    tenant: "Noah Kim",
    email: "noah@example.org",
    start_date: "2026-01-01",
    end_date: "2026-12-31",
    rent_amount: 2350,
  },
  {
    lease_id: "l-m2m",
    guest_id: "g3",
    property_id: "p3",
    tenant: "Chloe Martin",
    email: "chloe@example.org",
    start_date: "2026-01-01",
    end_date: "9999-12-31",
    rent_amount: 2700,
  },
  {
    lease_id: "l-past-other",
    guest_id: "g4",
    property_id: "p4",
    tenant: "Past Resident",
    email: "past@example.org",
    start_date: "2024-01-01",
    end_date: "2024-12-31",
    rent_amount: 2100,
  },
];

test("tenant directory groups by property and deduplicates renewed leases under All", () => {
  const dir = buildTenantGroups({
    leases,
    props,
    groups,
    complexes,
    applications: [],
    businessToday: TODAY,
    filter: "All",
  });

  assert.equal(dir.groups.length, 2);
  assert.equal(dir.groups[0].buildingName, "Cypress Court");
  // Olivia Chen has an expired + active lease in p1; must count once as Active.
  assert.equal(dir.groups[0].items.length, 2);
  assert.equal(dir.groups[0].items[0].lease.lease_id, "l-active");
  assert.equal(dir.groups[0].items[0].state, "Active");
  assert.equal(dir.groups[0].items[1].lease.lease_id, "l-soon");

  // Filtering to a single property drills cleanly into that group.
  const drilled = buildTenantGroups({
    leases,
    props,
    groups,
    complexes,
    applications: [],
    businessToday: TODAY,
    filter: "All",
    propertyKey: "cx-2",
  });
  assert.equal(drilled.groups.length, 1);
  assert.equal(drilled.groups[0].buildingName, "The Meridian");
  assert.equal(drilled.allPropertyOptions.length, 2);
});

test("renewal calendar counts 12-month fixed expiries without counting expired or month-to-month", () => {
  const cal = buildRenewalCalendar({ leases, businessToday: TODAY });

  assert.equal(cal.series.length, 12);
  assert.equal(cal.series[0].key, "2026-12");
  assert.equal(cal.series[0].count, 1);
  assert.equal(cal.series[0].urgent, true);
  assert.equal(cal.series[1].key, "2027-01");
  assert.equal(cal.series[1].count, 1);
  assert.equal(cal.series[1].urgent, false);
  assert.equal(cal.expiringSoonCount, 1);
  assert.equal(cal.inWindowCount, 2);
  assert.equal(cal.monthToMonthCount, 1);
  assert.equal(cal.currentCount, 3);
  assert.equal(cal.expiredCount, 2);
  assert.equal(isExpiringSoon(leases[3], TODAY), false);
  assert.equal(leaseState(leases[0], TODAY), "Expired");
});

test("leases view excludes historical expired leases by default, supports month drill and Expiring deep link", () => {
  const defaultRows = filterLeasesForView({
    leases,
    props,
    groups,
    complexes,
    businessToday: TODAY,
    filter: "All",
  });
  assert.deepEqual(
    defaultRows.map((r) => r.lease.lease_id),
    ["l-soon", "l-active", "l-m2m"],
  );

  const drilledMonth = filterLeasesForView({
    leases,
    props,
    groups,
    complexes,
    businessToday: TODAY,
    filter: "All",
    selectedMonth: "2027-01",
  });
  assert.deepEqual(
    drilledMonth.map((r) => r.lease.lease_id),
    ["l-active"],
  );

  const expiringRows = filterLeasesForView({
    leases,
    props,
    groups,
    complexes,
    businessToday: TODAY,
    filter: "Expiring",
  });
  assert.deepEqual(
    expiringRows.map((r) => r.lease.lease_id),
    ["l-soon"],
  );

  // Explicit Expired filter or searching for a past resident surfaces historical records.
  const expiredRows = filterLeasesForView({
    leases,
    props,
    groups,
    complexes,
    businessToday: TODAY,
    filter: "Expired",
  });
  assert.equal(expiredRows.length, 2);

  const searchedPast = filterLeasesForView({
    leases,
    props,
    groups,
    complexes,
    businessToday: TODAY,
    filter: "All",
    search: "Past Resident",
  });
  assert.deepEqual(
    searchedPast.map((r) => r.lease.lease_id),
    ["l-past-other"],
  );
});

test("applications view groups by unit with pending units first and no redundant items", () => {
  const apps = [
    {
      application_id: "a1",
      property_id: "p4",
      name: "Grace Hall",
      status: "REJECTED",
      submitted_at: "2026-12-20T10:00:00Z",
    },
    {
      application_id: "a2",
      property_id: "p2",
      name: "Sofia Rivera",
      status: "PENDING",
      submitted_at: "2026-12-21T10:00:00Z",
    },
    {
      application_id: "a3",
      property_id: "p2",
      name: "Mia Davis",
      status: "PENDING",
      submitted_at: "2026-12-22T10:00:00Z",
    },
  ];

  const queue = buildApplicationGroups({
    applications: apps,
    props,
    groups,
    complexes,
    filter: "All",
  });

  assert.equal(queue.totalCount, 3);
  assert.equal(queue.groups.length, 2);
  assert.equal(queue.groups[0].title, "Cypress Court · Unit 302");
  assert.equal(queue.groups[0].items.length, 2);
  assert.equal(queue.groups[0].items[0].app.name, "Mia Davis");
  assert.equal(queue.groups[1].title, "The Meridian · Unit 202");
});
test("status tags only show for non-active exceptions and contact details only surface when searched directly", () => {
  assert.equal(shouldShowLeaseTag("Active"), false);
  assert.equal(shouldShowLeaseTag("Upcoming"), true);
  assert.equal(shouldShowLeaseTag("Expired"), true);

  const dir = buildTenantGroups({
    leases,
    props,
    groups,
    complexes,
    applications: [
      {
        guest_id: "g1",
        property_id: "p1",
        personal_info: { phone: "512-555-0199" },
      },
    ],
    businessToday: TODAY,
    filter: "All",
  });
  const olivia = dir.groups[0].items[0];
  assert.equal(matchedContactDetail(olivia, ""), "");
  assert.equal(matchedContactDetail(olivia, "Olivia"), "");
  assert.equal(matchedContactDetail(olivia, "512-555-0199"), "512-555-0199");
  assert.equal(matchedContactDetail(olivia, olivia.lease.email.split("@")[1]), olivia.lease.email);
});
