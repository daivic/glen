import { monthAt, label as monthLabel } from "./finance.js";

const DAY_MS = 86_400_000;

export const toCents = (amount) => Math.round(Number(amount || 0) * 100);
export const fromCents = (cents) => Math.round(cents) / 100;

export function normalizeService(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function isoDate(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

export function parseUtcDay(iso) {
  if (!iso || iso.length < 10) return NaN;
  return Date.UTC(
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)) - 1,
    Number(iso.slice(8, 10)),
  );
}

export function formatUtcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function monthBounds(ym) {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const start = `${ym}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = `${ym}-${String(lastDay).padStart(2, "0")}`;
  return [start, end];
}

export function defaultDateWindow(todayIso, allDates = []) {
  const end = isoDate(todayIso) || new Date().toISOString().slice(0, 10);
  const endMonth = end.slice(0, 7);
  const defaultStart = `${monthAt(endMonth, -11)}-01`;
  let minDate = defaultStart;
  for (const d of allDates) {
    const clean = isoDate(d);
    if (clean && clean < minDate) minDate = clean;
  }
  return {
    fullRange: [minDate, end],
    defaultRange: [defaultStart, end],
  };
}

function isValidIsoDay(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const ms = parseUtcDay(iso);
  return Number.isFinite(ms) && formatUtcDay(ms) === iso;
}

export function defaultExplorerRange({
  mode = "maintenance",
  initialFilter = "All",
  fullRange,
  defaultRange,
}) {
  if (typeof initialFilter === "string") {
    if (/^\d{4}-\d{2}$/.test(initialFilter)) {
      const [mStart, mEnd] = monthBounds(initialFilter);
      const end = mEnd > fullRange[1] ? fullRange[1] : mEnd;
      if (mStart <= end) return [mStart, end];
    }
    const rangeMatch = initialFilter.match(/^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
    if (rangeMatch && isValidIsoDay(rangeMatch[1]) && isValidIsoDay(rangeMatch[2])) {
      const rawStart = rangeMatch[1];
      const rawEnd = rangeMatch[2];
      const end = rawEnd > fullRange[1] ? fullRange[1] : rawEnd;
      if (rawStart <= end) return [rawStart, end];
    }
  }
  if (mode === "maintenance" && initialFilter === "Open") {
    return fullRange;
  }
  return defaultRange;
}

export function defaultExplorerMetric({
  mode = "maintenance",
  initialFilter = "All",
  dataset,
  initialRange,
}) {
  if (mode !== "maintenance") return "spend";
  if (initialFilter === "Open") return "requests";
  const [startDate, endDate] = initialRange || [];
  const inWindow = filterDataset(dataset, { startDate, endDate });
  if (inWindow.spend.length === 0 && dataset.requestRecords.length > 0) {
    return "requests";
  }
  return "spend";
}

const naturalCompare = (a, b) =>
  String(a || "").localeCompare(String(b || ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });

/**
 * Build a deterministic, disambiguated catalog of buildings ("properties")
 * and units from the authoritative scoped props/groups/complexes tables.
 * Guarantees duplicate unit labels (e.g. "Unit 101" in two buildings) never collide.
 */
export function buildScopeCatalog({ props = [], groups = [], complexes = [] } = {}) {
  const groupByProp = new Map(groups.map((g) => [g.property_id, g]));
  const complexById = new Map(complexes.map((c) => [c.id, c]));

  const rawUnits = props.map((p) => {
    const propertyId = p.property_id;
    const g = groupByProp.get(propertyId);
    const c = g?.complex_id ? complexById.get(g.complex_id) : null;
    const rawName = (p?.name || "").trim() || "Unknown unit";
    const unitShort = g?.unit ? `Unit ${String(g.unit).trim()}` : rawName;
    const buildingName = c?.building?.trim() || g?.building?.trim() || rawName;
    const buildingId = g?.complex_id
      ? `complex:${g.complex_id}`
      : g?.building?.trim()
        ? `building:${g.building.trim().toLowerCase()}`
        : `unit:${propertyId}`;
    return {
      unitId: propertyId,
      rawName,
      unitShort,
      buildingId,
      buildingName,
    };
  });

  // Count raw unit names across the whole scope so duplicate names are always disambiguated
  const rawNameCounts = new Map();
  const shortInBuildingCounts = new Map();
  for (const u of rawUnits) {
    const rnKey = u.rawName.toLowerCase();
    rawNameCounts.set(rnKey, (rawNameCounts.get(rnKey) || 0) + 1);
    const sbKey = `${u.buildingId}::${u.unitShort.toLowerCase()}`;
    shortInBuildingCounts.set(sbKey, (shortInBuildingCounts.get(sbKey) || 0) + 1);
  }

  const withLabels = rawUnits.map((u) => {
    const hasBuildingPrefix = u.rawName
      .toLowerCase()
      .includes(u.buildingName.toLowerCase());
    const dupRaw = (rawNameCounts.get(u.rawName.toLowerCase()) || 0) > 1;
    const dupShortInBuilding =
      (shortInBuildingCounts.get(`${u.buildingId}::${u.unitShort.toLowerCase()}`) || 0) > 1;

    // Display name used in cross-building contexts (unit breakdown, all-properties unit picker, CSV)
    let unitName = u.rawName;
    if (dupRaw && !hasBuildingPrefix) {
      unitName = `${u.buildingName} · ${u.rawName}`;
    }

    // Label when viewing "All properties" across multiple buildings
    const allPropertiesLabel = hasBuildingPrefix
      ? unitName
      : `${u.buildingName} · ${u.unitShort}`;

    // Label when already scoped to a single building
    const scopedLabel = dupShortInBuilding ? u.rawName : u.unitShort;

    return {
      id: u.unitId,
      unitId: u.unitId,
      unitName,
      unitLabel: scopedLabel,
      label: allPropertiesLabel,
      scopedLabel,
      buildingId: u.buildingId,
      buildingName: u.buildingName,
    };
  });

  // Final collision guard in case two distinct unitIds still produce an identical label
  const ensureUnique = (items, field) => {
    const counts = new Map();
    for (const item of items) {
      const k = item[field].toLowerCase();
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    for (const item of items) {
      if ((counts.get(item[field].toLowerCase()) || 0) > 1) {
        const suffix = String(item.id).slice(0, 6);
        item[field] = `${item[field]} (${suffix})`;
      }
    }
  };

  ensureUnique(withLabels, "unitName");
  ensureUnique(withLabels, "label");

  const buildingMap = new Map();
  for (const u of withLabels) {
    let b = buildingMap.get(u.buildingId);
    if (!b) {
      b = {
        id: u.buildingId,
        label: u.buildingName,
        units: [],
        unitIds: [],
      };
      buildingMap.set(u.buildingId, b);
    }
    b.units.push(u);
    b.unitIds.push(u.id);
  }

  for (const b of buildingMap.values()) {
    ensureUnique(b.units, "scopedLabel");
    b.units.sort((a, bUnit) => naturalCompare(a.scopedLabel, bUnit.scopedLabel));
    b.unitIds = b.units.map((u) => u.id);
  }

  const properties = [...buildingMap.values()].sort((a, b) =>
    naturalCompare(a.label, b.label),
  );
  const units = [...withLabels].sort(
    (a, b) =>
      naturalCompare(a.buildingName, b.buildingName) ||
      naturalCompare(a.scopedLabel, b.scopedLabel),
  );
  const propertyById = new Map(properties.map((p) => [p.id, p]));
  const unitById = new Map(units.map((u) => [u.id, u]));
  const hasMultipleProperties = properties.length > 1;

  const hasUnitSelector = (propertyId = null) => {
    if (propertyId) {
      return (propertyById.get(propertyId)?.units.length || 0) > 1;
    }
    return units.length > 1 && (!hasMultipleProperties || units.length > properties.length);
  };

  const getUnitOptions = (propertyId = null) => {
    if (propertyId) {
      const b = propertyById.get(propertyId);
      return b ? b.units.map((u) => [u.id, u.scopedLabel]) : [];
    }
    if (!hasMultipleProperties) {
      return units.map((u) => [u.id, u.scopedLabel]);
    }
    return units.map((u) => [u.id, u.label]);
  };

  return {
    properties,
    units,
    propertyById,
    unitById,
    hasMultipleProperties,
    hasUnitSelector,
    getUnitOptions,
  };
}

export function filterAllExpenseRecords({
  expenses = [],
  props = [],
  chart = [],
  groups = [],
  complexes = [],
  propertyId = null,
  unitId = null,
  startDate = null,
  endDate = null,
  allDates = true,
  query = "",
}) {
  const catalog = buildScopeCatalog({ props, groups, complexes });
  const chartByCode = new Map(chart.map((c) => [c.code, c.name]));
  const q = String(query || "").trim().toLowerCase();
  const inDate = (d) =>
    allDates || ((!startDate || d >= startDate) && (!endDate || d <= endDate));

  return expenses
    .filter((e) => {
      const u = catalog.unitById.get(e.property_id);
      if (!u) return false;
      if (propertyId && u.buildingId !== propertyId) return false;
      if (unitId && u.unitId !== unitId) return false;
      return true;
    })
    .map((e) => {
      const u = catalog.unitById.get(e.property_id);
      const unitName = u?.unitName || "Unknown unit";
      const accountCode = String(e.account || "5090");
      const accountName =
        chartByCode.get(accountCode) ||
        ACCOUNT_FALLBACK[accountCode] ||
        `Account ${accountCode}`;
      const incurred = isoDate(e.incurred);
      const cents = toCents(e.amount);
      return {
        id: e.id,
        incurred,
        cents,
        amount: fromCents(cents),
        title: e.title || accountName,
        accountCode,
        accountName,
        isOperating: accountCode.startsWith("5"),
        unitId: e.property_id,
        unitName,
        buildingId: u?.buildingId || `unit:${e.property_id}`,
        buildingName: u?.buildingName || unitName,
        raw: e,
      };
    })
    .filter((r) => {
      if (!inDate(r.incurred)) return false;
      if (q) {
        const hay = [
          r.title,
          r.unitName,
          r.buildingName,
          r.accountCode,
          r.accountName,
          r.incurred,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.incurred || "").localeCompare(a.incurred || ""));
}

const ACCOUNT_FALLBACK = {
  "5000": "Repairs and maintenance",
  "5010": "Utilities",
  "5020": "Insurance",
  "5030": "Property taxes",
  "5040": "Management fees",
  "5050": "Grounds and cleaning",
  "5060": "Bank and processing fees",
  "5090": "Other operating expenses",
  "6000": "Mortgage interest",
};

/**
 * Build scoped spend entries from posted cash legs of the owner journal
 * and scoped maintenance requests from repairs.
 *
 * Linkage follows the authoritative PostgreSQL schema:
 *   gl_journal (cash leg, 1000) -> cash_book (reversal_of || id)
 *   -> expenses (expense_id) -> bills (bill_id) -> vendors (vendor_id)
 *   -> repairs (repair_id) -> reporter UUID
 */
export function buildSpendingDataset({
  mode = "maintenance",
  props = [],
  journal = [],
  book = [],
  expenses = [],
  bills = [],
  vendors = [],
  repairs = [],
  chart = [],
  groups = [],
  complexes = [],
}) {
  const scopeCatalog = buildScopeCatalog({ props, groups, complexes });
  const propIds = new Set(props.map((p) => p.property_id));
  const chartByCode = new Map(chart.map((c) => [c.code, c.name]));
  const bookById = new Map(book.map((b) => [b.id, b]));
  const expenseById = new Map(expenses.map((e) => [e.id, e]));
  const billById = new Map(bills.map((b) => [b.id, b]));
  const vendorById = new Map(vendors.map((v) => [v.id, v]));

  const scopedRepairs = repairs.filter((r) => propIds.has(r.property_id));
  const repairById = new Map(scopedRepairs.map((r) => [r.id, r]));

  // Map repair_id -> first linked bill's vendor trade (if any) so requests & paid spend share service labels
  const repairTrade = new Map();
  for (const b of bills) {
    if (!b.repair_id || !propIds.has(b.property_id)) continue;
    const trade = vendorById.get(b.vendor_id)?.trade?.trim();
    if (trade && !repairTrade.has(b.repair_id)) {
      repairTrade.set(b.repair_id, trade);
    }
  }

  const unitInfo = (propertyId) => {
    const u = scopeCatalog.unitById.get(propertyId);
    if (u) {
      return {
        unitId: u.unitId,
        unitName: u.unitName,
        unitLabel: u.unitLabel,
        buildingId: u.buildingId,
        buildingName: u.buildingName,
      };
    }
    return {
      unitId: propertyId,
      unitName: "Unknown unit",
      unitLabel: "Unknown unit",
      buildingId: `unit:${propertyId}`,
      buildingName: "Unknown unit",
    };
  };

  // 1. Extract posted cash-leg spend entries in integer cents
  const spendEntries = [];
  for (const e of journal) {
    if (!propIds.has(e.property_id)) continue;
    if (e.kind === "Opening") continue;
    if (e.credit !== "1000" && e.debit !== "1000") continue;
    const out = e.credit === "1000";
    const code = out ? e.debit : e.credit;
    if (mode === "maintenance") {
      if (code !== "5000") continue;
    } else {
      if (!code.startsWith("5")) continue;
    }

    const cents = toCents(e.amount) * (out ? 1 : -1);
    const posted = isoDate(e.posted);
    const sourceBook = bookById.get(e.reversal_of || e.id) || null;
    const expense = sourceBook?.expense_id
      ? expenseById.get(sourceBook.expense_id) || null
      : null;
    const bill = expense?.bill_id ? billById.get(expense.bill_id) || null : null;
    const vendor = bill?.vendor_id
      ? vendorById.get(bill.vendor_id) || null
      : null;
    const repair = bill?.repair_id
      ? repairById.get(bill.repair_id) || null
      : null;

    const categoryCode = code;
    const categoryName =
      chartByCode.get(code) || ACCOUNT_FALLBACK[code] || `Account ${code}`;

    const service =
      vendor?.trade?.trim() ||
      repair?.title?.trim() ||
      bill?.title?.trim() ||
      expense?.title?.trim() ||
      e.memo?.trim() ||
      "Unlabeled";

    const reporterId = repair?.reporter || null;
    const reporterName = repair
      ? repair.name || "Unknown reporter"
      : "No linked reporter";

    // Distinct work/invoice key: partial payments on one bill or repair share a single key
    const workKey = repair
      ? `repair:${repair.id}`
      : bill
        ? `bill:${bill.id}`
        : expense
          ? `expense:${expense.id}`
          : `entry:${e.reversal_of || e.id}`;

    const { unitId, unitName, unitLabel, buildingId, buildingName } = unitInfo(
      e.property_id,
    );

    spendEntries.push({
      id: e.id,
      posted,
      cents,
      isReversal: Boolean(e.reversal_of) || !out,
      reversalOf: e.reversal_of || null,
      memo: e.memo || "",
      categoryCode,
      categoryName,
      service,
      serviceKey: normalizeService(service),
      unitId,
      unitName,
      unitLabel,
      buildingId,
      buildingName,
      reporterId,
      reporterKey: reporterId || "__unlinked__",
      reporterName,
      workKey,
      expense,
      bill,
      vendor,
      repair,
      repairId: repair?.id || null,
      propertyId: e.property_id,
    });
  }

  // 2. Build scoped repair records (distinct requests by created date, independent of paid dates)
  const paidByRepairAll = new Map();
  for (const s of spendEntries) {
    if (!s.repairId) continue;
    paidByRepairAll.set(
      s.repairId,
      (paidByRepairAll.get(s.repairId) || 0) + s.cents,
    );
  }

  const requestRecords = scopedRepairs.map((r) => {
    const createdDate = isoDate(r.created);
    const service =
      repairTrade.get(r.id) || r.title?.trim() || "Unlabeled";
    const { unitId, unitName, unitLabel, buildingId, buildingName } = unitInfo(
      r.property_id,
    );
    const reporterId = r.reporter || null;
    const reporterName = r.name || "No linked reporter";
    return {
      id: r.id,
      createdDate,
      title: r.title,
      priority: r.priority,
      status: r.status,
      service,
      serviceKey: normalizeService(service),
      categoryCode: "5000",
      categoryName: chartByCode.get("5000") || ACCOUNT_FALLBACK["5000"],
      unitId,
      unitName,
      unitLabel,
      buildingId,
      buildingName,
      reporterId,
      reporterKey: reporterId || "__unlinked__",
      reporterName,
      workKey: `repair:${r.id}`,
      allTimePaidCents: paidByRepairAll.get(r.id) || 0,
      raw: r,
      propertyId: r.property_id,
    };
  });

  // 3. Repeat heuristic: same unit + normalized service across >= 2 distinct workKeys.
  //    Non-repair workKeys whose net spend is 0 (fully reversed) do not count toward repeat.
  const netByWorkKey = new Map();
  for (const s of spendEntries) {
    netByWorkKey.set(s.workKey, (netByWorkKey.get(s.workKey) || 0) + s.cents);
  }

  const pairWorks = new Map();
  const addWork = (unitId, serviceKey, workKey) => {
    if (!unitId || !serviceKey) return;
    const pairKey = `${unitId}::${serviceKey}`;
    let set = pairWorks.get(pairKey);
    if (!set) {
      set = new Set();
      pairWorks.set(pairKey, set);
    }
    set.add(workKey);
  };

  for (const r of requestRecords) {
    addWork(r.unitId, r.serviceKey, r.workKey);
  }
  for (const s of spendEntries) {
    if (s.workKey.startsWith("repair:")) {
      addWork(s.unitId, s.serviceKey, s.workKey);
    } else if ((netByWorkKey.get(s.workKey) || 0) > 0) {
      addWork(s.unitId, s.serviceKey, s.workKey);
    }
  }

  const isRepeatPair = (unitId, serviceKey) => {
    const set = pairWorks.get(`${unitId}::${serviceKey}`);
    return Boolean(set && set.size >= 2);
  };

  for (const s of spendEntries) {
    s.isRepeat = isRepeatPair(s.unitId, s.serviceKey);
  }
  for (const r of requestRecords) {
    r.isRepeat = isRepeatPair(r.unitId, r.serviceKey);
  }

  return { spendEntries, requestRecords, scopeCatalog };
}

function matchesDimension(item, sliceFilter) {
  if (!sliceFilter) return true;
  const { dim, key } = sliceFilter;
  if (dim === "category") return item.categoryCode === key;
  if (dim === "service") return item.serviceKey === key;
  if (dim === "property") return item.buildingId === key;
  if (dim === "unit") return item.unitId === key;
  if (dim === "reporter") return item.reporterKey === key;
  return true;
}

function matchesRepeat(item, repeatFilter) {
  if (repeatFilter === "repeat") return item.isRepeat;
  if (repeatFilter === "single") return !item.isRepeat;
  return true;
}

function matchesStatus(status, statusFilter) {
  if (!statusFilter || statusFilter === "All") return true;
  if (!status) return false;
  if (statusFilter === "Open") {
    return status === "Open" || status === "In progress";
  }
  return String(status).toUpperCase() === String(statusFilter).toUpperCase();
}

function matchesScope(item, propertyId, unitId) {
  if (propertyId && item.buildingId !== propertyId) return false;
  if (unitId && item.unitId !== unitId) return false;
  return true;
}

export function filterDataset(
  dataset,
  {
    startDate,
    endDate,
    propertyId = null,
    unitId = null,
    repeatFilter = "all",
    sliceFilter = null,
    statusFilter = "All",
    query = "",
  } = {},
) {
  const q = String(query || "").trim().toLowerCase();
  const inDate = (d) =>
    (!startDate || d >= startDate) && (!endDate || d <= endDate);

  const spend = dataset.spendEntries.filter((s) => {
    if (!inDate(s.posted)) return false;
    if (!matchesScope(s, propertyId, unitId)) return false;
    if (!matchesRepeat(s, repeatFilter)) return false;
    if (!matchesDimension(s, sliceFilter)) return false;
    if (!matchesStatus(s.repair?.status, statusFilter)) return false;
    if (q) {
      const hay = [
        s.service,
        s.categoryName,
        s.buildingName,
        s.unitName,
        s.unitLabel,
        s.reporterName,
        s.memo,
        s.vendor?.name,
        s.bill?.invoice,
        s.expense?.title,
        s.repair?.title,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Linked paid cents per repair within the selected date window (independent of repair created date)
  const windowPaidByRepair = new Map();
  for (const s of spend) {
    if (!s.repairId) continue;
    windowPaidByRepair.set(
      s.repairId,
      (windowPaidByRepair.get(s.repairId) || 0) + s.cents,
    );
  }

  const requests = dataset.requestRecords
    .filter((r) => {
      if (!inDate(r.createdDate)) return false;
      if (!matchesScope(r, propertyId, unitId)) return false;
      if (!matchesRepeat(r, repeatFilter)) return false;
      if (!matchesDimension(r, sliceFilter)) return false;
      if (!matchesStatus(r.status, statusFilter)) return false;
      if (q) {
        const hay = [
          r.title,
          r.service,
          r.buildingName,
          r.unitName,
          r.unitLabel,
          r.reporterName,
          r.priority,
          r.status,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((r) => ({
      ...r,
      windowPaidCents: windowPaidByRepair.get(r.id) || 0,
    }));

  const totalCents = spend.reduce((acc, s) => acc + s.cents, 0);

  return {
    spend,
    requests,
    totalCents,
    requestCount: requests.length,
    unpaidRequestCount: requests.filter((r) => r.allTimePaidCents <= 0).length,
  };
}

/**
 * Build monthly or daily time series points for the brush chart.
 * Returns ascending points: { date: epochMs, iso, key, label, value, cents, count }.
 */
export function buildTimeSeries(
  { spend = [], requests = [] },
  { startDate, endDate, metric = "spend", forceGranularity = null },
) {
  const startMs = parseUtcDay(startDate);
  const endMs = parseUtcDay(endDate);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return { granularity: "month", points: [] };
  }

  const spanDays = Math.round((endMs - startMs) / DAY_MS) + 1;
  const granularity =
    forceGranularity || (spanDays <= 45 ? "day" : "month");

  if (granularity === "day") {
    const buckets = new Map();
    for (let t = startMs; t <= endMs; t += DAY_MS) {
      const iso = formatUtcDay(t);
      buckets.set(iso, {
        date: t,
        iso,
        key: iso,
        label: new Date(t).toLocaleDateString("en-US", {
          timeZone: "UTC",
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        cents: 0,
        count: 0,
      });
    }
    for (const s of spend) {
      const b = buckets.get(s.posted);
      if (b) b.cents += s.cents;
    }
    for (const r of requests) {
      const b = buckets.get(r.createdDate);
      if (b) b.count += 1;
    }
    const points = [...buckets.values()].map((b) => ({
      ...b,
      value: metric === "requests" ? b.count : fromCents(b.cents),
      netValue: fromCents(b.cents),
    }));
    return { granularity, points };
  }

  // Monthly granularity
  const startYm = startDate.slice(0, 7);
  const endYm = endDate.slice(0, 7);
  const buckets = new Map();
  let ym = startYm;
  let guard = 0;
  while (ym <= endYm && guard < 120) {
    const t = parseUtcDay(`${ym}-01`);
    buckets.set(ym, {
      date: t,
      iso: `${ym}-01`,
      key: ym,
      label: monthLabel(ym, true),
      cents: 0,
      count: 0,
    });
    ym = monthAt(ym, 1);
    guard++;
  }
  for (const s of spend) {
    const b = buckets.get(s.posted.slice(0, 7));
    if (b) b.cents += s.cents;
  }
  for (const r of requests) {
    const b = buckets.get(r.createdDate.slice(0, 7));
    if (b) b.count += 1;
  }
  const points = [...buckets.values()].map((b) => ({
    ...b,
    value: metric === "requests" ? b.count : fromCents(b.cents),
    netValue: fromCents(b.cents),
  }));
  return { granularity, points };
}

/**
 * Group filtered spend/requests into sorted breakdown slices for the interactive donut & legend.
 */
export function aggregateBreakdown(
  { spend = [], requests = [] },
  { dim = "service", metric = "spend" },
) {
  const groups = new Map();
  const keyOf = (item) => {
    if (dim === "category")
      return { key: item.categoryCode, label: item.categoryName };
    if (dim === "property")
      return { key: item.buildingId, label: item.buildingName };
    if (dim === "unit")
      return { key: item.unitId, label: item.unitName, sub: item.unitLabel };
    if (dim === "reporter")
      return {
        key: item.reporterKey,
        label: item.reporterName,
        reporterId: item.reporterId,
      };
    return { key: item.serviceKey, label: item.service };
  };

  const ensure = (item) => {
    const info = keyOf(item);
    let g = groups.get(info.key);
    if (!g) {
      g = {
        key: info.key,
        label: info.label,
        reporterId: info.reporterId ?? null,
        cents: 0,
        requestCount: 0,
        allTimePaidCents: 0,
        workKeys: new Set(),
        hasRepeat: false,
      };
      groups.set(info.key, g);
    }
    return g;
  };

  for (const s of spend) {
    const g = ensure(s);
    g.cents += s.cents;
    g.workKeys.add(s.workKey);
    if (s.isRepeat) g.hasRepeat = true;
  }

  for (const r of requests) {
    const g = ensure(r);
    g.requestCount += 1;
    g.allTimePaidCents += Math.max(0, r.allTimePaidCents || 0);
    g.workKeys.add(r.workKey);
    if (r.isRepeat) g.hasRepeat = true;
  }

  const all = [...groups.values()].map((g) => ({
    key: g.key,
    label: g.label,
    reporterId: g.reporterId,
    cents: g.cents,
    amount: fromCents(g.cents),
    requestCount: g.requestCount,
    allTimePaidCents: g.allTimePaidCents,
    itemCount: g.workKeys.size,
    hasRepeat: g.hasRepeat,
    metricValue: metric === "requests" ? g.requestCount : g.cents,
  }));

  // Keep positive slices for donut ring; sort descending by active metric
  const positive = all
    .filter((g) => (metric === "requests" ? g.requestCount > 0 : g.cents > 0))
    .sort((a, b) => b.metricValue - a.metricValue || a.label.localeCompare(b.label));

  const adjustments = all
    .filter((g) => metric === "spend" && g.cents < 0)
    .sort((a, b) => a.cents - b.cents || a.label.localeCompare(b.label));

  const positiveTotal = positive.reduce((s, g) => s + g.metricValue, 0);
  const slices = positive.map((g) => ({
    ...g,
    share: positiveTotal > 0 ? g.metricValue / positiveTotal : 0,
  }));

  const signedRows =
    metric === "spend"
      ? [...positive, ...adjustments]
      : slices;
  const maxAbsCents = signedRows.reduce(
    (m, g) => Math.max(m, Math.abs(g.cents || 0)),
    0,
  );

  return { slices, adjustments, positiveTotal, signedRows, maxAbsCents };
}

const DIM_CANDIDATES = {
  maintenance: [
    ["service", "Service"],
    ["property", "Property"],
    ["unit", "Unit"],
    ["reporter", "Requested by"],
  ],
  expenses: [
    ["category", "Category"],
    ["property", "Property"],
    ["unit", "Unit"],
    ["service", "Service"],
    ["reporter", "Requested by"],
  ],
};

function itemKeyForDim(item, dim) {
  if (dim === "category") return item.categoryCode;
  if (dim === "property") return item.buildingId;
  if (dim === "unit") return item.unitId;
  if (dim === "reporter") return item.reporterKey;
  return item.serviceKey;
}

function partitionSignature(items, dim) {
  const buckets = new Map();
  for (let i = 0; i < items.length; i++) {
    const k = itemKeyForDim(items[i], dim);
    let list = buckets.get(k);
    if (!list) {
      list = [];
      buckets.set(k, list);
    }
    list.push(items[i].id ?? String(i));
  }
  return [...buckets.values()]
    .map((ids) => ids.sort().join(","))
    .sort()
    .join("|");
}

/**
 * Determine meaningful, non-redundant breakdown dimensions for the current
 * filtered window. Omits "Requested by" when no linked people exist, omits
 * "Property" when only one property/building is present, omits dimensions
 * whose partition duplicates a higher-priority dimension, and omits 1-bucket
 * dimensions when richer splits exist.
 */
export function getAvailableDimensions(
  baseFiltered,
  { mode = "maintenance", metric = "spend", propertyId = null, unitId = null } = {},
) {
  const candidates = DIM_CANDIDATES[mode] || DIM_CANDIDATES.maintenance;
  const activeItems =
    metric === "requests"
      ? baseFiltered?.requests || []
      : baseFiltered?.spend || [];

  const fallbackKey = mode === "expenses" ? "category" : "service";
  const fallbackLabel = mode === "expenses" ? "Category" : "Service";

  if (activeItems.length === 0) {
    return {
      dimensions: [{ key: fallbackKey, label: fallbackLabel, groupCount: 0, hasNetCredits: false }],
      defaultDim: fallbackKey,
    };
  }

  const hasLinkedPeople = activeItems.some((item) => Boolean(item.reporterId));
  const distinctBuildings = new Set(activeItems.map((item) => item.buildingId));
  const distinctUnits = new Set(activeItems.map((item) => item.unitId));

  const evaluated = [];
  let categoryPartition = null;
  let categoryLabels = null;

  for (const [key, label] of candidates) {
    if (key === "reporter" && !hasLinkedPeople) continue;
    if (key === "property" && (propertyId || unitId)) continue;
    if (key === "unit" && unitId) continue;
    if (
      key === "property" &&
      (distinctBuildings.size < 2 || distinctUnits.size <= distinctBuildings.size)
    ) {
      continue;
    }

    const bd = aggregateBreakdown(baseFiltered, { dim: key, metric });
    const groupCount = bd.slices.length + bd.adjustments.length;
    if (groupCount === 0) continue;

    if (key === "category") {
      categoryPartition = partitionSignature(activeItems, key);
      categoryLabels = [...bd.slices, ...bd.adjustments]
        .map((g) => g.label.toLowerCase())
        .sort()
        .join("|");
    } else if (key === "service" && mode === "expenses" && categoryPartition) {
      const svcPart = partitionSignature(activeItems, key);
      const svcLabels = [...bd.slices, ...bd.adjustments]
        .map((g) => g.label.toLowerCase())
        .sort()
        .join("|");
      if (svcPart === categoryPartition && svcLabels === categoryLabels) {
        continue;
      }
    }

    evaluated.push({
      key,
      label,
      groupCount,
      hasNetCredits: bd.adjustments.length > 0,
    });
  }

  const hasMultiGroup = evaluated.some((d) => d.groupCount >= 2);
  let dimensions;
  if (hasMultiGroup) {
    dimensions = evaluated.filter(
      (d) => d.groupCount >= 2 || d.key === "reporter",
    );
  } else if (evaluated.length > 0) {
    const primary = evaluated[0];
    const reporter = evaluated.find((d) => d.key === "reporter" && d.key !== primary.key);
    dimensions = reporter ? [primary, reporter] : [primary];
  } else {
    dimensions = [{ key: fallbackKey, label: fallbackLabel, groupCount: 0, hasNetCredits: false }];
  }

  const defaultDim =
    dimensions.find((d) => d.groupCount >= 2)?.key ||
    dimensions[0]?.key ||
    fallbackKey;

  return { dimensions, defaultDim };
}

/**
 * Reporter drilldown: compares distinct request count & linked paid maintenance spend
 * against same-period recorded rent (resident rent 4000 + housing assistance 4010, net of reversals)
 * for the matching reporter's leases on the same units.
 *
 * Missing rent returns null (never 0). Attribution is strictly reporter-based, never responsibility.
 */
export function buildReporterSummary({
  reporterId,
  reporterName,
  startDate,
  endDate,
  propertyId = null,
  unitId = null,
  repeatFilter = "all",
  statusFilter = "All",
  query = "",
  dataset,
  journal = [],
  book = [],
  leases = [],
  payments = [],
  props = [],
  groups = [],
  complexes = [],
}) {
  if (!reporterId || reporterId === "__unlinked__") return null;

  const catalog =
    dataset?.scopeCatalog || buildScopeCatalog({ props, groups, complexes });
  const propIds = new Set(
    catalog.units
      .filter((u) => {
        if (propertyId && u.buildingId !== propertyId) return false;
        if (unitId && u.unitId !== unitId) return false;
        return true;
      })
      .map((u) => u.unitId),
  );
  const inDate = (d) =>
    (!startDate || d >= startDate) && (!endDate || d <= endDate);

  const scoped = filterDataset(dataset, {
    startDate,
    endDate,
    propertyId,
    unitId,
    repeatFilter,
    sliceFilter: { dim: "reporter", key: reporterId },
    statusFilter,
    query,
  });
  const reporterRequests = scoped.requests;
  const reporterSpend = scoped.spend;

  const linkedPaidCents = reporterSpend.reduce((acc, s) => acc + s.cents, 0);
  const hasRepeat =
    reporterRequests.some((r) => r.isRepeat) ||
    reporterSpend.some((s) => s.isRepeat);

  const unitIds = new Set([
    ...reporterRequests.map((r) => r.unitId),
    ...reporterSpend.map((s) => s.unitId),
  ]);

  // Match leases strictly by guest_id === reporterId on the same scoped units
  const matchingLeases = leases.filter(
    (l) =>
      propIds.has(l.property_id) &&
      l.guest_id === reporterId &&
      (unitIds.size === 0 || unitIds.has(l.property_id)),
  );
  const leaseIds = new Set(matchingLeases.map((l) => l.lease_id));
  const paymentIds = new Set(
    payments
      .filter(
        (p) =>
          leaseIds.has(p.lease_id) &&
          (!p.property_id || propIds.has(p.property_id)),
      )
      .map((p) => p.payment_id),
  );

  const bookById = new Map(book.map((b) => [b.id, b]));
  let rentCents = 0;
  let rentEntries = 0;

  if (paymentIds.size > 0) {
    for (const e of journal) {
      if (!propIds.has(e.property_id)) continue;
      if (unitIds.size > 0 && !unitIds.has(e.property_id)) continue;
      if (e.kind === "Opening") continue;
      const posted = isoDate(e.posted);
      if (!inDate(posted)) continue;
      if (e.debit !== "1000" && e.credit !== "1000") continue;
      const inflow = e.debit === "1000";
      const code = inflow ? e.credit : e.debit;
      if (code !== "4000" && code !== "4010") continue;
      const sourceBook = bookById.get(e.reversal_of || e.id);
      if (!sourceBook?.payment_id || !paymentIds.has(sourceBook.payment_id)) {
        continue;
      }
      rentCents += toCents(e.amount) * (inflow ? 1 : -1);
      rentEntries++;
    }
  }

  const rentStatus =
    matchingLeases.length === 0
      ? "no_lease"
      : rentEntries === 0
        ? "no_recorded_rent"
        : "recorded";

  const rentCollectedCents = rentStatus === "recorded" ? rentCents : null;
  const exceedsRent =
    rentCollectedCents !== null &&
    rentCollectedCents > 0 &&
    linkedPaidCents > rentCollectedCents;

  let prompt = null;
  if (exceedsRent) {
    prompt =
      "Linked maintenance spend exceeds recorded rent for this period. Review equipment condition, vendor work orders, or building records.";
  } else if (hasRepeat) {
    prompt =
      "Repeat service activity appears on the same unit. Consider reviewing equipment history or vendor follow-up.";
  }

  return {
    reporterId,
    reporterName:
      reporterName ||
      reporterRequests[0]?.reporterName ||
      reporterSpend[0]?.reporterName ||
      "Reporter",
    requestCount: reporterRequests.length,
    unpaidRequestCount: reporterRequests.filter((r) => r.allTimePaidCents <= 0)
      .length,
    linkedPaidCents,
    linkedPaidAmount: fromCents(linkedPaidCents),
    rentCollectedCents,
    rentCollectedAmount:
      rentCollectedCents !== null ? fromCents(rentCollectedCents) : null,
    rentStatus,
    exceedsRent,
    hasRepeat,
    prompt,
    attributionNote:
      "Reflects who reported the linked requests, not responsibility for the cost.",
  };
}
