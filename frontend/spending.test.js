import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSpendingDataset,
  filterDataset,
  buildTimeSeries,
  aggregateBreakdown,
  getAvailableDimensions,
  buildReporterSummary,
  monthBounds,
  defaultDateWindow,
  defaultExplorerRange,
  defaultExplorerMetric,
  filterAllExpenseRecords,
  buildScopeCatalog,
} from "./spending.js";

function fixture() {
  const props = [
    { property_id: "u1", name: "Maple 1A" },
    { property_id: "u2", name: "Maple 2B" },
  ];
  const otherProp = { property_id: "u9", name: "Other Building 9Z" };
  const groups = [
    { property_id: "u1", complex_id: "c1", unit: "1A" },
    { property_id: "u2", complex_id: "c1", unit: "2B" },
    { property_id: "u9", complex_id: "c2", unit: "9Z" },
  ];
  const chart = [
    { code: "5000", name: "Repairs and maintenance", class: "Expense" },
    { code: "5010", name: "Utilities", class: "Expense" },
    { code: "5020", name: "Insurance", class: "Expense" },
  ];
  const vendors = [
    { id: "v1", name: "Apex Plumbing", trade: "Plumbing" },
    { id: "v2", name: "CoolAir HVAC", trade: "HVAC" },
  ];
  const repairs = [
    // Tenant t1 reported 2 plumbing issues on u1 (repeat!) and 1 unpaid HVAC request
    {
      id: "r1",
      property_id: "u1",
      reporter: "t1",
      name: "Maya Chen",
      title: "Kitchen sink leak",
      priority: "Urgent",
      status: "Resolved",
      created: "2026-02-05T14:00:00Z",
    },
    {
      id: "r2",
      property_id: "u1",
      reporter: "t1",
      name: "Maya Chen",
      title: "Bathroom pipe drip",
      priority: "Normal",
      status: "Resolved",
      created: "2026-03-10T09:30:00Z",
    },
    {
      id: "r3",
      property_id: "u1",
      reporter: "t1",
      name: "Maya Chen",
      title: "Thermostat dead",
      priority: "Normal",
      status: "Open",
      created: "2026-03-18T11:00:00Z",
    },
    // Other building repair — must be excluded when scoped to c1
    {
      id: "r9",
      property_id: "u9",
      reporter: "t9",
      name: "Outside Resident",
      title: "Roof leak",
      priority: "Urgent",
      status: "Open",
      created: "2026-03-01T10:00:00Z",
    },
  ];
  const bills = [
    {
      id: "b1",
      vendor_id: "v1",
      property_id: "u1",
      invoice: "INV-101",
      title: "Sink pipe repair",
      amount: 1200.5,
      account: "5000",
      repair_id: "r1",
    },
    {
      id: "b2",
      vendor_id: "v1",
      property_id: "u1",
      invoice: "INV-102",
      title: "Bathroom pipe repair",
      amount: 950.25,
      account: "5000",
      repair_id: "r2",
    },
    {
      id: "b3",
      vendor_id: "v2",
      property_id: "u2",
      invoice: "INV-201",
      title: "Furnace tune-up",
      amount: 600,
      account: "5000",
      repair_id: null, // Owner-ordered, no linked repair/reporter!
    },
    {
      id: "b9",
      vendor_id: "v1",
      property_id: "u9",
      invoice: "INV-999",
      title: "Other building leak",
      amount: 5000,
      account: "5000",
      repair_id: "r9",
    },
  ];
  // Partial payments on b1: e1a ($700.50) + e1b ($500.00) = $1,200.50
  // Reversed expense on u2: e3 ($600) paid, e3rev (-$600) reversed -> net $0
  // Unlinked direct expense on u2: e4 ($320.15) maintenance with no bill/repair
  // Utilities expense on u1: e5 ($180.00, account 5010)
  const expenses = [
    { id: "e1a", property_id: "u1", title: "Sink pipe repair (part 1)", amount: 700.5, incurred: "2026-02-12", account: "5000", bill_id: "b1" },
    { id: "e1b", property_id: "u1", title: "Sink pipe repair (part 2)", amount: 500.0, incurred: "2026-02-20", account: "5000", bill_id: "b1" },
    { id: "e2", property_id: "u1", title: "Bathroom pipe repair", amount: 950.25, incurred: "2026-03-14", account: "5000", bill_id: "b2" },
    { id: "e3", property_id: "u2", title: "Furnace tune-up", amount: 600.0, incurred: "2026-03-02", account: "5000", bill_id: "b3" },
    { id: "e4", property_id: "u2", title: "Lock replacement", amount: 320.15, incurred: "2026-03-15", account: "5000", bill_id: null },
    { id: "e5", property_id: "u1", title: "Water & waste", amount: 180.0, incurred: "2026-03-05", account: "5010", bill_id: null },
    { id: "e9", property_id: "u9", title: "Other building leak", amount: 5000.0, incurred: "2026-03-03", account: "5000", bill_id: "b9" },
  ];
  const book = [
    { id: "j1a", property_id: "u1", expense_id: "e1a", posted: "2026-02-12", kind: "Expense", amount: -700.5, memo: "Sink part 1" },
    { id: "j1b", property_id: "u1", expense_id: "e1b", posted: "2026-02-20", kind: "Expense", amount: -500.0, memo: "Sink part 2" },
    { id: "j2", property_id: "u1", expense_id: "e2", posted: "2026-03-14", kind: "Expense", amount: -950.25, memo: "Pipe repair" },
    { id: "j3", property_id: "u2", expense_id: "e3", posted: "2026-03-02", kind: "Expense", amount: -600.0, memo: "Furnace tune-up" },
    { id: "j3rev", property_id: "u2", expense_id: null, posted: "2026-03-04", kind: "Expense", amount: 600.0, memo: "Reversal of furnace", reversal_of: "j3" },
    { id: "j4", property_id: "u2", expense_id: "e4", posted: "2026-03-15", kind: "Expense", amount: -320.15, memo: "Lock replacement" },
    { id: "j5", property_id: "u1", expense_id: "e5", posted: "2026-03-05", kind: "Expense", amount: -180.0, memo: "Water & waste" },
    { id: "j9", property_id: "u9", expense_id: "e9", posted: "2026-03-03", kind: "Expense", amount: -5000.0, memo: "Other building" },
    // Rent & assistance cash_book rows for t1 on u1
    { id: "jr1", property_id: "u1", payment_id: "p1", posted: "2026-02-01", kind: "Rent", amount: 800.0, memo: "Feb resident rent" },
    { id: "jr2", property_id: "u1", payment_id: "p1", posted: "2026-02-03", kind: "Assistance", amount: 400.0, memo: "Feb Section 8" },
    { id: "jr3", property_id: "u1", payment_id: "p2", posted: "2026-03-01", kind: "Rent", amount: 800.0, memo: "Mar resident rent" },
    { id: "jr3rev", property_id: "u1", payment_id: null, posted: "2026-03-02", kind: "Rent", amount: -200.0, memo: "Mar rent adjustment", reversal_of: "jr3" },
  ];
  const journal = [
    { id: "j1a", property_id: "u1", posted: "2026-02-12", kind: "Expense", memo: "Sink part 1", debit: "5000", credit: "1000", amount: 700.5 },
    { id: "j1b", property_id: "u1", posted: "2026-02-20", kind: "Expense", memo: "Sink part 2", debit: "5000", credit: "1000", amount: 500.0 },
    { id: "j2", property_id: "u1", posted: "2026-03-14", kind: "Expense", memo: "Pipe repair", debit: "5000", credit: "1000", amount: 950.25 },
    { id: "j3", property_id: "u2", posted: "2026-03-02", kind: "Expense", memo: "Furnace tune-up", debit: "5000", credit: "1000", amount: 600.0 },
    { id: "j3rev", property_id: "u2", posted: "2026-03-04", kind: "Expense", memo: "Reversal of furnace", debit: "1000", credit: "5000", amount: 600.0, reversal_of: "j3" },
    { id: "j4", property_id: "u2", posted: "2026-03-15", kind: "Expense", memo: "Lock replacement", debit: "5000", credit: "1000", amount: 320.15 },
    { id: "j5", property_id: "u1", posted: "2026-03-05", kind: "Expense", memo: "Water & waste", debit: "5010", credit: "1000", amount: 180.0 },
    { id: "j9", property_id: "u9", posted: "2026-03-03", kind: "Expense", memo: "Other building", debit: "5000", credit: "1000", amount: 5000.0 },
    // Opening entry — must be ignored
    { id: "jopen", property_id: "u1", posted: "2026-01-01", kind: "Opening", memo: "Opening", debit: "5000", credit: "1000", amount: 9999.0 },
    // Rent & assistance journal rows
    { id: "jr1", property_id: "u1", posted: "2026-02-01", kind: "Rent", memo: "Feb resident rent", debit: "1000", credit: "4000", amount: 800.0 },
    { id: "jr2", property_id: "u1", posted: "2026-02-03", kind: "Assistance", memo: "Feb Section 8", debit: "1000", credit: "4010", amount: 400.0 },
    { id: "jr3", property_id: "u1", posted: "2026-03-01", kind: "Rent", memo: "Mar resident rent", debit: "1000", credit: "4000", amount: 800.0 },
    { id: "jr3rev", property_id: "u1", posted: "2026-03-02", kind: "Rent", memo: "Mar rent adjustment", debit: "4000", credit: "1000", amount: 200.0, reversal_of: "jr3" },
  ];
  const leases = [
    { lease_id: "l1", property_id: "u1", guest_id: "t1", tenant: "Maya Chen", start_date: "2025-09-01", end_date: "2026-08-31", rent_amount: 1200 },
    { lease_id: "l2", property_id: "u2", guest_id: "t2", tenant: "Sam Ortiz", start_date: "2025-09-01", end_date: "2026-08-31", rent_amount: 1400 },
  ];
  const payments = [
    { payment_id: "p1", lease_id: "l1", property_id: "u1", payment_type: "Rent", amount: 1200 },
    { payment_id: "p2", lease_id: "l1", property_id: "u1", payment_type: "Rent", amount: 800 },
  ];
  return { props, otherProp, groups, chart, vendors, repairs, bills, expenses, book, journal, leases, payments };
}

