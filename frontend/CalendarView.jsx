import React, { useMemo } from "react";
import { CalendarDays, LayoutGrid, List, Plus } from "lucide-react";
import { today } from "./common";
import PortfolioCalendar from "./PortfolioCalendar.jsx";
import { buildCalendarEvents } from "./calendarData.js";
import "./calendarView.css";

export const HOST_CALENDAR_SECTIONS = new Set([
  "Overview",
  "Listings",
  "Tenants",
  "Applications",
  "Leases",
  "Payments",
  "Books",
  "Expenses",
  "Maintenance",
  "Documents",
]);

export const RENTER_CALENDAR_SECTIONS = new Set([
  "Applications",
  "Leases",
  "Payments",
  "Maintenance",
  "Documents",
]);

export const COMPLEX_CALENDAR_TABS = new Set([
  "Units",
  "Rent roll",
  "Leasing",
  "Listings",
  "Maintenance",
  "Expenses",
  "Documents",
]);

const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

function isYearMonth(value) {
  return typeof value === "string" && YEAR_MONTH_RE.test(value);
}

export function isCalendarSupported({ host, page, activeComplex, complexTab }) {
  if (host && activeComplex) {
    return COMPLEX_CALENDAR_TABS.has(complexTab);
  }
  if (host) {
    return HOST_CALENDAR_SECTIONS.has(page);
  }
  return RENTER_CALENDAR_SECTIONS.has(page);
}

export function resolveInitialCalendarMonth({
  page,
  activeComplex,
  selected,
  period,
  filter,
  today: businessToday = today,
}) {
  const fallback =
    typeof businessToday === "string" && businessToday.length >= 7
      ? businessToday.slice(0, 7)
      : new Date().toLocaleDateString("sv-SE").slice(0, 7);

  if (page === "Overview" || activeComplex) {
    return isYearMonth(selected) ? selected : fallback;
  }
  if (page === "Payments") {
    return isYearMonth(period) ? period : fallback;
  }
  if (page === "Expenses" || page === "Maintenance") {
    if (isYearMonth(filter)) return filter;
    if (isYearMonth(period)) return period;
    return fallback;
  }
  return fallback;
}

function calendarReturnMeta(section) {
  if (section === "Overview") {
    return { label: "Dashboard", Icon: LayoutGrid };
  }
  if (
    section === "Books" ||
    section === "Units" ||
    section === "Rent roll" ||
    section === "Leasing"
  ) {
    return { label: section, Icon: List };
  }
  return { label: "List", Icon: List };
}

export function CalendarViewToggle({ active, onToggle, section }) {
  const { label: returnLabel, Icon: ReturnIcon } = calendarReturnMeta(section);
  const Icon = active ? ReturnIcon : CalendarDays;
  const visibleLabel = active ? returnLabel : "Calendar";
  return (
    <button
      type="button"
      className="calViewToggle"
      aria-label={active ? `${returnLabel} – exit calendar` : "Calendar"}
      aria-pressed={Boolean(active)}
      title={
        active
          ? `Return to ${returnLabel.toLowerCase()}`
          : "Switch to calendar view"
      }
      onClick={onToggle}
    >
      <Icon size={15} aria-hidden="true" />
      <span>{visibleLabel}</span>
    </button>
  );
}

export default function CalendarView({
  ctx,
  section,
  initialMonth,
  action,
}) {
  const events = useMemo(
    () => buildCalendarEvents(ctx, section, today),
    [ctx, section, today],
  );
  const resolvedMonth = isYearMonth(initialMonth)
    ? initialMonth
    : today.slice(0, 7);

  return (
    <div className="calView" data-section={section}>
      {action && (
        <div className="calViewBar">
          <button
            type="button"
            className="secondary calViewAction"
            onClick={action.onClick}
          >
            <Plus size={14} aria-hidden="true" />
            <span>{action.label}</span>
          </button>
        </div>
      )}
      <PortfolioCalendar
        events={events}
        today={today}
        initialMonth={resolvedMonth}
        section={section}
        onOpen={ctx.open}
      />
    </div>
  );
}
