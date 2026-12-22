import test from "node:test";
import assert from "node:assert/strict";
import { buildCalendarEvents } from "./calendarData.js";

const VALID_KINDS = new Set([
  "rent",
  "payment",
  "lease",
  "application",
  "maintenance",
  "bill",
  "expense",
  "listing",
  "document",
]);

const VALID_TONES = new Set(["urgent", "muted", "positive"]);

const SAFE_READ_ACTIONS = new Set([
  "Property details",
  "Lease details",
  "Application",
  "Payment details",
  "Request details",
  "Bill details",
  "Expense",
]);

function assertContract(events) {
  assert.ok(Array.isArray(events), "events must be an array");
  const ids = new Set();
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    assert.equal(typeof e.id, "string", "id must be string");
    assert.ok(e.id.length > 0, "id must be non-empty");
    assert.ok(!ids.has(e.id), `duplicate event id: ${e.id}`);
    ids.add(e.id);

    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/, `invalid date: ${e.date}`);
    assert.notEqual(e.date, "9999-12-31", "must never emit month-to-month sentinel");
    if (i > 0) {
      assert.ok(
        events[i - 1].date <= e.date,
        `events not sorted: ${events[i - 1].date} > ${e.date}`,
      );
    }

    assert.ok(VALID_KINDS.has(e.kind), `invalid kind: ${e.kind}`);
    assert.equal(typeof e.title, "string", "title must be string");
    assert.ok(e.title.length > 0, "title must be non-empty");
    assert.equal(typeof e.subtitle, "string", "subtitle must be string");

    if ("amount" in e) {
      assert.equal(typeof e.amount, "number", "amount must be number");
      assert.ok(Number.isFinite(e.amount), "amount must be finite");
      assert.notEqual(e.kind, "lease", "lease milestones must not display an amount that looks like money due");
    }
    if ("status" in e) {
      assert.equal(typeof e.status, "string", "status must be string");
      assert.ok(e.status.length > 0, "status must be non-empty when present");
      assert.notEqual(
        e.title.toLowerCase(),
        e.status.toLowerCase(),
        `title and status must not repeat: ${e.title}`,
      );
      if (!["document", "maintenance", "expense"].includes(e.kind)) {
        assert.equal(
          e.title.toLowerCase().includes(e.status.toLowerCase()),
          false,
          `status '${e.status}' repeats title '${e.title}'`,
        );
      }
    }
    if ("tone" in e) {
      assert.ok(VALID_TONES.has(e.tone), `invalid tone: ${e.tone}`);
    }
    if ("action" in e) {
      assert.ok(
        SAFE_READ_ACTIONS.has(e.action.title),
        `unsafe or unknown action title: ${e.action.title}`,
      );
      assert.equal(typeof e.action.item, "object", "action.item must be object");
      assert.ok(e.action.item !== null, "action.item must not be null");
    }
  }
}