test("scoped property isolation, integer cents, reversals, and partial payments", () => {
  const f = fixture();
  const ds = buildSpendingDataset({ mode: "maintenance", ...f });

  // Only u1 and u2, account 5000, excluding Opening and u9 ($5000) and 5010 ($180)
  const filtered = filterDataset(ds, { startDate: "2026-01-01", endDate: "2026-03-31" });
  // 70050 + 50000 + 95025 + 60000 - 60000 + 32015 = 247090 cents ($2,470.90)
  assert.equal(filtered.totalCents, 247090);
  // Distinct requests: r1, r2, r3 (excludes r9 from other building; partial payments on b1 never duplicate r1)
  assert.equal(filtered.requestCount, 3);
  // Unpaid request r3 stays visible
  assert.equal(filtered.unpaidRequestCount, 1);

  // Expenses mode includes 5010 Utilities (+$180.00 = +18000 cents -> 265090 cents)
  const expDs = buildSpendingDataset({ mode: "expenses", ...f });
  const expFiltered = filterDataset(expDs, { startDate: "2026-01-01", endDate: "2026-03-31" });
  assert.equal(expFiltered.totalCents, 265090);
  const byCat = aggregateBreakdown(expFiltered, { dim: "category", metric: "spend" });
  assert.equal(byCat.slices.length, 2);
  assert.equal(byCat.slices[0].key, "5000");
  assert.equal(byCat.slices[0].cents, 247090);
  assert.equal(byCat.slices[1].key, "5010");
  assert.equal(byCat.slices[1].cents, 18000);
});

