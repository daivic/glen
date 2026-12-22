import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMonthSegments,
  buildPaymentSegments,
  buildPerformanceSeries,
  filterPaymentRows,
  filterPerformanceGaps,
  formatAgencyDueText,
  formatAgencyLabel,
  formatPropertyLabel,
  getBarOpacity,
  paidRowAmount,
  paymentRowSegmentDisplay,
  performanceGapDisplay,
  residentShare,
} from "./collectionsChart.js";

test("buildPerformanceSeries preserves null for untracked months vs zero for tracked months", () => {
  const series = buildPerformanceSeries([
    {
      m: "2026-01-01",
      unit_days: 0,
      vacant_days: 0,
      vacancy: null,
      potential: 0,
      collected: 0,
      prepaid: 0,
      resident_due: 0,
      agency_due: 0,
      vacancy_loss: 0,
      pending: 0,
      missing_schedules: 0,
    },
    {
      m: "2026-02-01",
      unit_days: 28,
      vacant_days: 0,
      vacancy: 0,
      potential: 2000,
      collected: 1500,
      prepaid: 200,
      resident_due: 100,
      agency_due: 200,
      vacancy_loss: 0,
      pending: 150,
      missing_schedules: 0,
    },
  ]);

  assert.equal(series[0].tracked, false);
  assert.equal(series[0].vacancy, null);
  assert.equal(series[0].potential, null);
  assert.equal(series[0].collected, null);
  assert.equal(series[0].gap, null);

  assert.equal(series[1].tracked, true);
  assert.equal(series[1].vacancy, 0);
  assert.equal(series[1].potential, 2000);
  assert.equal(series[1].collected, 1500);
  assert.equal(series[1].prepaid, 200);
  // Gap is resident_due + agency_due + vacancy_loss (pending is already inside agency_due)
  assert.equal(series[1].gap, 300);
});

test("buildMonthSegments separates prepaid and keeps pending checks inside agency_due", () => {
  const empty = buildMonthSegments({ m: "2026-01-01", unit_days: 0 });
  assert.equal(empty.tracked, false);
  assert.deepEqual(empty.segments, []);

  const res = buildMonthSegments({
    m: "2026-02-01",
    unit_days: 60,
    potential: 4000,
    collected: 2200,
    prepaid: 300,
    agency_due: 700,
    pending: 400,
    resident_due: 300,
    vacancy_loss: 500,
  });

  assert.equal(res.tracked, true);
  assert.equal(res.totalGap, 1500);
  assert.equal(res.segments.length, 5);
  const byKey = Object.fromEntries(res.segments.map((s) => [s.key, s]));
  assert.equal(byKey.collected.amount, 2200);
  assert.equal(byKey.prepaid.amount, 300);
  assert.equal(byKey.agency_due.amount, 700);
  assert.equal(byKey.agency_due.pending, 400);
  assert.equal(byKey.resident_due.amount, 300);
  assert.equal(byKey.vacancy_loss.amount, 500);
  // Total of segments equals potential (no double-counting of pending or prepaid)
  const sum = res.segments.reduce((n, s) => n + s.amount, 0);
  assert.equal(sum, 4000);
});

test("filterPerformanceGaps filters month gaps by resident_due, agency_due, and vacancy_loss", () => {
  const gaps = [
    {
      m: "2026-02-01",
      property_id: "u1",
      payment_id: "p1",
      resident_due: 250,
      agency_due: 600,
      vacant: 0,
      loss: 0,
    },
    {
      m: "2026-02-01",
      property_id: "u2",
      payment_id: null,
      resident_due: 0,
      agency_due: 0,
      vacant: 15,
      loss: 900,
    },
    {
      m: "2026-01-01",
      property_id: "u3",
      payment_id: "p2",
      resident_due: 400,
      agency_due: 0,
      vacant: 0,
      loss: 0,
    },
  ];

  assert.equal(filterPerformanceGaps(gaps, "2026-02-01", null).length, 2);
  assert.deepEqual(
    filterPerformanceGaps(gaps, "2026-02-01", "resident_due").map((x) => x.property_id),
    ["u1"],
  );
  assert.deepEqual(
    filterPerformanceGaps(gaps, "2026-02-01", "agency_due").map((x) => x.property_id),
    ["u1"],
  );
  assert.deepEqual(
    filterPerformanceGaps(gaps, "2026-02-01", "vacancy_loss").map((x) => x.property_id),
    ["u2"],
  );
});