function makeFixture() {
  const hostId = "host-1";
  const otherHostId = "host-2";
  const renter1 = "renter-1";
  const renter2 = "renter-2";

  const properties = [
    {
      property_id: "p1",
      host_id: hostId,
      name: "Oak Court · 101",
      rent_amount: 1500,
      is_available: false,
      occupied: true,
      booked: true,
    },
    {
      property_id: "p2",
      host_id: hostId,
      name: "Oak Court · 102",
      rent_amount: 1400,
      is_available: true,
      occupied: false,
      booked: false,
      listed_days: 5,
    },
    {
      property_id: "p3",
      host_id: hostId,
      name: "Maple House",
      rent_amount: 2100,
      is_available: false,
      occupied: true,
      booked: true,
    },
    {
      property_id: "p-other",
      host_id: otherHostId,
      name: "Other Host Villa",
      rent_amount: 3000,
      is_available: true,
      occupied: false,
      booked: false,
      listed_since: "2026-12-01",
    },
  ];

  const complexes = [
    { id: "c1", host_id: hostId, building: "Oak Court" },
    { id: "c2", host_id: hostId, building: "Maple House" },
  ];

  const groups = [
    { property_id: "p1", complex_id: "c1", building: "Oak Court", unit: "101" },
    { property_id: "p2", complex_id: "c1", building: "Oak Court", unit: "102" },
    { property_id: "p3", complex_id: "c2", building: "Maple House", unit: "1" },
  ];

  const leases = [
    {
      lease_id: "l1",
      property_id: "p1",
      host_id: hostId,
      guest_id: renter1,
      tenant: "Alice Park",
      start_date: "2026-01-01",
      end_date: "2027-01-15",
      rent_amount: 1500,
    },
    {
      lease_id: "l2",
      property_id: "p3",
      host_id: hostId,
      guest_id: renter2,
      tenant: "Ben Ortiz",
      start_date: "2025-06-01",
      end_date: "9999-12-31",
      monthly_from: "2026-06-01",
      rent_amount: 2100,
    },
    {
      lease_id: "l-expired",
      property_id: "p2",
      host_id: hostId,
      guest_id: renter2,
      tenant: "Former Tenant",
      start_date: "2025-01-01",
      end_date: "2025-12-31",
      rent_amount: 1300,
    },
    {
      lease_id: "l-other",
      property_id: "p-other",
      host_id: otherHostId,
      guest_id: renter2,
      tenant: "Secret Tenant",
      start_date: "2026-12-25",
      end_date: "2027-12-25",
      rent_amount: 3000,
    },
  ];

  const applications = [
    {
      application_id: "a1",
      property_id: "p2",
      host_id: hostId,
      guest_id: renter1,
      name: "Alice Park",
      status: "PENDING",
      submitted_at: "2026-12-18T16:40:00Z",
      personal_info: { move: "2027-01-10" },
    },
    {
      application_id: "a2",
      property_id: "p2",
      host_id: hostId,
      guest_id: renter2,
      name: "Ben Ortiz",
      status: "REJECTED",
      submitted_at: "2026-12-10T10:00:00Z",
      personal_info: { move: "2027-01-05" },
    },
    {
      application_id: "a-p3",
      property_id: "p3",
      host_id: hostId,
      guest_id: renter2,
      name: "Maple Applicant",
      status: "PENDING",
      submitted_at: "2026-12-17T10:00:00Z",
      personal_info: { move: "2027-01-20" },
    },
    {
      application_id: "a-other",
      property_id: "p-other",
      host_id: otherHostId,
      guest_id: renter2,
      name: "Other Applicant",
      status: "PENDING",
      submitted_at: "2026-12-19T12:00:00Z",
      personal_info: { move: "2027-01-12" },
    },
  ];

  const charges = [
    // Split resident + agency partial payment
    {
      payment_id: "pay-1",
      lease_id: "l1",
      property_id: "p1",
      host_id: hostId,
      guest_id: renter1,
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-01",
      amount: 1500,
      assistance: 1000,
      authority: "County Housing",
      agency_paid: 400,
      pending_check: 600,
      resident_paid: 200,
      resident_due: 300,
      prepaid: 0,
      receipts: [
        {
          id: "rec-res-1",
          posted: "2026-12-03",
          kind: "Rent",
          amount: 200,
          method: "ACH",
          reversed: false,
        },
        {
          id: "rec-ag-1",
          posted: "2026-12-05",
          kind: "Assistance",
          amount: 400,
          method: "Housing assistance",
          reversed: false,
        },
      ],
    },
    // Fully paid charge
    {
      payment_id: "pay-2",
      lease_id: "l2",
      property_id: "p3",
      host_id: hostId,
      guest_id: renter2,
      payment_type: "Rent",
      payment_status: "PAID",
      payment_date: "2026-12-01",
      paid_on: "2026-12-01",
      amount: 2100,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
      resident_paid: 2100,
      resident_due: 0,
      prepaid: 0,
      receipts: [
        {
          id: "rec-2",
          posted: "2026-12-01",
          kind: "Rent",
          amount: 2100,
          method: "ACH",
          reversed: false,
        },
      ],
    },
    // Cancelled charge (must be ignored)
    {
      payment_id: "pay-cancel",
      lease_id: "l1",
      property_id: "p1",
      host_id: hostId,
      guest_id: renter1,
      payment_type: "Rent",
      payment_status: "CANCELLED",
      payment_date: "2026-12-15",
      amount: 1500,
      assistance: 0,
      agency_paid: 0,
      resident_paid: 0,
      resident_due: 1500,
      receipts: [],
    },
    // Other host charge
    {
      payment_id: "pay-other",
      lease_id: "l-other",
      property_id: "p-other",
      host_id: otherHostId,
      guest_id: renter2,
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-01",
      amount: 3000,
      assistance: 0,
      agency_paid: 0,
      resident_paid: 0,
      resident_due: 3000,
      receipts: [],
    },
  ];

  const repairs = [
    {
      id: "rep-1",
      property_id: "p1",
      host_id: hostId,
      reporter: renter1,
      name: "Alice Park",
      title: "Kitchen sink leak",
      priority: "Urgent",
      status: "Open",
      created: "2026-12-20T09:15:00Z",
    },
    {
      id: "rep-2",
      property_id: "p3",
      host_id: hostId,
      reporter: renter2,
      name: "Ben Ortiz",
      title: "Hall light bulb",
      priority: "Low",
      status: "Resolved",
      created: "2026-12-02T11:00:00Z",
      // No resolved_at — must NOT invent a resolved date!
    },
    {
      id: "rep-3",
      property_id: "p1",
      host_id: hostId,
      reporter: renter1,
      name: "Alice Park",
      title: "Heater filter",
      priority: "Normal",
      status: "Resolved",
      created: "2026-12-04T08:00:00Z",
      resolved_at: "2026-12-06T14:00:00Z",
    },
    {
      id: "rep-other",
      property_id: "p-other",
      host_id: otherHostId,
      reporter: renter2,
      name: "Secret Tenant",
      title: "Other host roof",
      priority: "Urgent",
      status: "Open",
      created: "2026-12-21T08:00:00Z",
    },
  ];

  const expenses = [
    {
      id: "exp-1",
      property_id: "p1",
      title: "Plumber visit",
      account: "5000",
      amount: 185.5,
      incurred: "2026-12-12",
    },
    {
      id: "exp-2",
      property_id: "p3",
      title: "Landscaping",
      account: "5020",
      amount: 95,
      incurred: "2026-12-14",
    },
    {
      id: "exp-other",
      property_id: "p-other",
      title: "Other host paint",
      account: "5000",
      amount: 400,
      incurred: "2026-12-15",
    },
  ];

  const bills = [
    {
      id: "bill-1",
      host_id: hostId,
      property_id: "p1",
      vendor: "Apex Plumbing",
      invoice: "INV-101",
      title: "Pipe replacement",
      issued: "2026-12-10",
      due: "2026-12-26",
      amount: 500,
      paid: 200,
      balance: 300,
      status: "Partial",
    },
    {
      id: "bill-paid",
      host_id: hostId,
      property_id: "p3",
      vendor: "Water Co",
      invoice: "INV-102",
      title: "Water utility",
      issued: "2026-12-01",
      due: "2026-12-15",
      amount: 120,
      paid: 120,
      balance: 0,
      status: "Paid",
    },
    {
      id: "bill-void",
      host_id: hostId,
      property_id: "p1",
      vendor: "Duplicate Co",
      invoice: "INV-103",
      title: "Voided",
      issued: "2026-12-01",
      due: "2026-12-24",
      amount: 99,
      paid: 0,
      balance: 0,
      voided: "2026-12-02T00:00:00Z",
      status: "Void",
    },
    {
      id: "bill-other",
      host_id: otherHostId,
      property_id: "p-other",
      vendor: "Other Vendor",
      invoice: "INV-999",
      title: "Secret bill",
      issued: "2026-12-01",
      due: "2026-12-25",
      amount: 888,
      paid: 0,
      balance: 888,
      status: "Approved",
    },
  ];

  const book = [
    {
      id: "bk-1",
      host_id: hostId,
      property_id: "p1",
      payment_id: "pay-1",
      posted: "2026-12-03",
      kind: "Rent",
      amount: 200,
      memo: "ACH",
    },
    {
      id: "bk-2",
      host_id: hostId,
      property_id: "p1",
      expense_id: "exp-1",
      posted: "2026-12-12",
      kind: "Expense",
      amount: -185.5,
      memo: "Plumber visit",
    },
    {
      id: "bk-3",
      host_id: hostId,
      property_id: "p3",
      posted: "2026-12-16",
      kind: "Bank fee",
      amount: -15,
      memo: "Wire fee",
    },
    {
      id: "bk-other",
      host_id: otherHostId,
      property_id: "p-other",
      posted: "2026-12-17",
      kind: "Rent",
      amount: 3000,
      memo: "Secret rent",
    },
  ];

  const channels = [
    {
      property_id: "p1",
      channel: "Zillow",
      status: "Live",
      stale: false,
      checked: "2026-12-21",
    },
    {
      property_id: "p2",
      channel: "Apartments.com",
      status: "Live",
      stale: true,
      checked: "2026-12-20",
    },
    {
      property_id: "p-other",
      channel: "Zillow",
      status: "Live",
      stale: false,
      checked: "2026-12-21",
    },
  ];

  const files = [
    {
      id: "f1",
      owner_id: hostId,
      property_id: "p1",
      name: "Unit 101 Inspection.pdf",
      category: "Inspection",
      created: "2026-12-11T10:00:00Z",
    },
    {
      id: "f-unassigned",
      owner_id: hostId,
      property_id: null,
      name: "Portfolio Tax Summary.pdf",
      category: "Other",
      created: "2026-12-13T10:00:00Z",
    },
    {
      id: "f-p3",
      owner_id: hostId,
      property_id: "p3",
      name: "Maple Lease.pdf",
      category: "Lease",
      created: "2026-12-14T10:00:00Z",
    },
    {
      id: "f-renter1",
      owner_id: renter1,
      property_id: "p1",
      name: "Renter Insurance.pdf",
      category: "Other",
      created: "2026-12-15T10:00:00Z",
    },
    {
      id: "f-renter2",
      owner_id: renter2,
      property_id: "p3",
      name: "Ben Private Receipt.pdf",
      category: "Receipt",
      created: "2026-12-16T10:00:00Z",
    },
  ];

  const chart = [
    { code: "5000", name: "Repairs and maintenance", class: "Expense" },
    { code: "5020", name: "Landscaping", class: "Expense" },
  ];

  const data = {
    me: [{ user_id: hostId, today: "2026-12-22" }],
    properties,
    complexes,
    groups,
    leases,
    applications,
    payments: charges,
    repairs,
    expenses,
    bills,
    book,
    channels,
    files,
    chart,
  };

  const hostProps = properties.filter((p) => p.host_id === hostId);
  const hostCtx = {
    host: true,
    user: hostId,
    me: { user_id: hostId },
    data,
    props: hostProps,
    leases: leases.filter((l) => l.host_id === hostId),
    applications: applications.filter((a) => a.host_id === hostId),
    charges: charges.filter((c) => c.host_id === hostId && c.payment_status !== "CANCELLED"),
    payments: [
      // Derived flat payments array (must NOT cause double counting)
      { ...charges[0], amount: 200, paid_on: "2026-12-03", payer: "Resident" },
      { ...charges[0], amount: 400, paid_on: "2026-12-05", payer: "County Housing" },
      { ...charges[0], amount: 300, paid_on: null, payer: "Resident" },
      { ...charges[0], amount: 600, paid_on: null, payer: "County Housing" },
    ],
    repairs: repairs.filter((r) => r.host_id === hostId),
    expenses: expenses.filter((e) => e.property_id !== "p-other"),
    prop: (x) => properties.find((p) => p.property_id === x.property_id) || {},
  };

  return { hostCtx, data, hostId, otherHostId, renter1, renter2, properties };
}