test("unknown/unlinked reporter stays in explicit bucket and never guesses current tenant", () => {
  const f = fixture();
  const ds = buildSpendingDataset({ mode: "maintenance", ...f });
  const filtered = filterDataset(ds, { startDate: "2026-01-01", endDate: "2026-03-31" });
  const byReporter = aggregateBreakdown(filtered, { dim: "reporter", metric: "spend" });

  // Unit u2 has active tenant Sam Ortiz (t2), but e4 (Lock replacement) has NO linked repair.
  // It must appear under "No linked reporter", NOT "Sam Ortiz".
  assert.ok(!byReporter.slices.some((s) => s.label === "Sam Ortiz"));
  const unlinked = byReporter.slices.find((s) => s.key === "__unlinked__");
  assert.ok(unlinked);
  assert.equal(unlinked.label, "No linked reporter");
  assert.equal(unlinked.cents, 32015);
});

test("repeat heuristic detects multiple distinct requests/invoices and ignores split partial payments", () => {
  const f = fixture();
  const ds = buildSpendingDataset({ mode: "maintenance", ...f });

  // u1 + Plumbing has 2 distinct repairs (r1 and r2) -> Repeat
  const r1 = ds.requestRecords.find((r) => r.id === "r1");
  const r2 = ds.requestRecords.find((r) => r.id === "r2");
  const r3 = ds.requestRecords.find((r) => r.id === "r3");
  assert.equal(r1.isRepeat, true);
  assert.equal(r2.isRepeat, true);
  assert.equal(r3.isRepeat, false);

  // If there is ONLY b1 with 2 partial payments (e1a + e1b) and no r2, it must NOT be Repeat!
  const singleBillOnly = buildSpendingDataset({
    mode: "maintenance",
    ...f,
    repairs: [f.repairs[0]],
    bills: [f.bills[0]],
    expenses: [f.expenses[0], f.expenses[1]],
    book: [f.book[0], f.book[1]],
    journal: [f.journal[0], f.journal[1]],
  });
  assert.equal(singleBillOnly.spendEntries.length, 2);
  assert.equal(singleBillOnly.spendEntries[0].isRepeat, false);
  assert.equal(singleBillOnly.spendEntries[1].isRepeat, false);
});

test("date filtering and monthly vs daily time series", () => {
  const f = fixture();
  const ds = buildSpendingDataset({ mode: "maintenance", ...f });

  // Zoomed to March 2026 (31 days <= 45 -> daily granularity)
  const [marStart, marEnd] = monthBounds("2026-03");
  const marFiltered = filterDataset(ds, { startDate: marStart, endDate: marEnd });
  // March 5000 spend: j2 (95025) + j3 (60000) - j3rev (60000) + j4 (32015) = 127040 cents
  assert.equal(marFiltered.totalCents, 127040);
  // March requests created: r2 (Mar 10) + r3 (Mar 18) = 2 (r1 was Feb 5)
  assert.equal(marFiltered.requestCount, 2);

  const daily = buildTimeSeries(marFiltered, { startDate: marStart, endDate: marEnd, metric: "spend" });
  assert.equal(daily.granularity, "day");
  assert.equal(daily.points.length, 31);
  const mar14 = daily.points.find((p) => p.iso === "2026-03-14");
  assert.equal(mar14.cents, 95025);

  const monthly = buildTimeSeries(
    filterDataset(ds, { startDate: "2026-01-01", endDate: "2026-03-31" }),
    { startDate: "2026-01-01", endDate: "2026-03-31", metric: "requests" },
  );
  assert.equal(monthly.granularity, "month");
  assert.equal(monthly.points.length, 3);
  assert.equal(monthly.points[1].count, 1); // Feb
  assert.equal(monthly.points[2].count, 2); // Mar
});

