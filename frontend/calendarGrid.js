// Pure date math, grid generation, and event grouping helpers for PortfolioCalendar.
// Zero DOM, React, or calendarData dependencies.

export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS_NARROW = ["S", "M", "T", "W", "T", "F", "S"];

export const KIND_ORDER = [
  "rent",
  "payment",
  "lease",
  "application",
  "maintenance",
  "bill",
  "expense",
  "listing",
  "document",
];

export const KIND_META = {
  rent: { label: "Rent", short: "Rent", singular: "rent", plural: "rents" },
  payment: { label: "Payments", short: "Payment", singular: "payment", plural: "payments" },
  lease: { label: "Leases", short: "Lease", singular: "lease", plural: "leases" },
  application: { label: "Applications", short: "Application", singular: "application", plural: "applications" },
  maintenance: { label: "Maintenance", short: "Repair", singular: "repair", plural: "repairs" },
  bill: { label: "Bills", short: "Bill", singular: "bill", plural: "bills" },
  expense: { label: "Expenses", short: "Expense", singular: "expense", plural: "expenses" },
  listing: { label: "Listings", short: "Listing", singular: "listing", plural: "listings" },
  document: { label: "Documents", short: "Document", singular: "document", plural: "documents" },
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

export function parseDateKey(value) {
  if (typeof value !== "string") return null;
  const match = DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

export function parseMonthKey(value) {
  if (typeof value !== "string") return null;
  const match = MONTH_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function pad4(n) {
  return String(n).padStart(4, "0");
}

export function formatDateKey(year, month, day) {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

export function formatMonthKey(year, month) {
  return `${pad4(year)}-${pad2(month)}`;
}

export function monthIndex(monthKey) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return null;
  return parsed.year * 12 + (parsed.month - 1);
}

export function shiftMonth(monthKey, deltaMonths) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return null;
  const total = parsed.year * 12 + (parsed.month - 1) + Math.trunc(deltaMonths);
  const year = Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12 + 1;
  return formatMonthKey(year, month);
}

export function shiftDate(dateKey, deltaDays) {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return null;
  const utc = Date.UTC(parsed.year, parsed.month - 1, parsed.day + Math.trunc(deltaDays));
  const next = new Date(utc);
  return formatDateKey(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

export function shiftDateByMonths(dateKey, deltaMonths) {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return null;
  const targetMonthKey = shiftMonth(formatMonthKey(parsed.year, parsed.month), deltaMonths);
  const target = parseMonthKey(targetMonthKey);
  const clampedDay = Math.min(parsed.day, daysInMonth(target.year, target.month));
  return formatDateKey(target.year, target.month, clampedDay);
}

export function dayOfWeek(dateKey) {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return null;
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
}

export function startOfWeek(dateKey) {
  const dow = dayOfWeek(dateKey);
  if (dow == null) return null;
  return shiftDate(dateKey, -dow);
}

export function endOfWeek(dateKey) {
  const dow = dayOfWeek(dateKey);
  if (dow == null) return null;
  return shiftDate(dateKey, 6 - dow);
}

export function buildMonthGrid(monthKey) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return [];
  const firstDate = formatDateKey(parsed.year, parsed.month, 1);
  const totalDays = daysInMonth(parsed.year, parsed.month);
  const leadDays = dayOfWeek(firstDate);
  const totalCells = Math.ceil((leadDays + totalDays) / 7) * 7;
  const gridStart = shiftDate(firstDate, -leadDays);

  const weeks = [];
  for (let i = 0; i < totalCells; i += 7) {
    const row = [];
    for (let col = 0; col < 7; col++) {
      const date = shiftDate(gridStart, i + col);
      const cellParts = parseDateKey(date);
      const cellMonth = formatMonthKey(cellParts.year, cellParts.month);
      row.push({
        date,
        day: cellParts.day,
        monthKey: cellMonth,
        inMonth: cellMonth === monthKey,
        dayOfWeek: col,
      });
    }
    weeks.push(row);
  }
  return weeks;
}

function kindRank(kind) {
  const idx = KIND_ORDER.indexOf(kind);
  return idx === -1 ? KIND_ORDER.length : idx;
}

function toneRank(tone) {
  if (tone === "urgent") return 0;
  if (tone === "positive") return 2;
  if (tone === "muted") return 3;
  return 1;
}

export function normalizeEvents(events) {
  if (!Array.isArray(events)) return [];
  const valid = [];
  for (let i = 0; i < events.length; i++) {
    const item = events[i];
    if (!item || typeof item !== "object") continue;
    if (!parseDateKey(item.date)) continue;
    valid.push(item);
  }
  return valid.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const tr = toneRank(a.tone) - toneRank(b.tone);
    if (tr !== 0) return tr;
    const kr = kindRank(a.kind) - kindRank(b.kind);
    if (kr !== 0) return kr;
    const titleCmp = String(a.title || "").localeCompare(String(b.title || ""));
    if (titleCmp !== 0) return titleCmp;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
}

export function indexEventsByDate(events) {
  const map = new Map();
  for (const event of normalizeEvents(events)) {
    const list = map.get(event.date);
    if (list) list.push(event);
    else map.set(event.date, [event]);
  }
  return map;
}

export function availableKinds(events) {
  const counts = new Map();
  for (const event of normalizeEvents(events)) {
    const kind = event.kind || "document";
    counts.set(kind, (counts.get(kind) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => kindRank(a[0]) - kindRank(b[0]))
    .map(([kind, count]) => ({
      kind,
      label: KIND_META[kind]?.label || kind,
      count,
    }));
}

export function monthFilterKinds(events, monthKey, activeKind = "all") {
  const monthEvents = normalizeEvents(events).filter((e) =>
    monthKey ? e.date.startsWith(monthKey + "-") : true,
  );
  const kinds = availableKinds(monthEvents);
  if (
    activeKind &&
    activeKind !== "all" &&
    !kinds.some((item) => item.kind === activeKind)
  ) {
    kinds.push({
      kind: activeKind,
      label: KIND_META[activeKind]?.label || activeKind,
      count: 0,
    });
    kinds.sort((a, b) => kindRank(a.kind) - kindRank(b.kind));
  }
  return kinds;
}

function normalizeLabelWords(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function displayEventStatus(event) {
  if (!event || typeof event.status !== "string") return "";
  const status = event.status.trim();
  if (!status) return "";

  const normStatus = normalizeLabelWords(status);
  const normTitle = normalizeLabelWords(event.title);
  if (!normStatus) return "";

  if (normTitle) {
    if (
      normStatus === "paid" &&
      ` ${normTitle} `.includes(" payment received ")
    ) {
      return "";
    }
    if (
      normTitle === normStatus ||
      ` ${normTitle} `.includes(` ${normStatus} `)
    ) {
      return "";
    }
  }

  return status;
}

export function shouldShowAgendaGroupCount(groupEventCount, totalGroups, monthEventCount) {
  if (groupEventCount <= 1) return false;
  if (totalGroups === 1 && groupEventCount === monthEventCount) return false;
  return true;
}

export function filterEventsByKind(events, activeKind) {
  const list = normalizeEvents(events);
  if (!activeKind || activeKind === "all") return list;
  return list.filter((event) => event.kind === activeKind);
}

// Group a single day's events by kind and count. Never sums amounts across differing bases.
export function summarizeDayByKind(dayEvents) {
  if (!Array.isArray(dayEvents) || dayEvents.length === 0) {
    return { total: 0, hasUrgent: false, groups: [] };
  }
  const byKind = new Map();
  let hasUrgent = false;

  for (const event of dayEvents) {
    const kind = event.kind || "document";
    const urgent = event.tone === "urgent";
    if (urgent) hasUrgent = true;
    const existing = byKind.get(kind);
    if (existing) {
      existing.count += 1;
      if (urgent) existing.hasUrgent = true;
    } else {
      byKind.set(kind, {
        kind,
        count: 1,
        hasUrgent: urgent,
        tone: event.tone || null,
      });
    }
  }

  const groups = Array.from(byKind.values())
    .sort((a, b) => {
      if (a.hasUrgent !== b.hasUrgent) return a.hasUrgent ? -1 : 1;
      if (a.count !== b.count) return b.count - a.count;
      return kindRank(a.kind) - kindRank(b.kind);
    })
    .map((group) => {
      const meta = KIND_META[group.kind];
      const shortLabel =
        meta?.short ||
        (group.kind
          ? group.kind.charAt(0).toUpperCase() + group.kind.slice(1)
          : "Event");
      return {
        ...group,
        label: group.count === 1 ? shortLabel : `${shortLabel} ×${group.count}`,
      };
    });

  return {
    total: dayEvents.length,
    hasUrgent,
    groups,
  };
}

export function pickRelevantDay(monthKey, visibleEvents, todayKey) {
  if (!parseMonthKey(monthKey)) return null;
  const monthEvents = normalizeEvents(visibleEvents).filter((e) =>
    e.date.startsWith(monthKey + "-"),
  );
  const validToday = parseDateKey(todayKey) ? todayKey : null;
  const todayInMonth = Boolean(validToday && validToday.startsWith(monthKey + "-"));

  if (monthEvents.length === 0) {
    return todayInMonth ? validToday : `${monthKey}-01`;
  }

  if (todayInMonth) {
    if (monthEvents.some((e) => e.date === validToday)) {
      return validToday;
    }
    const upcoming = monthEvents.find((e) => e.date >= validToday);
    if (upcoming) return upcoming.date;
  }

  return monthEvents[0].date;
}

export function findNearestEventMonths(monthKey, visibleEvents) {
  const currentIdx = monthIndex(monthKey);
  if (currentIdx == null) return { prev: null, next: null, nearest: null };

  const uniqueMonths = Array.from(
    new Set(normalizeEvents(visibleEvents).map((e) => e.date.slice(0, 7))),
  ).sort();

  let prev = null;
  let next = null;
  for (const m of uniqueMonths) {
    if (m < monthKey) prev = m;
    else if (m > monthKey && next === null) next = m;
  }

  let nearest = null;
  if (prev && next) {
    const prevDist = currentIdx - monthIndex(prev);
    const nextDist = monthIndex(next) - currentIdx;
    nearest = nextDist <= prevDist ? next : prev;
  } else {
    nearest = next || prev;
  }

  return { prev, next, nearest };
}

export function groupEventsByDate(events, monthKey) {
  const filtered = normalizeEvents(events).filter((e) =>
    monthKey ? e.date.startsWith(monthKey + "-") : true,
  );
  const groups = [];
  for (const event of filtered) {
    const last = groups[groups.length - 1];
    if (last && last.date === event.date) {
      last.events.push(event);
    } else {
      groups.push({ date: event.date, events: [event] });
    }
  }
  return groups;
}

export function formatMonthTitle(monthKey) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return "";
  return new Date(Date.UTC(parsed.year, parsed.month - 1, 15)).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
}

export function formatShortMonth(monthKey) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return "";
  return new Date(Date.UTC(parsed.year, parsed.month - 1, 15)).toLocaleDateString(
    "en-US",
    { month: "short", year: "numeric", timeZone: "UTC" },
  );
}

export function formatDayHeading(dateKey) {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return "";
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).toLocaleDateString(
    "en-US",
    { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" },
  );
}

export function formatAgendaDateHeading(dateKey) {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return "";
  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).toLocaleDateString(
    "en-US",
    { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" },
  );
}

export function formatEventAmount(amount) {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "";
  const hasCents = Math.round(Math.abs(amount) * 100) % 100 !== 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(amount);
}

// --- Ported from uiarc Calendar (https://uiarc.dev/r/calendar.json, MIT) ---
// Fixed 6-week (42-cell) month grid so the calendar viewport keeps one height
// and never jumps vertically when changing months.
export function buildFixedMonthGrid(monthKey) {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return [];
  const firstDate = formatDateKey(parsed.year, parsed.month, 1);
  const leadDays = dayOfWeek(firstDate);
  const gridStart = shiftDate(firstDate, -leadDays);

  const weeks = [];
  for (let row = 0; row < 6; row++) {
    const week = [];
    for (let col = 0; col < 7; col++) {
      const date = shiftDate(gridStart, row * 7 + col);
      const cellParts = parseDateKey(date);
      const cellMonth = formatMonthKey(cellParts.year, cellParts.month);
      week.push({
        date,
        day: cellParts.day,
        monthKey: cellMonth,
        inMonth: cellMonth === monthKey,
        dayOfWeek: col,
        row,
        col,
        index: row * 7 + col,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

// Compute 0..41 cell index of dateKey within buildFixedMonthGrid(monthKey), or -1 if outside.
export function gridCellIndex(monthKey, dateKey) {
  const parsedMonth = parseMonthKey(monthKey);
  const parsedDate = parseDateKey(dateKey);
  if (!parsedMonth || !parsedDate) return -1;
  const firstDate = formatDateKey(parsedMonth.year, parsedMonth.month, 1);
  const leadDays = dayOfWeek(firstDate);
  const gridStart = parseDateKey(shiftDate(firstDate, -leadDays));
  if (!gridStart) return -1;
  const startUtc = Date.UTC(gridStart.year, gridStart.month - 1, gridStart.day);
  const targetUtc = Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day);
  const diffDays = Math.round((targetUtc - startUtc) / 86400000);
  return diffDays >= 0 && diffDays < 42 ? diffDays : -1;
}

// Ported from uiarc Calendar: Euclidean handoff distance and numeral color-flip delay (ms)
// so day numerals invert right as the gliding selection disc passes over them.
export function computeSelectionHandoff(fromDateKey, toDateKey) {
  const from = parseDateKey(fromDateKey);
  const to = parseDateKey(toDateKey);
  if (!from || !to || fromDateKey === toDateKey) {
    return { from: fromDateKey || "", to: toDateKey || "", distance: 0, toDelayMs: 0, fromDelayMs: 0 };
  }
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  const days = Math.round((toUtc - fromUtc) / 86400000);
  const fromDow = new Date(fromUtc).getUTCDay();
  const toDow = new Date(toUtc).getUTCDay();
  const columns = toDow - fromDow;
  const distance = Math.hypot(columns, (days - columns) / 7);
  if (!Number.isFinite(distance) || distance <= 0) {
    return { from: fromDateKey, to: toDateKey, distance: 0, toDelayMs: 0, fromDelayMs: 0 };
  }
  const toDelayMs = Math.round(Math.min(260, 95 + 85 * Math.log(distance)));
  const fromDelayMs = Math.round(Math.max(20, 130 / distance));
  return { from: fromDateKey, to: toDateKey, distance, toDelayMs, fromDelayMs };
}

// Ported from uiarc Calendar: derive chronological direction (-1, 0, 1) from month keys.
export function computeMonthDirection(prevMonthKey, nextMonthKey) {
  const prevIdx = monthIndex(prevMonthKey);
  const nextIdx = monthIndex(nextMonthKey);
  if (prevIdx == null || nextIdx == null || prevIdx === nextIdx) return 0;
  return nextIdx > prevIdx ? 1 : -1;
}

// --- Ported from beUI Heat Calendar (https://beui.dev/r/heat-calendar.json, MIT) ---
// Five single-hue intensity buckets: 0 is empty, 1..4 mix the accent hue progressively.
export const HEAT_STEPS = [0, 24, 46, 70, 94];
export const HEAT_WASH_STEPS = [0, 7, 13, 21, 30];
export const HEAT_LIFT = [1.06, 1.025, 1.01];

export function heatLevel(count, maxCount) {
  if (!Number.isFinite(count) || count <= 0) return 0;
  const denom = Number.isFinite(maxCount) && maxCount > 0 ? maxCount : 1;
  return Math.max(0, Math.min(1, count / denom));
}

export function heatBucket(count, maxCount) {
  if (!Number.isFinite(count) || count <= 0) return 0;
  const level = heatLevel(count, maxCount);
  return Math.min(4, Math.max(1, Math.floor(level * 5)));
}

export function heatFill(bucket, color = "var(--pcal-terracotta)", steps = HEAT_STEPS) {
  const clamped = Math.max(0, Math.min(steps.length - 1, Math.trunc(bucket || 0)));
  if (clamped === 0) return "transparent";
  return `color-mix(in srgb, ${color} ${steps[clamped]}%, transparent)`;
}

// Chebyshev distance between two (row, col) cells for beUI's hover neighbor ripple.
export function chebyshevCellDistance(a, b) {
  if (!a || !b) return 99;
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

// Build 12 months for the inline Arc Month/Year Jump picker with beUI heat counts.
export function buildYearMonths(year, events) {
  const counts = new Map();
  const urgent = new Set();
  const prefix = `${pad4(year)}-`;
  for (const event of normalizeEvents(events)) {
    if (!event.date.startsWith(prefix)) continue;
    const mKey = event.date.slice(0, 7);
    counts.set(mKey, (counts.get(mKey) || 0) + 1);
    if (event.tone === "urgent") urgent.add(mKey);
  }
  let maxCount = 0;
  for (const c of counts.values()) {
    if (c > maxCount) maxCount = c;
  }
  const scaleMax = Math.max(4, maxCount);
  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const mKey = formatMonthKey(year, month);
    const count = counts.get(mKey) || 0;
    const shortLabel = new Date(Date.UTC(year, idx, 15)).toLocaleDateString("en-US", {
      month: "short",
      timeZone: "UTC",
    });
    const fullLabel = new Date(Date.UTC(year, idx, 15)).toLocaleDateString("en-US", {
      month: "long",
      timeZone: "UTC",
    });
    return {
      monthKey: mKey,
      month,
      shortLabel,
      fullLabel,
      count,
      bucket: heatBucket(count, scaleMax),
      hasUrgent: urgent.has(mKey),
    };
  });
}

export function formatDayParts(dateKey) {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return { weekday: "", month: "", day: "", year: "" };
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return {
    weekday: d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
    month: d.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }),
    shortMonth: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    day: String(parsed.day),
    year: String(parsed.year),
  };
}