test("host Overview focuses on operational unpaid rent dues, lease milestones, requested move-ins, open bills/repairs with no record dump", () => {
  const { hostCtx } = makeFixture();
  const events = buildCalendarEvents(hostCtx, "Overview", "2026-12-22");
  assertContract(events);

  // Operational unpaid rent due: pay-1 separated into $300 resident overdue + $600 agency check pending (NOT combined $900, NOT pay-2/pay-cancel/pay-other)
  const rentEvents = events.filter((e) => e.kind === "rent");
  assert.equal(rentEvents.length, 2);
  const [resDue, agDue] = rentEvents;
  assert.equal(resDue.id, "due-resident:pay-1");
  assert.equal(resDue.date, "2026-12-01");
  assert.equal(resDue.amount, 300);
  assert.equal(resDue.title, "Resident rent due (balance)");
  assert.equal(resDue.subtitle, "Oak Court, Unit 101, Alice Park");
  assert.equal(resDue.status, "Overdue");
  assert.equal(resDue.tone, "urgent");
  assert.equal(resDue.action.title, "Payment details");
  assert.equal(agDue.id, "due-agency:pay-1");
  assert.equal(agDue.date, "2026-12-01");
  assert.equal(agDue.amount, 600);
  assert.equal(agDue.title, "Agency rent due (balance)");
  assert.equal(agDue.subtitle, "Oak Court, Unit 101, County Housing");
  assert.equal(agDue.status, "Check pending");
  assert.equal("tone" in agDue, false, "pending agency check must never be urgent/overdue");
  assert.equal(agDue.action.title, "Payment details");

  // Lease milestones: l1 end on 2027-01-15 (within 30d -> urgent); NO l2 9999-12-31, NO l-expired, NO past start_date
  const leaseEvents = events.filter((e) => e.kind === "lease");
  assert.equal(leaseEvents.length, 1);
  assert.equal(leaseEvents[0].date, "2027-01-15");
  assert.equal(leaseEvents[0].status, "Expiring");
  assert.equal(leaseEvents[0].tone, "urgent");
  assert.equal(leaseEvents[0].action.title, "Lease details");

  // Application requested move-in: ONLY active a1 (2027-01-10) & a-p3 (2027-01-20), NOT submitted_at, NOT rejected a2, NOT a-other
  const appEvents = events.filter((e) => e.kind === "application");
  assert.deepEqual(
    appEvents.map((e) => [e.id, e.date, e.title]),
    [
      ["app-move:a1", "2027-01-10", "Requested move-in"],
      ["app-move:a-p3", "2027-01-20", "Requested move-in"],
    ],
  );
  assert.equal(appEvents[0].action.title, "Application");

  // Outstanding bills: ONLY bill-1 ($300 balance due 2026-12-26 -> urgent within 7 days)
  const billEvents = events.filter((e) => e.kind === "bill");
  assert.equal(billEvents.length, 1);
  assert.equal(billEvents[0].date, "2026-12-26");
  assert.equal(billEvents[0].amount, 300);
  assert.equal(billEvents[0].tone, "urgent");
  assert.equal(billEvents[0].action.title, "Bill details");

  // Outstanding repairs: ONLY open rep-1 (NOT resolved rep-2/rep-3)
  const maintEvents = events.filter((e) => e.kind === "maintenance");
  assert.equal(maintEvents.length, 1);
  assert.equal(maintEvents[0].date, "2026-12-20");
  assert.equal(maintEvents[0].tone, "urgent");
  assert.equal(maintEvents[0].action.title, "Request details");

  // No record dump: zero expenses, zero documents, zero paid receipts
  assert.equal(events.filter((e) => e.kind === "expense").length, 0);
  assert.equal(events.filter((e) => e.kind === "document").length, 0);
  assert.equal(events.filter((e) => e.kind === "payment").length, 0);
});