test("reporter drilldown compares linked spend vs recorded rent + assistance net of reversals and handles missing rent as null", () => {
  const f = fixture();
  const ds = buildSpendingDataset({ mode: "maintenance", ...f });

  // Maya Chen (t1) in Feb-Mar 2026:
  // Linked maintenance spend: 700.50 + 500.00 + 950.25 = $2,150.75 (215075 cents)
  // Recorded rent + assistance net of reversal: 800 + 400 + 800 - 200 = $1,800.00 (180000 cents)
  const summary = buildReporterSummary({
    reporterId: "t1",
    reporterName: "Maya Chen",
    startDate: "2026-02-01",
    endDate: "2026-03-31",
    dataset: ds,
    ...f,
  });
  assert.equal(summary.requestCount, 3);
  assert.equal(summary.unpaidRequestCount, 1);
  assert.equal(summary.linkedPaidCents, 215075);
  assert.equal(summary.rentCollectedCents, 180000);
  assert.equal(summary.rentStatus, "recorded");
  assert.equal(summary.exceedsRent, true);
  assert.match(summary.prompt, /Review equipment condition|vendor work orders/i);
  assert.match(summary.attributionNote, /not responsibility/i);

  // Missing rent in January (before any rent posted) must return null, NOT 0
  const janSummary = buildReporterSummary({
    reporterId: "t1",
    reporterName: "Maya Chen",
    startDate: "2026-01-01",
    endDate: "2026-01-31",
    dataset: ds,
    ...f,
  });
  assert.equal(janSummary.rentCollectedCents, null);
  assert.equal(janSummary.rentStatus, "no_recorded_rent");
  assert.equal(janSummary.exceedsRent, false);
});

test("maintenance paid later than request reconciles on posted date and never marks paid-outside-range as unpaid", () => {
  const f = fixture();
  // Repair r_late created in Jan 2026, paid in Mar 2026
  const lateRepair = {
    id: "r_late",
    property_id: "u1",
    reporter: "t1",
    name: "Maya Chen",
    title: "Boiler valve",
    priority: "Normal",
    status: "Resolved",
    created: "2026-01-10T10:00:00Z",
  };
  const lateBill = {
    id: "b_late",
    vendor_id: "v2",
    property_id: "u1",
    invoice: "INV-301",
    title: "Boiler valve",
    amount: 450,
    account: "5000",
    repair_id: "r_late",
  };
  const lateExpense = {
    id: "e_late",
    property_id: "u1",
    title: "Boiler valve",
    amount: 450,
    incurred: "2026-03-20",
    account: "5000",
    bill_id: "b_late",
  };
  const lateBook = {
    id: "j_late",
    property_id: "u1",
    expense_id: "e_late",
    posted: "2026-03-20",
    kind: "Expense",
    amount: -450,
    memo: "Boiler valve",
  };
  const lateJournal = {
    id: "j_late",
    property_id: "u1",
    posted: "2026-03-20",
    kind: "Expense",
    memo: "Boiler valve",
    debit: "5000",
    credit: "1000",
    amount: 450,
  };

  const ds = buildSpendingDataset({
    mode: "maintenance",
    ...f,
    repairs: [...f.repairs, lateRepair],
    bills: [...f.bills, lateBill],
    expenses: [...f.expenses, lateExpense],
    book: [...f.book, lateBook],
    journal: [...f.journal, lateJournal],
  });

  // In March window: r_late was created in Jan (not in requests), but its Mar 20 payment IS in spend!
  const mar = filterDataset(ds, { startDate: "2026-03-01", endDate: "2026-03-31" });
  assert.ok(mar.spend.some((s) => s.id === "j_late" && s.cents === 45000));
  assert.ok(!mar.requests.some((r) => r.id === "r_late"));

  // In Jan window: r_late IS in requests with windowPaidCents=0, allTimePaidCents=45000 -> NOT unpaid!
  const jan = filterDataset(ds, { startDate: "2026-01-01", endDate: "2026-01-31" });
  const rLate = jan.requests.find((r) => r.id === "r_late");
  assert.ok(rLate);
  assert.equal(rLate.windowPaidCents, 0);
  assert.equal(rLate.allTimePaidCents, 45000);
  assert.equal(jan.unpaidRequestCount, 0);

  const byService = aggregateBreakdown(jan, { dim: "service", metric: "requests" });
  const hvacSlice = byService.slices.find((s) => s.key === "hvac");
  assert.ok(hvacSlice);
  assert.equal(hvacSlice.cents, 0);
  assert.equal(hvacSlice.allTimePaidCents, 45000);
});

test("status filter applies to both paid spend and request rows, and reporter summary respects active filters", () => {
  const f = fixture();
  const ds = buildSpendingDataset({ mode: "maintenance", ...f });

  // Open filter: only r3 (unpaid Open) matches; resolved paid spend and unlinked spend are excluded
  const openOnly = filterDataset(ds, {
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    statusFilter: "Open",
  });
  assert.equal(openOnly.requestCount, 1);
  assert.equal(openOnly.requests[0].id, "r3");
  assert.equal(openOnly.spend.length, 0);
  assert.equal(openOnly.totalCents, 0);

  // Resolved filter: r1 & r2 and their linked spend (215075 cents), excluding unlinked e4 (32015 cents)
  const resolvedOnly = filterDataset(ds, {
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    statusFilter: "Resolved",
  });
  assert.equal(resolvedOnly.requestCount, 2);
  assert.equal(resolvedOnly.totalCents, 215075);

  // Reporter summary respects repeatFilter, statusFilter, and query
  const repeatSummary = buildReporterSummary({
    reporterId: "t1",
    reporterName: "Maya Chen",
    startDate: "2026-02-01",
    endDate: "2026-03-31",
    repeatFilter: "repeat",
    statusFilter: "Resolved",
    query: "bathroom",
    dataset: ds,
    ...f,
  });
  assert.equal(repeatSummary.requestCount, 1);
  assert.equal(repeatSummary.linkedPaidCents, 95025);
  assert.equal(repeatSummary.rentCollectedCents, 180000);
  assert.equal(repeatSummary.exceedsRent, false);
});

