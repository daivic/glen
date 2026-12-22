export const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const YM_RE = /^(\d{4})-(\d{2})$/;

export function parseMonth(ym) {
  const m = YM_RE.exec(String(ym || ""));
  if (!m) return null;
  const year = Number(m[1]);
  const monthIndex = Number(m[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return null;
  return { year, monthIndex };
}

export function toYearMonth(year, monthIndex) {
  const m = String(monthIndex + 1).padStart(2, "0");
  return `${year}-${m}`;
}

export function shiftMonth(ym, delta) {
  const parsed = parseMonth(ym);
  if (!parsed) return ym;
  const total = parsed.year * 12 + parsed.monthIndex + delta;
  const year = Math.floor(total / 12);
  const monthIndex = ((total % 12) + 12) % 12;
  return toYearMonth(year, monthIndex);
}

export function formatMonthLabel(ym, style = "long") {
  const parsed = parseMonth(ym);
  if (!parsed) return String(ym || "");
  const d = new Date(Date.UTC(parsed.year, parsed.monthIndex, 1, 12, 0, 0));
  return d.toLocaleDateString("en-US", {
    month: style === "short" ? "short" : "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function monthBounds(maxMonth, lookbackYears = 5) {
  const parsed = parseMonth(maxMonth);
  if (!parsed) {
    const now = new Date();
    const y = now.getFullYear();
    return {
      minYear: y - lookbackYears,
      maxYear: y,
      minMonth: `${y - lookbackYears}-01`,
      maxMonth: toYearMonth(y, now.getMonth()),
    };
  }
  const minYear = parsed.year - lookbackYears;
  return {
    minYear,
    maxYear: parsed.year,
    minMonth: `${minYear}-01`,
    maxMonth,
  };
}

export function canStepMonth(current, delta, { minMonth, maxMonth }) {
  const next = shiftMonth(current, delta);
  if (!parseMonth(next)) return false;
  if (minMonth && next < minMonth) return false;
  if (maxMonth && next > maxMonth) return false;
  return true;
}

export function buildYearGrid(year, { selected, minMonth, maxMonth }) {
  return SHORT_MONTHS.map((shortLabel, idx) => {
    const value = toYearMonth(year, idx);
    const disabled =
      (Boolean(minMonth) && value < minMonth) ||
      (Boolean(maxMonth) && value > maxMonth);
    return {
      value,
      shortLabel,
      fullLabel: formatMonthLabel(value, "long"),
      selected: value === selected,
      disabled,
    };
  });
}
