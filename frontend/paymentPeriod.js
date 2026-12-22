import { agencyDue, roundCents } from "./collectionsChart.js";
import { label } from "./finance.js";

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_RANGE_RE = /^(\d{4}-(?:0[1-9]|1[0-2]))\.\.(\d{4}-(?:0[1-9]|1[0-2]))$/;

export function isMonthPeriod(period) {
  return typeof period === "string" && MONTH_KEY_RE.test(period);
}

export function parsePeriodRange(period) {
  if (typeof period !== "string") return null;
  const match = MONTH_RANGE_RE.exec(period);
  if (!match) return null;
  const [, start, end] = match;
  if (start > end) return null;
  return { start, end };
}

export function isPeriodRange(period) {
  return parsePeriodRange(period) !== null;
}

export function monthInputValue(period) {
  return isMonthPeriod(period) ? period : "";
}

export function formatPeriodRangeLabel(period) {
  const range = parsePeriodRange(period);
  if (!range) return "";
  if (range.start === range.end) return label(range.end, true);
  const sameYear = range.start.slice(0, 4) === range.end.slice(0, 4);
  return `${label(range.start, !sameYear)} – ${label(range.end, true)}`;
}

export function matchesPeriod(dateStr, period) {
  if (period === "All dates") return true;
  if (typeof dateStr !== "string" || dateStr.length < 7) return false;
  const range = parsePeriodRange(period);
  if (range) {
    const monthKey = dateStr.slice(0, 7);
    return (
      MONTH_KEY_RE.test(monthKey) &&
      monthKey >= range.start &&
      monthKey <= range.end
    );
  }
  if (isMonthPeriod(period)) {
    return dateStr.startsWith(period);
  }
  return false;
}

export function isCancelledCharge(charge) {
  const status = String(
    charge?.payment_status ?? charge?.status ?? "",
  ).toUpperCase();
  return status === "CANCELLED";
}

export function chargeDueBalance(charge, { host = false } = {}) {
  const residentDue = roundCents(charge?.resident_due);
  const agencyBalance = host ? agencyDue(charge) : 0;
  return roundCents(residentDue + agencyBalance);
}

export function isOverdueRentRangeDrill({
  host = false,
  rentOnly = false,
  filter = "All",
  period = "All dates",
} = {}) {
  return Boolean(
    host && rentOnly && filter === "Overdue" && isPeriodRange(period),
  );
}

export function matchesOverdueRentRange(
  charge,
  { period, asOf, host = true } = {},
) {
  if (!charge || isCancelledCharge(charge)) return false;
  if (charge.payment_type !== "Rent") return false;
  if (typeof charge.payment_date !== "string" || !asOf) return false;
  if (!matchesPeriod(charge.payment_date, period)) return false;
  if (!(charge.payment_date < asOf)) return false;
  return chargeDueBalance(charge, { host }) > 0;
}