test("negative net reversal months and days stay signed in buildTimeSeries", () => {
  const f = fixture();
  // April has only a -$600 reversal of a prior expense -> net -$600
  const aprilRevBook = {
    id: "j_apr_rev",
    property_id: "u2",
    expense_id: null,
    posted: "2026-04-05",
    kind: "Expense",
    amount: 600.0,
    memo: "Prior period reversal",
    reversal_of: "j4",
  };
  const aprilRevJournal = {
    id: "j_apr_rev",
    property_id: "u2",
    posted: "2026-04-05",
    kind: "Expense",
    memo: "Prior period reversal",
    debit: "1000",
    credit: "5000",
    amount: 600.0,
    reversal_of: "j4",
  };
  const ds = buildSpendingDataset({
    mode: "maintenance",
    ...f,
    book: [...f.book, aprilRevBook],
    journal: [...f.journal, aprilRevJournal],
  });

  const filtered = filterDataset(ds, { startDate: "2026-02-01", endDate: "2026-04-30" });
  const monthly = buildTimeSeries(filtered, {
    startDate: "2026-02-01",
    endDate: "2026-04-30",
    metric: "spend",
  });
  const apr = monthly.points.find((p) => p.key === "2026-04");
  assert.equal(apr.cents, -60000);
  assert.equal(apr.value, -600);
  assert.equal(apr.netValue, -600);

  const daily = buildTimeSeries(
    filterDataset(ds, { startDate: "2026-04-01", endDate: "2026-04-30" }),
    { startDate: "2026-04-01", endDate: "2026-04-30", metric: "spend" },
  );
  const apr5 = daily.points.find((p) => p.iso === "2026-04-05");
  assert.equal(apr5.value, -600);
});

test("defaultExplorerRange and defaultExplorerMetric handle Open handoff and zero-spend demo", () => {
  const f = fixture();
  const { fullRange, defaultRange } = defaultDateWindow("2026-04-15", [
    "2024-06-01",
    "2026-03-18",
  ]);
  assert.equal(fullRange[0], "2024-06-01");

  // Overview go('Maintenance', 'Open') expands to fullRange (even >12m old) and initializes Requests
  const openRange = defaultExplorerRange({
    mode: "maintenance",
    initialFilter: "Open",
    fullRange,
    defaultRange,
  });
  assert.deepEqual(openRange, fullRange);

  const dsWithSpend = buildSpendingDataset({ mode: "maintenance", ...f });
  assert.equal(
    defaultExplorerMetric({
      mode: "maintenance",
      initialFilter: "Open",
      dataset: dsWithSpend,
      initialRange: openRange,
    }),
    "requests",
  );
  assert.equal(
    defaultExplorerMetric({
      mode: "maintenance",
      initialFilter: "All",
      dataset: dsWithSpend,
      initialRange: defaultRange,
    }),
    "spend",
  );

  // Zero posted spend + existing requests defaults to Requests
  const dsNoSpend = buildSpendingDataset({
    mode: "maintenance",
    ...f,
    journal: [],
    book: [],
  });
  assert.equal(
    defaultExplorerMetric({
      mode: "maintenance",
      initialFilter: "All",
      dataset: dsNoSpend,
      initialRange: defaultRange,
    }),
    "requests",
  );
});

test("defaultExplorerRange handles explicit date ranges, historic 12M with leading empty months, business-today cutoff, and YYYY-MM links", () => {
  // Earliest data is 2025-01-10, business today is 2026-04-15
  const { fullRange, defaultRange } = defaultDateWindow("2026-04-15", [
    "2025-01-10",
    "2026-03-18",
  ]);
  assert.deepEqual(fullRange, ["2025-01-10", "2026-04-15"]);

  // YTD handoff capped at businessToday
  assert.deepEqual(
    defaultExplorerRange({
      mode: "expenses",
      initialFilter: "2026-01-01..2026-04-30",
      fullRange,
      defaultRange,
    }),
    ["2026-01-01", "2026-04-15"],
  );

  // Historic 12M ending 2025-06 starts at 2024-07-01 (before defaultDateWindow's 2025-01-10)
  // and must preserve the initial empty months instead of clamping start up to fullRange[0].
  const hist12m = defaultExplorerRange({
    mode: "expenses",
    initialFilter: "2024-07-01..2025-06-30",
    fullRange,
    defaultRange,
  });
  assert.deepEqual(hist12m, ["2024-07-01", "2025-06-30"]);
  const histSeries = buildTimeSeries(
    { spend: [], requests: [] },
    { startDate: hist12m[0], endDate: hist12m[1], metric: "spend" },
  );
  assert.equal(histSeries.points.length, 12);
  assert.equal(histSeries.points[0].key, "2024-07");
  assert.equal(histSeries.points[11].key, "2025-06");

  // Existing YYYY-MM month link for current month caps end at businessToday
  assert.deepEqual(
    defaultExplorerRange({
      mode: "expenses",
      initialFilter: "2026-04",
      fullRange,
      defaultRange,
    }),
    ["2026-04-01", "2026-04-15"],
  );

  // Existing YYYY-MM month link for historic month earlier than earliest data preserves that month
  assert.deepEqual(
    defaultExplorerRange({
      mode: "expenses",
      initialFilter: "2024-09",
      fullRange,
      defaultRange,
    }),
    ["2024-09-01", "2024-09-30"],
  );

  // Invalid or future-only range falls back cleanly to defaultRange
  assert.deepEqual(
    defaultExplorerRange({
      mode: "expenses",
      initialFilter: "2026-05-01..2026-05-31",
      fullRange,
      defaultRange,
    }),
    defaultRange,
  );
  assert.deepEqual(
    defaultExplorerRange({
      mode: "expenses",
      initialFilter: "2026-02-30..2026-03-01",
      fullRange,
      defaultRange,
    }),
    defaultRange,
  );
});