test("buildPaymentSegments and filterPaymentRows handle normal host and rent aging views", () => {
  const rows = [
    {
      payment_id: "a",
      resident_paid: 1000,
      agency_paid: 500,
      prepaid: 0,
      resident_due: 0,
      assistance: 500,
      pending_check: 0,
    },
    {
      payment_id: "b",
      resident_paid: 200,
      agency_paid: 0,
      prepaid: 150,
      resident_due: 300,
      assistance: 800,
      pending_check: 400,
    },
  ];

  // Non-host returns null so tenant balance tiles stay untouched
  assert.equal(buildPaymentSegments(rows, { host: false, aging: false }), null);

  const normal = buildPaymentSegments(rows, { host: true, aging: false });
  assert.equal(normal.headlineLabel, "Total billed");
  assert.equal(normal.headlineValue, 2950);
  assert.equal(normal.totalValue, 2950);
  const segs = Object.fromEntries(normal.segments.map((s) => [s.key, s]));
  assert.equal(segs.collected.amount, 1700);
  assert.equal(segs.prepaid.amount, 150);
  assert.equal(segs.resident_due.amount, 300);
  assert.equal(segs.agency_due.amount, 800);
  assert.equal(segs.agency_due.pending, 400);

  assert.deepEqual(
    filterPaymentRows(rows, "resident_due").map((r) => r.payment_id),
    ["b"],
  );
  assert.deepEqual(
    filterPaymentRows(rows, "agency_due").map((r) => r.payment_id),
    ["b"],
  );
  assert.deepEqual(
    filterPaymentRows(rows, "collected").map((r) => r.payment_id),
    ["a", "b"],
  );
  assert.deepEqual(
    filterPaymentRows(rows, "prepaid").map((r) => r.payment_id),
    ["b"],
  );

  const aging = buildPaymentSegments(rows, { host: true, aging: true });
  assert.equal(aging.headlineLabel, "Total outstanding");
  assert.equal(aging.headlineValue, 1100);
  assert.deepEqual(
    aging.segments.map((s) => s.key),
    ["resident_due", "agency_due"],
  );
});

test("getBarOpacity dims unselected segments and non-hovered bars cleanly", () => {
  assert.equal(
    getBarOpacity({ isClickable: true, selectedKey: "resident_due", key: "resident_due" }),
    1,
  );
  assert.equal(
    getBarOpacity({ isClickable: true, selectedKey: "resident_due", key: "agency_due" }),
    0.2,
  );
  assert.equal(
    getBarOpacity({ hoveredIndex: 3, index: 3, selectedIndex: 5 }),
    1,
  );
  assert.equal(
    getBarOpacity({ hoveredIndex: 3, index: 5, selectedIndex: 5 }),
    0.72,
  );
  assert.equal(
    getBarOpacity({ hoveredIndex: 3, index: 1, selectedIndex: 5 }),
    0.32,
  );
});