test("Payments separates unpaid dues vs dated actual receipts, supports partial & agency/renter split without double counting", () => {
  const { hostCtx } = makeFixture();
  const events = buildCalendarEvents(hostCtx, "Payments", "2026-12-22");
  assertContract(events);

  // For pay-1 ($1500 total):
  // - $300 resident due on 2026-12-01
  // - $600 agency due on 2026-12-01
  // - $200 resident receipt on 2026-12-03
  // - $400 agency receipt on 2026-12-05
  // Sum across pay-1 events MUST equal $1500 exactly (no double counting!)
  const pay1Events = events.filter((e) => e.action?.item?.payment_id === "pay-1");
  assert.equal(pay1Events.length, 4);
  const sumPay1 = pay1Events.reduce((s, e) => s + Math.round(e.amount * 100), 0) / 100;
  assert.equal(sumPay1, 1500);

  const resDue = pay1Events.find((e) => e.id === "due-resident:pay-1");
  assert.equal(resDue.date, "2026-12-01");
  assert.equal(resDue.amount, 300);
  assert.equal(resDue.kind, "rent");
  assert.equal(resDue.tone, "urgent");

  const agDue = pay1Events.find((e) => e.id === "due-agency:pay-1");
  assert.equal(agDue.date, "2026-12-01");
  assert.equal(agDue.amount, 600);
  assert.equal(agDue.status, "Check pending");
  assert.match(agDue.subtitle, /County Housing/);
  assert.equal("tone" in agDue, false, "pending agency check must never be urgent/overdue");
  assert.doesNotMatch(agDue.subtitle, /Alice Park/);

  const resRec = pay1Events.find((e) => e.id === "payment-receipt:pay-1:rec-res-1");
  assert.equal(resRec.date, "2026-12-03");
  assert.equal(resRec.amount, 200);
  assert.equal(resRec.kind, "payment");
  assert.equal(resRec.status, "Partial");
  assert.equal(resRec.tone, "positive");

  const agRec = pay1Events.find((e) => e.id === "payment-receipt:pay-1:rec-ag-1");
  assert.equal(agRec.date, "2026-12-05");
  assert.equal(agRec.amount, 400);
  assert.equal(agRec.kind, "payment");
  assert.equal(agRec.status, "Partial");

  // For fully paid pay-2 ($2100): ONLY 1 receipt on 2026-12-01, NO due event, NO legacy paid_on duplicate
  const pay2Events = events.filter((e) => e.action?.item?.payment_id === "pay-2");
  assert.equal(pay2Events.length, 1);
  assert.equal(pay2Events[0].kind, "payment");
  assert.equal(pay2Events[0].amount, 2100);
  assert.equal(pay2Events[0].status, "Paid");
});

test("Books combines unpaid bills due and cash posted entries with safe linked actions", () => {
  const { hostCtx } = makeFixture();
  const events = buildCalendarEvents(hostCtx, "Books", "2026-12-22");
  assertContract(events);

  const bills = events.filter((e) => e.kind === "bill");
  assert.equal(bills.length, 1);
  assert.equal(bills[0].id, "bill-due:bill-1");
  assert.equal(bills[0].amount, 300);

  const bk1 = events.find((e) => e.id === "book-posted:bk-1");
  assert.equal(bk1.kind, "payment");
  assert.equal(bk1.amount, 200);
  assert.equal(bk1.action.title, "Payment details");
  assert.equal(bk1.action.item.payment_id, "pay-1");

  const bk2 = events.find((e) => e.id === "book-posted:bk-2");
  assert.equal(bk2.kind, "expense");
  assert.equal(bk2.amount, -185.5);
  assert.equal(bk2.action.title, "Expense");
  assert.equal(bk2.action.item.id, "exp-1");

  const bk3 = events.find((e) => e.id === "book-posted:bk-3");
  assert.equal(bk3.kind, "expense");
  assert.equal(bk3.amount, -15);
  assert.equal("action" in bk3, false, "unlinked cash book entry must not invent an action");

  // Other host book/bill entries never leak
  assert.equal(events.some((e) => /bk-other|bill-other/.test(e.id)), false);
});

test("Applications, Leases, Tenants, Maintenance, Expenses, Listings, Documents preserve exact event semantics", () => {
  const { hostCtx } = makeFixture();

  // Applications: distinguishes submitted vs desired move-in
  const appEvents = buildCalendarEvents(hostCtx, "Applications", "2026-12-22");
  assertContract(appEvents);
  const a1Sub = appEvents.find((e) => e.id === "app-submitted:a1");
  const a1Move = appEvents.find((e) => e.id === "app-move:a1");
  assert.equal(a1Sub.date, "2026-12-18");
  assert.equal(a1Sub.title, "Application submitted");
  assert.equal(a1Move.date, "2027-01-10");
  assert.equal(a1Move.title, "Requested move-in");
  // Rejected application keeps submitted history (muted) but omits requested move-in
  const a2Sub = appEvents.find((e) => e.id === "app-submitted:a2");
  assert.equal(a2Sub.tone, "muted");
  assert.equal(appEvents.some((e) => e.id === "app-move:a2"), false);

  // Leases: month-to-month sentinel 9999-12-31 is never emitted; monthly_from IS emitted
  const leaseEvents = buildCalendarEvents(hostCtx, "Leases", "2026-12-22");
  assertContract(leaseEvents);
  assert.equal(leaseEvents.some((e) => e.id === "lease-end:l2"), false);
  const l2Monthly = leaseEvents.find((e) => e.id === "lease-monthly:l2");
  assert.equal(l2Monthly.date, "2026-06-01");
  assert.equal(l2Monthly.title, "Month-to-month begins");

  // Tenants section
  const tenantEvents = buildCalendarEvents(hostCtx, "Tenants", "2026-12-22");
  assertContract(tenantEvents);
  assert.ok(tenantEvents.some((e) => e.title === "Tenant move-in"));

  // Maintenance: resolved ONLY on real resolved_at date, never invented
  const maintEvents = buildCalendarEvents(hostCtx, "Maintenance", "2026-12-22");
  assertContract(maintEvents);
  assert.equal(maintEvents.some((e) => e.id === "repair-reported:rep-2"), true);
  assert.equal(maintEvents.some((e) => e.id === "repair-resolved:rep-2"), false);
  const rep3Resolved = maintEvents.find((e) => e.id === "repair-resolved:rep-3");
  assert.equal(rep3Resolved.date, "2026-12-06");
  assert.equal(rep3Resolved.tone, "positive");

  // Expenses: incurred dates + account subtitle
  const expEvents = buildCalendarEvents(hostCtx, "Expenses", "2026-12-22");
  assertContract(expEvents);
  assert.equal(expEvents.length, 2);
  assert.equal(expEvents[0].amount, 185.5);
  assert.match(expEvents[0].subtitle, /Repairs and maintenance/);

  // Listings: channel check alerts, real listed_days date, upcoming lease turnover
  const listEvents = buildCalendarEvents(hostCtx, "Listings", "2026-12-22");
  assertContract(listEvents);
  const withdrawAd = listEvents.find((e) => e.id === "listing-check:p1:Zillow");
  assert.equal(withdrawAd.title, "Zillow ad");
  assert.equal(withdrawAd.status, "Withdraw");
  assert.equal(withdrawAd.tone, "urgent");
  assert.equal(withdrawAd.action.title, "Property details");
  const updateAd = listEvents.find((e) => e.id === "listing-check:p2:Apartments.com");
  assert.equal(updateAd.title, "Apartments.com ad");
  assert.equal(updateAd.status, "Update");
  assert.equal(updateAd.tone, "urgent");
  const listedLive = listEvents.find((e) => e.id === "listing-live:p2");
  assert.equal(listedLive.date, "2026-12-17"); // 2026-12-22 - 5 days
  const turnover = listEvents.find((e) => e.id === "listing-turnover:p1:l1");
  assert.equal(turnover.date, "2027-01-15");
  assert.equal(turnover.title, "Lease ends");

  // Documents: private host files incl unassigned, excluding renter-owned files
  const docEvents = buildCalendarEvents(hostCtx, "Documents", "2026-12-22");
  assertContract(docEvents);
  assert.deepEqual(
    docEvents.map((e) => e.id),
    ["document:f1", "document:f-unassigned", "document:f-p3"],
  );
  assert.equal(docEvents.every((e) => !("action" in e)), true);
});