test("filterAllExpenseRecords retains mortgage interest (6000) and non-5xxx records with all-dates and search", () => {
  const f = fixture();
  const expensesWithMortgage = [
    ...f.expenses,
    {
      id: "e_mort",
      property_id: "u1",
      title: "Monthly mortgage interest",
      amount: 1425.5,
      incurred: "2024-11-01",
      account: "6000",
      bill_id: null,
    },
  ];
  const chartWithMortgage = [
    ...f.chart,
    { code: "6000", name: "Mortgage interest", class: "Expense" },
  ];

  // All dates includes 2024 mortgage interest and excludes u9 outside scope
  const all = filterAllExpenseRecords({
    expenses: expensesWithMortgage,
    props: f.props,
    chart: chartWithMortgage,
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    allDates: true,
  });
  assert.ok(all.some((r) => r.id === "e_mort" && !r.isOperating && r.accountCode === "6000"));
  assert.ok(!all.some((r) => r.id === "e9"));

  // Selected range narrows by incurred date
  const inRange = filterAllExpenseRecords({
    expenses: expensesWithMortgage,
    props: f.props,
    chart: chartWithMortgage,
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    allDates: false,
  });
  assert.ok(!inRange.some((r) => r.id === "e_mort"));

  // Search finds mortgage interest by account name or title
  const searched = filterAllExpenseRecords({
    expenses: expensesWithMortgage,
    props: f.props,
    chart: chartWithMortgage,
    allDates: true,
    query: "mortgage",
  });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, "e_mort");
  assert.equal(searched[0].cents, 142550);
});

test("getAvailableDimensions omits Requested by when no linked people, includes Property across multi-unit buildings, and prefers multi-slice dimensions", () => {
  const f = fixture();
  const multiProps = [
    ...f.props,
    { property_id: "u3", name: "Oak 1A" },
    { property_id: "u4", name: "Oak 2B" },
  ];
  const multiGroups = [
    { property_id: "u1", complex_id: "c1", building: "Maple Court", unit: "1A" },
    { property_id: "u2", complex_id: "c1", building: "Maple Court", unit: "2B" },
    { property_id: "u3", complex_id: "c2", building: "Oak Manor", unit: "1A" },
    { property_id: "u4", complex_id: "c2", building: "Oak Manor", unit: "2B" },
  ];
  const complexes = [
    { id: "c1", building: "Maple Court" },
    { id: "c2", building: "Oak Manor" },
  ];

  // Single-category operating expenses across 4 units in 2 buildings, NO linked reporters
  const singleCatJournal = [
    { id: "sc1", property_id: "u1", posted: "2026-03-01", kind: "Expense", memo: "Property services", debit: "5090", credit: "1000", amount: 4200 },
    { id: "sc2", property_id: "u2", posted: "2026-03-02", kind: "Expense", memo: "Property services", debit: "5090", credit: "1000", amount: 5100 },
    { id: "sc3", property_id: "u3", posted: "2026-03-03", kind: "Expense", memo: "Property services", debit: "5090", credit: "1000", amount: 3600 },
    { id: "sc4", property_id: "u4", posted: "2026-03-04", kind: "Expense", memo: "Property services", debit: "5090", credit: "1000", amount: 6100 },
  ];
  const ds = buildSpendingDataset({
    mode: "expenses",
    props: multiProps,
    groups: multiGroups,
    complexes,
    journal: singleCatJournal,
    chart: f.chart,
  });
  const win = filterDataset(ds, { startDate: "2026-03-01", endDate: "2026-03-31" });
  const avail = getAvailableDimensions(win, { mode: "expenses", metric: "spend" });
  const keys = avail.dimensions.map((d) => d.key);

  // Requested by omitted (no linked people); single-bucket category & redundant service omitted
  assert.ok(!keys.includes("reporter"));
  assert.ok(!keys.includes("category"));
  assert.ok(!keys.includes("service"));
  // Both Property (2 buildings) and Unit (4 units) are distinct & useful
  assert.deepEqual(keys, ["property", "unit"]);
  assert.equal(avail.defaultDim, "property");

  // Property aggregation & filtering work accurately
  const byProp = aggregateBreakdown(win, { dim: "property", metric: "spend" });
  assert.equal(byProp.slices.length, 2);
  assert.equal(byProp.slices[0].label, "Oak Manor");
  assert.equal(byProp.slices[0].cents, 970000);
  const oakOnly = filterDataset(ds, {
    startDate: "2026-03-01",
    endDate: "2026-03-31",
    sliceFilter: { dim: "property", key: "complex:c2" },
  });
  assert.equal(oakOnly.totalCents, 970000);

  // Scoped to single building -> Property omitted, Unit auto-selected
  const singleBuildingDs = buildSpendingDataset({
    mode: "expenses",
    props: f.props,
    groups: multiGroups.slice(0, 2),
    complexes: [complexes[0]],
    journal: singleCatJournal.slice(0, 2),
    chart: f.chart,
  });
  const sbWin = filterDataset(singleBuildingDs, { startDate: "2026-03-01", endDate: "2026-03-31" });
  const sbAvail = getAvailableDimensions(sbWin, { mode: "expenses", metric: "spend" });
  assert.deepEqual(sbAvail.dimensions.map((d) => d.key), ["unit"]);
  assert.equal(sbAvail.defaultDim, "unit");

  // Maintenance with linked reporter includes "Requested by"
  const maintDs = buildSpendingDataset({ mode: "maintenance", ...f });
  const maintWin = filterDataset(maintDs, { startDate: "2026-01-01", endDate: "2026-03-31" });
  const maintAvail = getAvailableDimensions(maintWin, { mode: "maintenance", metric: "requests" });
  const reqBy = maintAvail.dimensions.find((d) => d.key === "reporter");
  assert.ok(reqBy);
  assert.equal(reqBy.label, "Requested by");
});

