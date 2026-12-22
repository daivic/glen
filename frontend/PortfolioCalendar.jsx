import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  List,
} from "lucide-react";
import {
  availableKinds,
  buildFixedMonthGrid,
  computeMonthDirection,
  endOfWeek,
  filterEventsByKind,
  findNearestEventMonths,
  formatMonthTitle,
  groupEventsByDate,
  indexEventsByDate,
  monthFilterKinds,
  parseDateKey,
  parseMonthKey,
  pickRelevantDay,
  shiftDate,
  shiftDateByMonths,
  shiftMonth,
  startOfWeek,
} from "./calendarGrid.js";
import ArcCalendarGrid from "./ArcCalendarGrid.jsx";
import { AgendaTimeline, SelectedDayTimeline } from "./CalendarTimeline.jsx";
import "./calendar.css";

function resolveToday(today) {
  if (parseDateKey(today)) return today;
  return new Date().toLocaleDateString("sv-SE");
}

function resolveMonth(initialMonth, fallbackToday) {
  if (parseMonthKey(initialMonth)) return initialMonth;
  return fallbackToday.slice(0, 7);
}

export default function PortfolioCalendar({
  events = [],
  today,
  initialMonth,
  section,
  onOpen,
}) {
  const safeToday = useMemo(() => resolveToday(today), [today]);
  const resolvedInitialMonth = useMemo(
    () => resolveMonth(initialMonth, safeToday),
    [initialMonth, safeToday],
  );

  const [monthKey, setMonthKey] = useState(resolvedInitialMonth);
  const [shownMonth, setShownMonth] = useState(resolvedInitialMonth);
  const [direction, setDirection] = useState(0);
  const [view, setView] = useState("month");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeKind, setActiveKind] = useState("all");
  const [selectedDate, setSelectedDate] = useState(() =>
    pickRelevantDay(resolvedInitialMonth, events, safeToday),
  );

  // Ported from uiarc Calendar: derive chronological direction from month transitions.
  if (shownMonth !== monthKey) {
    setShownMonth(monthKey);
    setDirection(computeMonthDirection(shownMonth, monthKey));
  }

  const manualPickRef = useRef(false);
  const prevSectionRef = useRef(section);
  const sectionResetRef = useRef(false);
  const pendingFocusDateRef = useRef(null);
  const cellRefs = useRef(new Map());

  const allKinds = useMemo(() => availableKinds(events), [events]);

  // Reset active filter if the dataset no longer contains that kind.
  useEffect(() => {
    if (activeKind !== "all" && !allKinds.some((k) => k.kind === activeKind)) {
      setActiveKind("all");
    }
  }, [allKinds, activeKind]);

  const filterKinds = useMemo(
    () => monthFilterKinds(events, monthKey, activeKind),
    [events, monthKey, activeKind],
  );
  const showFilters = filterKinds.length >= 2 || activeKind !== "all";

  const visibleEvents = useMemo(
    () => filterEventsByKind(events, activeKind),
    [events, activeKind],
  );

  const eventsByDate = useMemo(
    () => indexEventsByDate(visibleEvents),
    [visibleEvents],
  );

  const monthGroups = useMemo(
    () => groupEventsByDate(visibleEvents, monthKey),
    [visibleEvents, monthKey],
  );

  const monthEventCount = useMemo(
    () => monthGroups.reduce((acc, g) => acc + g.events.length, 0),
    [monthGroups],
  );

  const totalInMonthBeforeFilter = useMemo(() => {
    if (activeKind === "all") return monthEventCount;
    return groupEventsByDate(events, monthKey).reduce(
      (acc, g) => acc + g.events.length,
      0,
    );
  }, [activeKind, events, monthKey, monthEventCount]);

  const nearestMonths = useMemo(
    () => findNearestEventMonths(monthKey, visibleEvents),
    [monthKey, visibleEvents],
  );

  // Ported from uiarc Calendar: fixed 6-week grid keeps viewport height stable.
  const weeks = useMemo(() => buildFixedMonthGrid(monthKey), [monthKey]);

  // Sync when initialMonth prop changes externally (e.g. parent month change).
  useEffect(() => {
    setMonthKey(resolvedInitialMonth);
    setPickerOpen(false);
    manualPickRef.current = false;
    setSelectedDate(
      pickRelevantDay(resolvedInitialMonth, visibleEvents, safeToday),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedInitialMonth]);

  // Reset filter and selected day when switching calendar sections, preserving the current month.
  useEffect(() => {
    if (prevSectionRef.current === section) return;
    prevSectionRef.current = section;
    manualPickRef.current = false;
    sectionResetRef.current = true;
    setPickerOpen(false);
    setActiveKind("all");
    setSelectedDate(pickRelevantDay(monthKey, events, safeToday));
  }, [section, monthKey, events, safeToday]);

  // When events arrive or filter changes, auto-select a relevant day unless the user manually picked a date in this month.
  useEffect(() => {
    if (sectionResetRef.current) {
      if (activeKind !== "all") return;
      sectionResetRef.current = false;
      setSelectedDate(pickRelevantDay(monthKey, visibleEvents, safeToday));
      return;
    }
    const inCurrentMonth =
      typeof selectedDate === "string" && selectedDate.startsWith(monthKey + "-");
    const hasEventsOnSelected =
      inCurrentMonth && (eventsByDate.get(selectedDate)?.length || 0) > 0;

    if (!inCurrentMonth || (!manualPickRef.current && !hasEventsOnSelected)) {
      setSelectedDate(pickRelevantDay(monthKey, visibleEvents, safeToday));
    }
  }, [monthKey, visibleEvents, eventsByDate, safeToday, selectedDate, activeKind]);

  // Apply programmatic keyboard focus after month switches.
  useEffect(() => {
    const target = pendingFocusDateRef.current;
    if (!target || pickerOpen) return;
    const node = cellRefs.current.get(target);
    if (node) {
      node.focus();
      pendingFocusDateRef.current = null;
    }
  }, [monthKey, selectedDate, view, pickerOpen]);

  function navigateToMonth(nextMonth) {
    if (!parseMonthKey(nextMonth)) return;
    manualPickRef.current = false;
    setPickerOpen(false);
    setMonthKey(nextMonth);
    setSelectedDate(pickRelevantDay(nextMonth, visibleEvents, safeToday));
  }

  function handlePrevMonth() {
    navigateToMonth(shiftMonth(monthKey, -1));
  }

  function handleNextMonth() {
    navigateToMonth(shiftMonth(monthKey, 1));
  }

  function handleToday() {
    const todayMonth = safeToday.slice(0, 7);
    manualPickRef.current = true;
    setPickerOpen(false);
    setMonthKey(todayMonth);
    setSelectedDate(safeToday);
  }

  function handleSelectDate(dateKey, moveFocus = false) {
    if (!parseDateKey(dateKey)) return;
    manualPickRef.current = true;
    const targetMonth = dateKey.slice(0, 7);
    if (targetMonth !== monthKey) {
      setMonthKey(targetMonth);
    }
    setSelectedDate(dateKey);
    if (moveFocus) {
      pendingFocusDateRef.current = dateKey;
      const existing = cellRefs.current.get(dateKey);
      if (existing && targetMonth === monthKey) {
        existing.focus();
        pendingFocusDateRef.current = null;
      }
    }
  }

  function handleGridKeyDown(event, cellDate) {
    let nextDate = null;
    switch (event.key) {
      case "ArrowLeft":
        nextDate = shiftDate(cellDate, -1);
        break;
      case "ArrowRight":
        nextDate = shiftDate(cellDate, 1);
        break;
      case "ArrowUp":
        nextDate = shiftDate(cellDate, -7);
        break;
      case "ArrowDown":
        nextDate = shiftDate(cellDate, 7);
        break;
      case "Home":
        nextDate = startOfWeek(cellDate);
        break;
      case "End":
        nextDate = endOfWeek(cellDate);
        break;
      case "PageUp":
        nextDate = shiftDateByMonths(cellDate, event.shiftKey ? -12 : -1);
        break;
      case "PageDown":
        nextDate = shiftDateByMonths(cellDate, event.shiftKey ? 12 : 1);
        break;
      default:
        return;
    }

    if (nextDate) {
      event.preventDefault();
      handleSelectDate(nextDate, true);
    }
  }

  function handleKindFilter(nextKind) {
    manualPickRef.current = false;
    setActiveKind(nextKind);
  }

  const selectedDayEvents = eventsByDate.get(selectedDate) || [];
  const monthTitle = formatMonthTitle(monthKey);
  const isTodaySelected =
    monthKey === safeToday.slice(0, 7) && selectedDate === safeToday;

  // Ensure roving tabindex always lands on a cell rendered in the current grid.
  const gridHasSelected = weeks.some((row) =>
    row.some((cell) => cell.date === selectedDate),
  );
  const focusDate = gridHasSelected ? selectedDate : `${monthKey}-01`;

  return (
    <section
      className="pcal"
      data-cal-root=""
      data-cal-section={section || ""}
      aria-label={section ? `${section} calendar` : "Portfolio calendar"}
    >
      <div className="pcalHeader">
        <div className="pcalTitleGroup">
          <div className="pcalMonthTriggerWrap">
            <h2 className="pcalMonthTitle" data-cal-month={monthKey}>
              {monthTitle}
            </h2>
            {view === "month" ? (
              <button
                type="button"
                className={`pcalMonthJumpToggle ${pickerOpen ? "is-open" : ""}`.trim()}
                data-cal-jump-toggle=""
                aria-expanded={pickerOpen}
                aria-label={
                  pickerOpen
                    ? "Close month and year picker"
                    : `Jump to another month or year from ${monthTitle}`
                }
                onClick={() => setPickerOpen((open) => !open)}
              >
                <ChevronDown aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {monthEventCount > 0 ? (
            <span className="pcalMonthMeta" data-cal-month-count={monthEventCount}>
              {monthEventCount} {monthEventCount === 1 ? "event" : "events"}
            </span>
          ) : null}
          <span className="pcalSrOnly" aria-live="polite">
            {direction ? monthTitle : ""}
          </span>
        </div>

        <div className="pcalControls">
          <div className="pcalNavGroup" role="group" aria-label="Month navigation">
            <button
              type="button"
              className="pcalIconBtn"
              data-cal-nav="prev"
              aria-label="Previous month"
              onClick={handlePrevMonth}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`pcalTodayBtn ${isTodaySelected ? "is-current" : ""}`.trim()}
              data-cal-nav="today"
              onClick={handleToday}
            >
              Today
            </button>
            <button
              type="button"
              className="pcalIconBtn"
              data-cal-nav="next"
              aria-label="Next month"
              onClick={handleNextMonth}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>

          <div className="pcalViewToggle" role="group" aria-label="Calendar view">
            <button
              type="button"
              className={`pcalViewBtn ${view === "month" ? "is-active" : ""}`.trim()}
              data-cal-view="month"
              aria-pressed={view === "month"}
              onClick={() => setView("month")}
            >
              <CalendarDays aria-hidden="true" />
              <span>Month</span>
            </button>
            <button
              type="button"
              className={`pcalViewBtn ${view === "agenda" ? "is-active" : ""}`.trim()}
              data-cal-view="agenda"
              aria-pressed={view === "agenda"}
              onClick={() => {
                setPickerOpen(false);
                setView("agenda");
              }}
            >
              <List aria-hidden="true" />
              <span>Agenda</span>
            </button>
          </div>
        </div>
      </div>

      {showFilters ? (
        <div
          className="pcalFilters"
          role="group"
          aria-label="Filter events by type"
          data-cal-filters=""
        >
          <button
            type="button"
            className={`pcalFilterBtn ${activeKind === "all" ? "is-active" : ""}`.trim()}
            data-cal-filter="all"
            aria-pressed={activeKind === "all"}
            onClick={() => handleKindFilter("all")}
          >
            All
          </button>
          {filterKinds.map((item) => (
            <button
              key={item.kind}
              type="button"
              className={`pcalFilterBtn kind-${item.kind} ${
                activeKind === item.kind ? "is-active" : ""
              }`.trim()}
              data-cal-filter={item.kind}
              aria-pressed={activeKind === item.kind}
              onClick={() => handleKindFilter(item.kind)}
            >
              <span className="pcalFilterDot" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      {view === "month" ? (
        <div className="pcalSplit">
          <ArcCalendarGrid
            monthKey={monthKey}
            monthTitle={monthTitle}
            direction={direction}
            weeks={weeks}
            eventsByDate={eventsByDate}
            visibleEvents={visibleEvents}
            safeToday={safeToday}
            selectedDate={selectedDate}
            focusDate={focusDate}
            cellRefs={cellRefs}
            pickerOpen={pickerOpen}
            onClosePicker={() => setPickerOpen(false)}
            onJumpMonth={navigateToMonth}
            onSelectDate={handleSelectDate}
            onGridKeyDown={handleGridKeyDown}
          />

          <SelectedDayTimeline
            selectedDate={selectedDate}
            safeToday={safeToday}
            selectedDayEvents={selectedDayEvents}
            monthGroups={monthGroups}
            monthEventCount={monthEventCount}
            activeKind={activeKind}
            totalInMonthBeforeFilter={totalInMonthBeforeFilter}
            nearestMonths={nearestMonths}
            onJumpMonth={navigateToMonth}
            onResetKind={() => handleKindFilter("all")}
            onSelectDate={handleSelectDate}
            onOpen={onOpen}
          />
        </div>
      ) : (
        <AgendaTimeline
          monthGroups={monthGroups}
          monthEventCount={monthEventCount}
          safeToday={safeToday}
          activeKind={activeKind}
          totalInMonthBeforeFilter={totalInMonthBeforeFilter}
          nearestMonths={nearestMonths}
          onJumpMonth={navigateToMonth}
          onResetKind={() => handleKindFilter("all")}
          onOpen={onOpen}
        />
      )}
    </section>
  );
}
