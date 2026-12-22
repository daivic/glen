import { SHORT_MONTHS, formatMonthLabel, parseMonth } from "./monthPickerModel.js";

export const OVERVIEW_PERIODS = ["Month", "Year to date", "Last 12 months"];
export const DEFAULT_OVERVIEW_PERIOD = "Month";

const OVERDUE_RENT_RANGE_RE = /^Overdue rent:(\d{4}-\d{2})\.\.(\d{4}-\d{2})$/;

export function normalizeOverviewPeriod(period) {
  return OVERVIEW_PERIODS.includes(period) ? period : DEFAULT_OVERVIEW_PERIOD;
}

export function resolveOverviewSelected({ period, pickedMonth, currentMonth }) {
  const activePeriod = normalizeOverviewPeriod(period);
  if (activePeriod === "Month" && parseMonth(pickedMonth)) {
    return pickedMonth;
  }
  return currentMonth;
}

export function formatOverviewMonthButton({ pickedMonth, currentMonth }) {
  const picked = parseMonth(pickedMonth);
  const current = parseMonth(currentMonth);

  if (!picked || (current && pickedMonth === currentMonth)) {
    const full = current ? formatMonthLabel(currentMonth, "long") : "";
    return {
      label: "Month",
      ariaLabel: full ? `Month, ${full}` : "Month",
      isCurrent: true,
    };
  }

  const shortMonth = SHORT_MONTHS[picked.monthIndex];
  const fullLabel = formatMonthLabel(pickedMonth, "long");
  const sameYear = current && picked.year === current.year;

  return {
    label: sameYear ? shortMonth : `${shortMonth} ${picked.year}`,
    ariaLabel: fullLabel,
    isCurrent: false,
  };
}

export function parsePaymentsOverdueRentDrill(filterArg) {
  if (typeof filterArg !== "string") return null;
  const match = OVERDUE_RENT_RANGE_RE.exec(filterArg);
  if (!match) return null;
  const [, start, end] = match;
  if (!parseMonth(start) || !parseMonth(end) || start > end) return null;
  return {
    rentOnly: true,
    period: `${start}..${end}`,
    filter: "Overdue",
  };
}

export function resolveOverviewOverduePaymentsDrill({
  host,
  fromPage,
  targetPage,
  filterArg,
}) {
  if (!host || fromPage !== "Overview" || targetPage !== "Payments") {
    return null;
  }
  return parsePaymentsOverdueRentDrill(filterArg);
}