test("performanceGapDisplay scopes right amount and sublabels to selected payer without duplicating amounts", () => {
  const splitGap = {
    payment_id: "p1",
    resident_due: 800,
    agency_due: 1800,
    pending_check: 1800,
  };

  assert.deepEqual(performanceGapDisplay(splitGap, null), {
    amount: 2600,
    showResident: true,
    showAgency: true,
    showSplitAmounts: true,
  });
  assert.deepEqual(performanceGapDisplay(splitGap, "resident_due"), {
    amount: 800,
    showResident: true,
    showAgency: false,
    showSplitAmounts: false,
  });
  assert.deepEqual(performanceGapDisplay(splitGap, "agency_due"), {
    amount: 1800,
    showResident: false,
    showAgency: true,
    showSplitAmounts: false,
  });

  const residentOnly = {
    payment_id: "p2",
    resident_due: 950,
    agency_due: 0,
  };
  assert.deepEqual(performanceGapDisplay(residentOnly, null), {
    amount: 950,
    showResident: true,
    showAgency: false,
    showSplitAmounts: false,
  });

  const vacantGap = {
    payment_id: null,
    vacant: 5,
    loss: 320.5,
  };
  assert.deepEqual(performanceGapDisplay(vacantGap, "vacancy_loss"), {
    amount: 320.5,
    showResident: false,
    showAgency: false,
    showSplitAmounts: false,
  });
});

test("paymentRowSegmentDisplay maps filtered host rows to the selected segment without $0 due or duplicate amounts", () => {
  const paidRow = {
    payment_id: "p1",
    resident_paid: 2850,
    agency_paid: 0,
    prepaid: 0,
    resident_due: 0,
    assistance: 0,
  };
  const splitRow = {
    payment_id: "p2",
    resident_paid: 0,
    agency_paid: 0,
    prepaid: 200,
    resident_due: 800,
    assistance: 1800,
    agency_paid: 0,
    pending_check: 1800,
  };

  assert.equal(paymentRowSegmentDisplay(paidRow, null), null);
  assert.deepEqual(paymentRowSegmentDisplay(paidRow, "collected"), {
    amount: 2850,
    suffix: " collected",
    hidePrepaidInSub: false,
    subAssistanceMode: "full",
  });
  assert.deepEqual(paymentRowSegmentDisplay(splitRow, "resident_due"), {
    amount: 800,
    suffix: " resident due",
    hidePrepaidInSub: false,
    subAssistanceMode: "resident_filtered",
  });
  assert.deepEqual(paymentRowSegmentDisplay(splitRow, "agency_due"), {
    amount: 1800,
    suffix: " agency pending",
    hidePrepaidInSub: false,
    subAssistanceMode: "agency_filtered",
  });
  assert.deepEqual(
    paymentRowSegmentDisplay({ ...splitRow, pending_check: 900 }, "agency_due"),
    {
      amount: 1800,
      suffix: " agency due",
      hidePrepaidInSub: false,
      subAssistanceMode: "agency_filtered",
    },
  );
  assert.deepEqual(
    paymentRowSegmentDisplay({ ...splitRow, pending_check: 0 }, "agency_due"),
    {
      amount: 1800,
      suffix: " agency due",
      hidePrepaidInSub: false,
      subAssistanceMode: "agency_filtered",
    },
  );
  assert.deepEqual(paymentRowSegmentDisplay(splitRow, "prepaid"), {
    amount: 200,
    suffix: " prepaid",
    hidePrepaidInSub: true,
    subAssistanceMode: "full",
  });
});