test("aggregateBreakdown returns signedRows and maxAbsCents for net credits", () => {
  const f = fixture();
  const creditJournal = [
    ...f.journal,
    { id: "j_cred", property_id: "u2", posted: "2026-03-20", kind: "Expense", memo: "Vendor credit", debit: "1000", credit: "5000", amount: 900.0 },
  ];
  const ds = buildSpendingDataset({ mode: "maintenance", ...f, journal: creditJournal });
  const win = filterDataset(ds, { startDate: "2026-03-01", endDate: "2026-03-31" });
  const bd = aggregateBreakdown(win, { dim: "unit", metric: "spend" });

  assert.equal(bd.slices.length, 1); // u1 positive ($950.25)
  assert.equal(bd.adjustments.length, 1); // u2 net credit (-$579.85)
  assert.equal(bd.signedRows.length, 2);
  assert.equal(bd.signedRows[0].cents, 95025);
  assert.equal(bd.signedRows[1].cents, -57985);
  assert.equal(bd.maxAbsCents, 95025);
});

test("buildScopeCatalog cascades Property -> Unit, respects single-complex scope, and never mixes duplicate unit labels", () => {
  const props = [
    { property_id: "c1-101", name: "Unit 101" },
    { property_id: "c1-102", name: "Unit 102" },
    { property_id: "c2-101", name: "Unit 101" },
    { property_id: "c2-102", name: "Unit 102" },
  ];
  const groups = [
    { property_id: "c1-101", complex_id: "c1", building: "Cypress Court", unit: "101" },
    { property_id: "c1-102", complex_id: "c1", building: "Cypress Court", unit: "102" },
    { property_id: "c2-101", complex_id: "c2", building: "The Meridian", unit: "101" },
    { property_id: "c2-102", complex_id: "c2", building: "The Meridian", unit: "102" },
  ];
  const complexes = [
    { id: "c1", building: "Cypress Court" },
    { id: "c2", building: "The Meridian" },
  ];

  const catalog = buildScopeCatalog({ props, groups, complexes });
  assert.equal(catalog.hasMultipleProperties, true);
  assert.equal(catalog.hasUnitSelector(null), true);
  assert.equal(catalog.hasUnitSelector("complex:c1"), true);
  assert.deepEqual(
    catalog.properties.map((p) => [p.id, p.label]),
    [
      ["complex:c1", "Cypress Court"],
      ["complex:c2", "The Meridian"],
    ],
  );

  // Portfolio-wide unit options disambiguate duplicate "Unit 101" across buildings
  const allUnitOpts = catalog.getUnitOptions(null);
  assert.equal(allUnitOpts.length, 4);
  const allLabels = allUnitOpts.map(([, label]) => label);
  assert.equal(new Set(allLabels).size, 4);
  assert.ok(allLabels.includes("Cypress Court · Unit 101"));
  assert.ok(allLabels.includes("The Meridian · Unit 101"));

  // Cascaded to Cypress Court: only Cypress Court units with clean scoped labels
  assert.deepEqual(catalog.getUnitOptions("complex:c1"), [
    ["c1-101", "Unit 101"],
    ["c1-102", "Unit 102"],
  ]);

  // Single-complex scope omits Property selector and keeps Unit selector
  const singleComplex = buildScopeCatalog({
    props: props.slice(0, 2),
    groups: groups.slice(0, 2),
    complexes: [complexes[0]],
  });
  assert.equal(singleComplex.hasMultipleProperties, false);
  assert.equal(singleComplex.hasUnitSelector(null), true);
  assert.deepEqual(singleComplex.getUnitOptions(null), [
    ["c1-101", "Unit 101"],
    ["c1-102", "Unit 102"],
  ]);

  // Single-unit scope hides both selectors
  const singleUnit = buildScopeCatalog({
    props: [props[0]],
    groups: [groups[0]],
    complexes: [complexes[0]],
  });
  assert.equal(singleUnit.hasMultipleProperties, false);
  assert.equal(singleUnit.hasUnitSelector(null), false);
});