test("scoped complex strictly isolates all arrays incl raw ctx.data.* and rejects non-complex sections", () => {
  const { hostCtx, data } = makeFixture();
  // Intentionally pass UNFILTERED raw ctx.data AND unscoped ctx.props to test strict isolation!
  const complexCtx = {
    ...hostCtx,
    complex: data.complexes[0], // Oak Court (p1, p2 only; p3 Maple House and p-other must NEVER appear)
    props: hostCtx.props, // deliberately includes p3!
  };

  // Non-complex sections must return []
  for (const disallowed of ["Overview", "Tenants", "Applications", "Leases", "Payments", "Books"]) {
    assert.deepEqual(buildCalendarEvents(complexCtx, disallowed, "2026-12-22"), []);
  }

  for (const sec of ["Units", "Rent roll", "Leasing", "Listings", "Maintenance", "Expenses", "Documents"]) {
    const events = buildCalendarEvents(complexCtx, sec, "2026-12-22");
    assertContract(events);
    for (const e of events) {
      assert.doesNotMatch(e.subtitle, /Maple House|Maple Applicant|Other Host|Secret|Landscaping/);
      if (e.action?.item?.property_id) {
        assert.ok(
          ["p1", "p2"].includes(e.action.item.property_id),
          `leaked property ${e.action.item.property_id} in complex ${sec}`,
        );
      }
    }
  }

  // Complex Documents must exclude unassigned host files and other complex files
  const complexDocs = buildCalendarEvents(complexCtx, "Documents", "2026-12-22");
  assert.deepEqual(
    complexDocs.map((e) => e.id),
    ["document:f1"],
  );

  // Complex Units uses "Unit 101" concise unit label
  const unitEvents = buildCalendarEvents(complexCtx, "Units", "2026-12-22");
  assert.ok(unitEvents.some((e) => e.subtitle.startsWith("Unit 101")));

  // Complex Rent roll includes pay-1 (p1) and excludes pay-2 (p3)
  const rollEvents = buildCalendarEvents(complexCtx, "Rent roll", "2026-12-22");
  assert.equal(rollEvents.length, 4);
  assert.ok(rollEvents.every((e) => e.action.item.payment_id === "pay-1"));

  // Complex Leasing combines leases + applications for p1/p2 only
  const leasingEvents = buildCalendarEvents(complexCtx, "Leasing", "2026-12-22");
  assert.ok(leasingEvents.some((e) => e.kind === "lease"));
  assert.ok(leasingEvents.some((e) => e.kind === "application"));
});

test("renter isolation blocks host/complex sections, other users' data, and all agency assistance data", () => {
  const { data, renter1, properties } = makeFixture();
  // Mirror main.jsx where renter ctx.props ONLY has available listings (p2, p-other), NOT leased p1!
  const renterCtx = {
    host: false,
    user: renter1,
    me: { user_id: renter1 },
    data: {
      ...data,
      me: [{ user_id: renter1, today: "2026-12-22" }],
    },
    props: properties.filter((p) => p.is_available && !p.booked),
    // Deliberately pass unfiltered arrays to verify strict renter ownership enforcement
    leases: data.leases,
    applications: data.applications,
    charges: data.payments,
    repairs: data.repairs,
    expenses: data.expenses,
  };

  // Disallowed sections return []
  for (const blocked of [
    "Overview",
    "Listings",
    "Tenants",
    "Books",
    "Expenses",
    "Units",
    "Rent roll",
    "Leasing",
    "Find a home",
  ]) {
    assert.deepEqual(buildCalendarEvents(renterCtx, blocked, "2026-12-22"), []);
  }

  // Even if complex is somehow set on renter, return []
  assert.deepEqual(
    buildCalendarEvents({ ...renterCtx, complex: data.complexes[0] }, "Documents", "2026-12-22"),
    [],
  );

  // Renter Payments: sees ONLY own pay-1 resident due ($300) + resident receipt ($200)
  // NEVER sees County Housing, agency due ($600), agency receipt ($400), or renter2's pay-2!
  const payEvents = buildCalendarEvents(renterCtx, "Payments", "2026-12-22");
  assertContract(payEvents);
  assert.deepEqual(
    payEvents.map((e) => [e.id, e.amount]),
    [
      ["due-resident:pay-1", 300],
      ["payment-receipt:pay-1:rec-res-1", 200],
    ],
  );
  assert.equal(payEvents.some((e) => /Housing|Agency/i.test(e.title + " " + e.subtitle)), false);
  // Property name still resolves from data.properties even though p1 is not in renter ctx.props
  assert.equal(payEvents[0].subtitle, "Oak Court, Unit 101");

  // Renter Leases: only l1
  const leaseEvents = buildCalendarEvents(renterCtx, "Leases", "2026-12-22");
  assertContract(leaseEvents);
  assert.ok(leaseEvents.every((e) => e.action.item.lease_id === "l1"));

  // Renter Applications: only a1
  const appEvents = buildCalendarEvents(renterCtx, "Applications", "2026-12-22");
  assertContract(appEvents);
  assert.ok(appEvents.every((e) => e.action.item.application_id === "a1"));

  // Renter Maintenance: only rep-1 and rep-3 (reported by renter1)
  const maintEvents = buildCalendarEvents(renterCtx, "Maintenance", "2026-12-22");
  assertContract(maintEvents);
  assert.deepEqual(
    maintEvents.map((e) => e.id),
    ["repair-reported:rep-3", "repair-resolved:rep-3", "repair-reported:rep-1"],
  );

  // Renter Documents: only f-renter1 (never host files or renter2's files)
  const docEvents = buildCalendarEvents(renterCtx, "Documents", "2026-12-22");
  assertContract(docEvents);
  assert.deepEqual(
    docEvents.map((e) => e.id),
    ["document:f-renter1"],
  );
});