test("buildPaymentSegments exposes singleSegment only when exactly one nonzero segment exists", () => {
  const paidOnly = [
    {
      payment_id: "p1",
      amount: 2850,
      resident_paid: 2850,
      agency_paid: 0,
      prepaid: 0,
      resident_due: 0,
      assistance: 0,
      pending_check: 0,
    },
    {
      payment_id: "p2",
      amount: 2200,
      resident_paid: 2200,
      agency_paid: 0,
      prepaid: 0,
      resident_due: 0,
      assistance: 0,
      pending_check: 0,
    },
  ];
  const single = buildPaymentSegments(paidOnly, { host: true, aging: false });
  assert.equal(single.singleSegment?.key, "collected");
  assert.equal(single.singleSegment?.label, "Collected");
  assert.equal(single.singleSegment?.amount, 5050);

  const agencyPendingOnly = [
    {
      payment_id: "p3",
      amount: 2600,
      resident_paid: 0,
      agency_paid: 0,
      prepaid: 0,
      resident_due: 0,
      assistance: 1800,
      pending_check: 1800,
    },
  ];
  const agencySingle = buildPaymentSegments(agencyPendingOnly, {
    host: true,
    aging: false,
  });
  assert.equal(agencySingle.singleSegment?.key, "agency_due");
  assert.equal(agencySingle.singleSegment?.amount, 1800);
  assert.equal(agencySingle.singleSegment?.pending, 1800);

  const multi = buildPaymentSegments(
    [
      paidOnly[0],
      {
        payment_id: "p4",
        amount: 2600,
        resident_paid: 0,
        agency_paid: 0,
        prepaid: 0,
        resident_due: 800,
        assistance: 1800,
        pending_check: 1800,
      },
    ],
    { host: true, aging: false },
  );
  assert.equal(multi.singleSegment, null);
  assert.equal(buildPaymentSegments([], { host: true, aging: false }), null);
  assert.equal(buildPaymentSegments(paidOnly, { host: false, aging: false }), null);
});

test("residentShare and paidRowAmount isolate renter portion from agency assistance", () => {
  const assisted = {
    amount: 2600,
    assistance: 1800,
    resident_paid: 800,
    resident_due: 0,
    agency_paid: 0,
  };
  assert.equal(residentShare(assisted), 800);
  assert.equal(paidRowAmount(assisted, false), 800);
  assert.equal(paidRowAmount(assisted, true), 2600);

  const fullySubsidized = {
    amount: 1500,
    assistance: 1500,
    resident_paid: 0,
    resident_due: 0,
    agency_paid: 1500,
  };
  assert.equal(residentShare(fullySubsidized), 0);
  assert.equal(paidRowAmount(fullySubsidized, false), 0);
  assert.equal(paidRowAmount(fullySubsidized, true), 1500);
});

test("formatAgencyDueText avoids full-pending duplication and keeps partial pending truthful", () => {
  const fmt = (n) => "$" + Number(n).toLocaleString("en-US");
  assert.equal(formatAgencyDueText(1800, 1800, fmt), "$1,800 pending");
  assert.equal(
    formatAgencyDueText(1800, 1800, fmt, { agencyPrefix: true }),
    "$1,800 agency pending",
  );
  assert.equal(formatAgencyDueText(1800, 900, fmt), "$1,800 due ($900 pending)");
  assert.equal(
    formatAgencyDueText(1800, 900, fmt, { agencyPrefix: true }),
    "$1,800 agency due ($900 pending)",
  );
  assert.equal(formatAgencyDueText(1600, 0, fmt), "$1,600 due");
  assert.equal(
    formatAgencyDueText(1600, 0, fmt, { agencyPrefix: true }),
    "$1,600 agency due",
  );
  assert.equal(formatAgencyDueText(0, 0, fmt), "");
});

test("formatPropertyLabel normalizes numeric units while formatAgencyLabel leaves agency names as non-units", () => {
  assert.equal(formatPropertyLabel("Cypress Court · 101"), "Cypress Court, Unit 101");
  assert.equal(formatPropertyLabel("The Meridian · 201"), "The Meridian, Unit 201");
  assert.equal(formatPropertyLabel("Cedar Court · Unit 101"), "Cedar Court, Unit 101");
  assert.equal(formatPropertyLabel("Oak Terrace · 2B"), "Oak Terrace, 2B");
  assert.equal(formatPropertyLabel("214 Maple St"), "214 Maple St");
  assert.equal(formatPropertyLabel(""), "");
  assert.equal(formatPropertyLabel(null), "");

  assert.equal(formatAgencyLabel("Austin Housing · Demo"), "Austin Housing, Demo");
  assert.equal(formatAgencyLabel("Housing Authority · 101"), "Housing Authority, 101");
  assert.equal(formatAgencyLabel(""), "");
  assert.equal(formatAgencyLabel(null), "");
});