test("cascading Property and Unit scope filters apply to spend, requests, time series, dimensions, all-records, and reporter summary without double-counting reversals", () => {
  const f = fixture();
  const multiProps = [
    ...f.props,
    { property_id: "u3", name: "Unit 1A" },
    { property_id: "u4", name: "Unit 2B" },
  ];
  const multiGroups = [
    { property_id: "u1", complex_id: "c1", building: "Maple Court", unit: "1A" },
    { property_id: "u2", complex_id: "c1", building: "Maple Court", unit: "2B" },
    { property_id: "u3", complex_id: "c2", building: "Oak Manor", unit: "1A" },
    { property_id: "u4", complex_id: "c2", building: "Oak Manor", unit: "2B" },
  ];
  const complexes = [
    { id: "c1", building: "Maple Court" },
    { id: "c2", building: "Oak Manor" },
  ];
  const extraExpenses = [
    ...f.expenses,
    { id: "e_oak1", property_id: "u3", title: "Oak roof", amount: 900, incurred: "2026-03-08", account: "5000", bill_id: null },
    { id: "e_oak_mort", property_id: "u3", title: "Oak mortgage", amount: 1500, incurred: "2026-03-01", account: "6000", bill_id: null },
  ];
  const extraJournal = [
    ...f.journal,
    { id: "j_oak1", property_id: "u3", posted: "2026-03-08", kind: "Expense", memo: "Oak roof", debit: "5000", credit: "1000", amount: 900 },
    { id: "j_oak_rev", property_id: "u3", posted: "2026-03-09", kind: "Expense", memo: "Partial refund", debit: "1000", credit: "5000", amount: 150, reversal_of: "j_oak1" },
  ];
  const extraBook = [
    ...f.book,
    { id: "j_oak1", property_id: "u3", expense_id: "e_oak1", posted: "2026-03-08", kind: "Expense", amount: -900, memo: "Oak roof" },
    { id: "j_oak_rev", property_id: "u3", expense_id: null, posted: "2026-03-09", kind: "Expense", amount: 150, memo: "Partial refund", reversal_of: "j_oak1" },
  ];

  const ds = buildSpendingDataset({
    mode: "expenses",
    ...f,
    props: multiProps,
    groups: multiGroups,
    complexes,
    expenses: extraExpenses,
    journal: extraJournal,
    book: extraBook,
  });

  // Oak Manor scope: $900 - $150 reversal = $750 (75000 cents), never double-counted
  const oakWindow = filterDataset(ds, {
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    propertyId: "complex:c2",
  });
  assert.equal(oakWindow.totalCents, 75000);
  const oakSeries = buildTimeSeries(oakWindow, {
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    metric: "spend",
  });
  assert.equal(oakSeries.points.find((p) => p.key === "2026-03").cents, 75000);

  // Focusing Maple Court removes "property" from available dimensions so breakdown recomputes cleanly
  const mapleWindow = filterDataset(ds, {
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    propertyId: "complex:c1",
  });
  const mapleDims = getAvailableDimensions(mapleWindow, {
    mode: "expenses",
    metric: "spend",
    propertyId: "complex:c1",
  });
  assert.ok(!mapleDims.dimensions.some((d) => d.key === "property"));
  assert.ok(mapleDims.dimensions.some((d) => d.key === "unit"));

  // Focusing unit u1 removes both "property" and "unit" from available dimensions
  const u1Window = filterDataset(ds, {
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    propertyId: "complex:c1",
    unitId: "u1",
  });
  const u1Dims = getAvailableDimensions(u1Window, {
    mode: "expenses",
    metric: "spend",
    propertyId: "complex:c1",
    unitId: "u1",
  });
  assert.ok(!u1Dims.dimensions.some((d) => d.key === "property"));
  assert.ok(!u1Dims.dimensions.some((d) => d.key === "unit"));
  assert.equal(u1Dims.defaultDim, "category");

  // filterAllExpenseRecords respects Property & Unit scope (includes Oak mortgage 6000 under Oak Manor only)
  const oakAll = filterAllExpenseRecords({
    expenses: extraExpenses,
    props: multiProps,
    chart: [...f.chart, { code: "6000", name: "Mortgage interest" }],
    groups: multiGroups,
    complexes,
    propertyId: "complex:c2",
    allDates: true,
  });
  assert.deepEqual(
    oakAll.map((r) => r.id).sort(),
    ["e_oak1", "e_oak_mort"],
  );

  // Reporter summary scoped to u2 (where Maya Chen t1 has no lease/requests) must not leak u1 rent
  const t1OnU2 = buildReporterSummary({
    reporterId: "t1",
    reporterName: "Maya Chen",
    startDate: "2026-02-01",
    endDate: "2026-03-31",
    propertyId: "complex:c1",
    unitId: "u2",
    dataset: ds,
    ...f,
    props: multiProps,
    groups: multiGroups,
    complexes,
  });
  assert.equal(t1OnU2.requestCount, 0);
  assert.equal(t1OnU2.linkedPaidCents, 0);
  assert.equal(t1OnU2.rentCollectedCents, null);
  assert.equal(t1OnU2.rentStatus, "no_lease");
});