test("date rollover across year boundaries, leap years, and invalid dates", () => {
  const hostId = "h1";
  const ctx = {
    host: true,
    user: hostId,
    props: [
      {
        property_id: "p1",
        host_id: hostId,
        name: "Unit A",
        rent_amount: 1000,
        is_available: true,
        occupied: false,
        booked: false,
        listed_days: 3,
      },
    ],
    leases: [
      {
        lease_id: "l1",
        property_id: "p1",
        host_id: hostId,
        guest_id: "g1",
        tenant: "Taylor",
        start_date: "2026-01-01",
        end_date: "2027-01-05",
        rent_amount: 1000,
      },
      {
        lease_id: "l-bad",
        property_id: "p1",
        host_id: hostId,
        guest_id: "g2",
        tenant: "Invalid Date",
        start_date: "2026-02-30",
        end_date: "9999-12-31",
        rent_amount: 1000,
      },
    ],
    charges: [
      {
        payment_id: "c1",
        lease_id: "l1",
        property_id: "p1",
        host_id: hostId,
        guest_id: "g1",
        payment_type: "Rent",
        payment_date: "2026-12-31",
        amount: 1000,
        assistance: 0,
        agency_paid: 0,
        resident_paid: 0,
        resident_due: 1000,
        receipts: [],
      },
    ],
    data: {
      bills: [
        {
          id: "b1",
          host_id: hostId,
          property_id: "p1",
          vendor: "Power Co",
          invoice: "P-1",
          title: "Electric",
          due: "2027-01-04",
          amount: 100,
          paid: 0,
          balance: 100,
          status: "Approved",
        },
      ],
    },
  };

  // On 2026-12-31: c1 is Due (not urgent), b1 is within 7 days across year rollover (urgent), l1 ends in 5 days (urgent)
  const dec31 = buildCalendarEvents(ctx, "Overview", "2026-12-31");
  assertContract(dec31);
  assert.equal("status" in dec31.find((e) => e.id === "due-resident:c1"), false);
  assert.equal("tone" in dec31.find((e) => e.id === "due-resident:c1"), false);
  assert.equal(dec31.find((e) => e.id === "bill-due:b1").tone, "urgent");
  assert.equal(dec31.find((e) => e.id === "lease-end:l1").tone, "urgent");
  assert.equal(dec31.some((e) => /l-bad/.test(e.id)), false);

  // Roll over to 2027-01-01: c1 becomes Overdue + urgent
  const jan1 = buildCalendarEvents(ctx, "Overview", "2027-01-01");
  assertContract(jan1);
  assert.equal(jan1.find((e) => e.id === "due-resident:c1").status, "Overdue");
  assert.equal(jan1.find((e) => e.id === "due-resident:c1").tone, "urgent");

  // Leap year lookback: 2028-03-02 minus 2 days = 2028-02-29, minus 3 days = 2028-02-28
  const leapListing = buildCalendarEvents(
    {
      ...ctx,
      props: [{ ...ctx.props[0], listed_days: 2 }],
    },
    "Listings",
    "2028-03-02",
  );
  assertContract(leapListing);
  assert.equal(leapListing.find((e) => e.id === "listing-live:p1").date, "2028-02-29");
});

test("cent correctness eliminates floating-point drift across dues, splits, bills, and books", () => {
  const hostId = "h1";
  const ctx = {
    host: true,
    user: hostId,
    props: [{ property_id: "p1", host_id: hostId, name: "Unit 1" }],
    leases: [
      {
        lease_id: "l1",
        property_id: "p1",
        host_id: hostId,
        guest_id: "g1",
        tenant: "Sam",
        start_date: "2026-01-01",
        end_date: "2026-12-31",
        rent_amount: 1250.33,
      },
    ],
    charges: [
      {
        payment_id: "c-cents",
        lease_id: "l1",
        property_id: "p1",
        host_id: hostId,
        guest_id: "g1",
        payment_type: "Rent",
        payment_date: "2026-12-01",
        amount: 1250.33,
        assistance: 800.22,
        authority: "HUD",
        agency_paid: 500.11, // agency due = 300.11
        resident_paid: 150.01, // resident due = 1250.33 - 800.22 - 150.01 = 300.10
        prepaid: 0,
        receipts: [
          { id: "r1", posted: "2026-12-02", kind: "Rent", amount: 150.01 },
          { id: "r2", posted: "2026-12-03", kind: "Assistance", amount: 500.11 },
        ],
      },
    ],
    data: {
      bills: [
        {
          id: "b-cents",
          host_id: hostId,
          property_id: "p1",
          vendor: "Craftsman",
          invoice: "C-1",
          title: "Repair",
          due: "2026-12-20",
          amount: 899.99,
          paid: 299.33, // balance = 600.66
          status: "Partial",
        },
      ],
    },
  };

  // Overview split dues: 300.10 resident + 300.11 agency = 600.21 (exact, no float drift, no mixed attribution)
  const ov = buildCalendarEvents(ctx, "Overview", "2026-12-22");
  assertContract(ov);
  assert.equal(ov.find((e) => e.id === "due-resident:c-cents").amount, 300.1);
  assert.equal(ov.find((e) => e.id === "due-agency:c-cents").amount, 300.11);
  assert.equal(ov.find((e) => e.id === "bill-due:b-cents").amount, 600.66);

  // Payments split dues & receipts sum to 1250.33 exact
  const pay = buildCalendarEvents(ctx, "Payments", "2026-12-22");
  assertContract(pay);
  assert.equal(pay.find((e) => e.id === "due-resident:c-cents").amount, 300.1);
  assert.equal(pay.find((e) => e.id === "due-agency:c-cents").amount, 300.11);
  assert.equal(pay.find((e) => e.id === "payment-receipt:c-cents:r1").amount, 150.01);
  assert.equal(pay.find((e) => e.id === "payment-receipt:c-cents:r2").amount, 500.11);
});

