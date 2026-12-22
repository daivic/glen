export const MIN_AUTOPAY_DAY = 1;
export const MAX_AUTOPAY_DAY = 28;
export const STORAGE_PREFIX = "glen:demo-autopay:v1";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function roundCents(value) {
  return Math.round(value * 100) / 100;
}

export function clampAutopayDay(day) {
  const n = Number.parseInt(String(day), 10);
  if (!Number.isFinite(n)) return MIN_AUTOPAY_DAY;
  return Math.min(MAX_AUTOPAY_DAY, Math.max(MIN_AUTOPAY_DAY, n));
}

export function formatOrdinalDay(day) {
  const d = clampAutopayDay(day);
  const mod100 = d % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${d}th`;
  const mod10 = d % 10;
  if (mod10 === 1) return `${d}st`;
  if (mod10 === 2) return `${d}nd`;
  if (mod10 === 3) return `${d}rd`;
  return `${d}th`;
}

export function parseIsoDate(iso) {
  if (typeof iso !== "string") return null;
  const match = ISO_DATE_RE.exec(iso.slice(0, 10));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatIsoDate(year, month, day) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function nextRecurringDateOnOrAfter(todayIso, recurringDay) {
  const parsed = parseIsoDate(todayIso);
  if (!parsed) return null;
  const day = clampAutopayDay(recurringDay);
  const thisMonth = formatIsoDate(parsed.year, parsed.month, day);
  if (thisMonth >= todayIso.slice(0, 10)) return thisMonth;
  const nextMonth = parsed.month === 12 ? 1 : parsed.month + 1;
  const nextYear = parsed.month === 12 ? parsed.year + 1 : parsed.year;
  return formatIsoDate(nextYear, nextMonth, day);
}

export function unpaidRentCharges(charges) {
  if (!Array.isArray(charges)) return [];
  return charges
    .filter((c) => {
      if (!c || c.payment_type !== "Rent") return false;
      if (c.payment_status === "CHECKOUT" && c.ach_state === "processing") {
        return false;
      }
      if (!parseIsoDate(c.payment_date)) return false;
      const due = Number(c.resident_due);
      return Number.isFinite(due) && roundCents(due) > 0;
    })
    .sort(
      (a, b) =>
        a.payment_date.slice(0, 10).localeCompare(b.payment_date.slice(0, 10)) ||
        String(a.payment_id ?? "").localeCompare(String(b.payment_id ?? "")),
    );
}

export function defaultAutopayDay(charges, todayIso) {
  const todayKey = typeof todayIso === "string" ? todayIso.slice(0, 10) : "";
  const upcoming = unpaidRentCharges(charges).find(
    (c) => !todayKey || c.payment_date.slice(0, 10) >= todayKey,
  );
  const parsed = upcoming ? parseIsoDate(upcoming.payment_date) : null;
  return parsed ? clampAutopayDay(parsed.day) : MIN_AUTOPAY_DAY;
}

export function previewNextAutopay({ charges, recurringDay, today }) {
  const day = clampAutopayDay(recurringDay);
  const todayParsed = parseIsoDate(today);
  const todayKey = todayParsed
    ? formatIsoDate(todayParsed.year, todayParsed.month, todayParsed.day)
    : null;

  const rent = unpaidRentCharges(charges);
  const upcoming = todayKey
    ? rent.filter((c) => c.payment_date.slice(0, 10) >= todayKey)
    : rent;

  let matchedMonth = null;
  let scheduledDate = null;

  for (const charge of upcoming) {
    const parsed = parseIsoDate(charge.payment_date);
    if (!parsed) continue;
    const candidate = formatIsoDate(parsed.year, parsed.month, day);
    if (!todayKey || candidate >= todayKey) {
      matchedMonth = `${String(parsed.year).padStart(4, "0")}-${String(parsed.month).padStart(2, "0")}`;
      scheduledDate = candidate;
      break;
    }
  }

  if (!matchedMonth) {
    return {
      hasUpcomingCharge: false,
      amount: null,
      scheduledDate: todayKey ? nextRecurringDateOnOrAfter(todayKey, day) : null,
      dueDate: null,
      afterDueDate: false,
      recurringDay: day,
      chargeCount: 0,
    };
  }

  const monthCharges = upcoming.filter((c) =>
    c.payment_date.startsWith(matchedMonth),
  );
  const amountCents = monthCharges.reduce(
    (sum, c) => sum + Math.round(Number(c.resident_due) * 100),
    0,
  );
  const dueDate = monthCharges[0].payment_date.slice(0, 10);

  return {
    hasUpcomingCharge: true,
    amount: amountCents / 100,
    scheduledDate,
    dueDate,
    afterDueDate: scheduledDate > dueDate,
    recurringDay: day,
    chargeCount: monthCharges.length,
  };
}

export function getLeaseId(lease) {
  const raw = lease?.lease_id ?? lease?.id ?? "";
  return String(raw).trim();
}

export function storageKey(userId, leaseId) {
  const u = String(userId ?? "").trim();
  const l = String(leaseId ?? "").trim();
  if (!u || !l) return null;
  return `${STORAGE_PREFIX}:${u}:${l}`;
}

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadAutopayConfig(userId, leaseId, storage) {
  const key = storageKey(userId, leaseId);
  const store = resolveStorage(storage);
  if (!key || !store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const day = Number.parseInt(String(parsed.day), 10);
    if (!Number.isFinite(day) || day < MIN_AUTOPAY_DAY || day > MAX_AUTOPAY_DAY) {
      return null;
    }
    return {
      day,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export function saveAutopayConfig(userId, leaseId, config, storage) {
  const key = storageKey(userId, leaseId);
  const store = resolveStorage(storage);
  if (!key || !store) return null;
  const payload = {
    day: clampAutopayDay(config?.day),
    updatedAt: typeof config?.updatedAt === "string" ? config.updatedAt : "",
  };
  try {
    store.setItem(key, JSON.stringify(payload));
    return payload;
  } catch {
    return null;
  }
}

export function clearAutopayConfig(userId, leaseId, storage) {
  const key = storageKey(userId, leaseId);
  const store = resolveStorage(storage);
  if (!key || !store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