test("handles missing, null, empty, and unknown section inputs safely", () => {
  assert.deepEqual(buildCalendarEvents(null, "Overview", "2026-12-22"), []);
  assert.deepEqual(buildCalendarEvents(undefined, "Payments", "2026-12-22"), []);
  assert.deepEqual(buildCalendarEvents({}, "Overview", "2026-12-22"), []);
  assert.deepEqual(buildCalendarEvents({ host: true }, "Unknown", "2026-12-22"), []);
  assert.deepEqual(buildCalendarEvents({ host: true, props: [], data: {} }, "Overview"), []);
  assert.deepEqual(buildCalendarEvents({ host: false, data: {} }, "Payments", "bad-date"), []);
});

test("fail-closed isolation: complex ID wins over same building name, unknown complex ID returns empty, missing identity returns empty", () => {
  const { hostCtx, data, hostId, renter1 } = makeFixture();

  // 1. Two complexes sharing the exact same building name "Oak Court": complex.id MUST win!
  const sameNameProp = {
    property_id: "p-dup",
    host_id: hostId,
    name: "Oak Court · 901",
    rent_amount: 1800,
    is_available: true,
    occupied: false,
    booked: false,
    listed_since: "2026-12-10",
  };
  const dupCtx = {
    ...hostCtx,
    complex: { id: "c1", building: "Oak Court" },
    props: [...hostCtx.props, sameNameProp],
    data: {
      ...data,
      groups: [
        ...data.groups,
        { property_id: "p-dup", complex_id: "c1-other", building: "Oak Court", unit: "901" },
      ],
      files: [
        ...data.files,
        { id: "f-dup", owner_id: hostId, property_id: "p-dup", name: "Dup Building Doc.pdf", category: "Other", created: "2026-12-18" },
      ],
    },
  };
  const dupListings = buildCalendarEvents(dupCtx, "Listings", "2026-12-22");
  assertContract(dupListings);
  assert.equal(dupListings.some((e) => e.action?.item?.property_id === "p-dup"), false);
  const dupDocs = buildCalendarEvents(dupCtx, "Documents", "2026-12-22");
  assertContract(dupDocs);
  assert.equal(dupDocs.some((e) => e.id === "document:f-dup"), false);

  // 2. Unknown complex.id MUST fail closed (never fall back to other properties or same building name!)
  const unknownComplexCtx = {
    ...hostCtx,
    complex: { id: "c-nonexistent", building: "Oak Court" },
  };
  for (const sec of ["Units", "Rent roll", "Leasing", "Listings", "Maintenance", "Expenses", "Documents"]) {
    assert.deepEqual(buildCalendarEvents(unknownComplexCtx, sec, "2026-12-22"), []);
  }

  // 3. Missing authenticated identity MUST fail closed for both host and renter (no cross-user fallback!)
  const noAuthHost = {
    ...hostCtx,
    user: undefined,
    me: undefined,
    data: { ...data, me: [] },
  };
  assert.deepEqual(buildCalendarEvents(noAuthHost, "Overview", "2026-12-22"), []);
  assert.deepEqual(buildCalendarEvents(noAuthHost, "Payments", "2026-12-22"), []);

  const noAuthRenter = {
    host: false,
    user: undefined,
    me: undefined,
    data: { ...data, me: [] },
    leases: data.leases,
    applications: data.applications,
    charges: data.payments,
    repairs: data.repairs,
  };
  for (const sec of ["Applications", "Leases", "Payments", "Maintenance", "Documents"]) {
    assert.deepEqual(buildCalendarEvents(noAuthRenter, sec, "2026-12-22"), []);
  }

  // Sanity: renter with valid identity still works
  const authedRenter = { ...noAuthRenter, user: renter1 };
  assert.ok(buildCalendarEvents(authedRenter, "Payments", "2026-12-22").length > 0);
});

test("Overview and Units separate resident overdue vs agency pending check without mixed attribution, double counting, or paid receipts", () => {
  const hostId = "h-meridian";
  const properties = [
    { property_id: "p201", host_id: hostId, name: "The Meridian · 201", rent_amount: 2600 },
    { property_id: "p301", host_id: hostId, name: "The Meridian · 301", rent_amount: 2800 },
  ];
  const groups = [
    { property_id: "p201", complex_id: "c-meridian", building: "The Meridian", unit: "201" },
    { property_id: "p301", complex_id: "c-meridian", building: "The Meridian", unit: "301" },
  ];
  const leases = [
    { lease_id: "l201", property_id: "p201", host_id: hostId, guest_id: "g-ava", tenant: "Ava Wilson", start_date: "2026-01-01", end_date: "2027-06-30" },
    { lease_id: "l301", property_id: "p301", host_id: hostId, guest_id: "g-leo", tenant: "Leo Ellis", start_date: "2026-01-01", end_date: "2027-06-30" },
  ];
  const charges = [
    {
      payment_id: "pay-ava-dec",
      lease_id: "l201",
      property_id: "p201",
      host_id: hostId,
      guest_id: "g-ava",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-01",
      amount: 2600,
      assistance: 1800,
      authority: "Metro Housing",
      agency_paid: 0,
      pending_check: 1800,
      resident_paid: 0,
      resident_due: 800,
      receipts: [],
    },
    {
      payment_id: "pay-leo-dec",
      lease_id: "l301",
      property_id: "p301",
      host_id: hostId,
      guest_id: "g-leo",
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-01",
      amount: 2800,
      assistance: 0,
      agency_paid: 0,
      pending_check: 0,
      resident_paid: 0,
      resident_due: 2800,
      receipts: [],
    },
  ];
  const ctx = {
    host: true,
    user: hostId,
    props: properties,
    leases,
    charges,
    data: { properties, groups, leases, payments: charges },
  };

  for (const [label, runCtx, section] of [
    ["Overview", ctx, "Overview"],
    ["Units", { ...ctx, complex: { id: "c-meridian", building: "The Meridian" } }, "Units"],
  ]) {
    const events = buildCalendarEvents(runCtx, section, "2026-12-22");
    assertContract(events);
    const dec1 = events.filter((e) => e.date === "2026-12-01");
    assert.equal(dec1.length, 3, `${label}: expected 3 separated rent due events on Dec 1`);
    assert.equal(events.some((e) => e.kind === "payment"), false, `${label}: no paid receipts`);

    // Urgent overdue items first (201 Ava $800, 301 Leo $2800), then non-urgent Check pending (201 Metro Housing $1800)
    assert.deepEqual(
      dec1.map((e) => [e.id, e.amount, e.status, e.tone ?? null]),
      [
        ["due-resident:pay-ava-dec", 800, "Overdue", "urgent"],
        ["due-resident:pay-leo-dec", 2800, "Overdue", "urgent"],
        ["due-agency:pay-ava-dec", 1800, "Check pending", null],
      ],
    );
    assert.match(dec1[0].subtitle, /Ava Wilson/);
    assert.doesNotMatch(dec1[0].subtitle, /Metro Housing/);
    assert.match(dec1[2].subtitle, /Metro Housing/);
    assert.doesNotMatch(dec1[2].subtitle, /Ava Wilson/);
  }
});

test("partial pending checks, cents, future rent scheduling, and renter isolation preserve exact sums", () => {
  const hostId = "h-split";
  const renterId = "g-split";
  const properties = [
    { property_id: "p101", host_id: hostId, name: "Elm Court · 101", rent_amount: 1600.55 },
  ];
  const leases = [
    { lease_id: "l101", property_id: "p101", host_id: hostId, guest_id: renterId, tenant: "Zoe Patel", start_date: "2026-01-01", end_date: "2027-12-31" },
  ];
  const charges = [
    // Past-due charge with partial resident payment, partial agency payment, partial pending check, and uncovered agency balance (with cents)
    {
      payment_id: "pay-partial-check",
      lease_id: "l101",
      property_id: "p101",
      host_id: hostId,
      guest_id: renterId,
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2026-12-01",
      amount: 1600.55,
      assistance: 1000.33,
      authority: "County Housing",
      agency_paid: 200.11, // remaining agency due = 800.22
      pending_check: 500.12, // uncovered agency due = 300.10, pending check = 500.12
      resident_paid: 100.02, // remaining resident due = 500.20
      resident_due: 500.2,
      receipts: [
        { id: "r-res", posted: "2026-12-02", kind: "Rent", amount: 100.02 },
        { id: "r-ag", posted: "2026-12-03", kind: "Assistance", amount: 200.11 },
      ],
    },
    // Future rent with NO pending check: must be Scheduled (never Pending), grouped resident before agency
    {
      payment_id: "pay-future-open",
      lease_id: "l101",
      property_id: "p101",
      host_id: hostId,
      guest_id: renterId,
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2027-01-01",
      amount: 1600,
      assistance: 1000,
      authority: "County Housing",
      agency_paid: 0,
      pending_check: 0,
      resident_paid: 0,
      resident_due: 600,
      receipts: [],
    },
    // Future rent with a genuine early agency check: check is Check pending, resident is Scheduled
    {
      payment_id: "pay-future-check",
      lease_id: "l101",
      property_id: "p101",
      host_id: hostId,
      guest_id: renterId,
      payment_type: "Rent",
      payment_status: "PENDING",
      payment_date: "2027-02-01",
      amount: 1600,
      assistance: 1000,
      authority: "County Housing",
      agency_paid: 0,
      pending_check: 1000,
      resident_paid: 0,
      resident_due: 600,
      receipts: [],
    },
  ];
  const hostCtx = {
    host: true,
    user: hostId,
    props: properties,
    leases,
    charges,
    data: { properties, leases, payments: charges },
  };

  // Overview: exact split on Dec 1 (resident $500.20 overdue, uncovered agency $300.10 overdue, pending check $500.12 non-urgent)
  const ov = buildCalendarEvents(hostCtx, "Overview", "2026-12-22");
  assertContract(ov);
  const dec1 = ov.filter((e) => e.date === "2026-12-01");
  assert.deepEqual(
    dec1.map((e) => [e.id, e.amount, e.status, e.tone ?? null]),
    [
      ["due-resident:pay-partial-check", 500.2, "Overdue", "urgent"],
      ["due-agency:pay-partial-check", 300.1, "Overdue", "urgent"],
      ["due-agency-check:pay-partial-check", 500.12, "Check pending", null],
    ],
  );

  // Payments total for pay-partial-check MUST equal 1600.55 exact (500.20 + 300.10 + 500.12 + 100.02 + 200.11)
  const pay = buildCalendarEvents(hostCtx, "Payments", "2026-12-22");
  assertContract(pay);
  const partialEvents = pay.filter((e) => e.action?.item?.payment_id === "pay-partial-check");
  const sumCents = partialEvents.reduce((s, e) => s + Math.round(e.amount * 100), 0);
  assert.equal(sumCents, 160055);

  // Jan 1 future rent (no pending check): both Scheduled, resident ordered before agency even though "County Housing" < "Zoe Patel"
  const jan1 = ov.filter((e) => e.date === "2027-01-01");
  assert.deepEqual(
    jan1.map((e) => [e.id, e.amount, e.status, e.tone ?? null]),
    [
      ["due-resident:pay-future-open", 600, "Scheduled", null],
      ["due-agency:pay-future-open", 1000, "Scheduled", null],
    ],
  );

  // Feb 1 future rent (genuine check): resident Scheduled, agency Check pending (never urgent)
  const feb1 = ov.filter((e) => e.date === "2027-02-01");
  assert.deepEqual(
    feb1.map((e) => [e.id, e.amount, e.status, e.tone ?? null]),
    [
      ["due-resident:pay-future-check", 600, "Scheduled", null],
      ["due-agency:pay-future-check", 1000, "Check pending", null],
    ],
  );

  // Renter isolation: renter sees ONLY resident amounts, never agency or pending checks
  const renterPay = buildCalendarEvents(
    { host: false, user: renterId, props: [], leases, charges, data: { properties, leases, payments: charges } },
    "Payments",
    "2026-12-22",
  );
  assertContract(renterPay);
  assert.deepEqual(
    renterPay.map((e) => [e.id, e.amount, e.status]),
    [
      ["due-resident:pay-partial-check", 500.2, "Overdue"],
      ["payment-receipt:pay-partial-check:r-res", 100.02, "Partial"],
      ["due-resident:pay-future-open", 600, "Scheduled"],
      ["due-resident:pay-future-check", 600, "Scheduled"],
    ],
  );
  assert.equal(renterPay.some((e) => /Agency|County Housing|Check pending/i.test(`${e.title} ${e.subtitle} ${e.status || ""}`)), false);
});
