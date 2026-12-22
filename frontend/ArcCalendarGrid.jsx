// ArcCalendarGrid: Ported from uiarc Calendar (https://uiarc.dev/r/calendar.json, MIT)
// and beUI Heat Calendar (https://beui.dev/r/heat-calendar.json, MIT).
// See THIRD_PARTY_LICENSES.md for full upstream attribution and license texts.

import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  HEAT_LIFT,
  HEAT_STEPS,
  HEAT_WASH_STEPS,
  WEEKDAYS_NARROW,
  WEEKDAYS_SHORT,
  buildYearMonths,
  chebyshevCellDistance,
  computeSelectionHandoff,
  formatDayHeading,
  gridCellIndex,
  heatBucket,
  heatFill,
  parseMonthKey,
  summarizeDayByKind,
} from "./calendarGrid.js";

/** Ported from beUI lib/hooks/use-hover-capable.ts */
function useHoverCapable() {
  const [canHover, setCanHover] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return canHover;
}

/** Respects prefers-reduced-motion for JS-computed delays and hover lift. */
function useReducedMotionPref() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/**
 * Ported from uiarc Calendar SelectionDisc:
 * Positioned by (col, row) coordinates rather than DOM measurement so the
 * terracotta disc glides on a straight line between any two dates in the
 * 6-week grid and retargets mid-flight on rapid picks.
 */
function SelectionDisc({ cellIndex, reduced }) {
  const visible = cellIndex >= 0;
  const col = visible ? cellIndex % 7 : 0;
  const row = visible ? Math.floor(cellIndex / 7) : 0;

  return (
    <span
      className={`pcalSelectionDisc ${visible ? "is-visible" : ""} ${
        reduced ? "is-reduced" : ""
      }`.trim()}
      style={{
        "--arc-col": col,
        "--arc-row": row,
      }}
      aria-hidden="true"
    >
      <span className="pcalSelectionDiscFill" />
    </span>
  );
}

/**
 * Inline Arc Month/Year Jump panel (no <select> dropdown).
 * Replaces the 6-week day grid in place inside the fixed-height viewport
 * so switching months or years causes zero layout shift.
 */
function ArcMonthYearJump({
  monthKey,
  events,
  onSelectMonth,
  onClose,
}) {
  const parsed = parseMonthKey(monthKey) || { year: 2026, month: 1 };
  const [pickerYear, setPickerYear] = useState(parsed.year);

  useEffect(() => {
    setPickerYear(parsed.year);
  }, [parsed.year]);

  const months = useMemo(
    () => buildYearMonths(pickerYear, events),
    [pickerYear, events],
  );

  const quickYears = useMemo(() => {
    const years = new Set([parsed.year - 1, parsed.year, parsed.year + 1, pickerYear]);
    for (const ev of events) {
      if (typeof ev?.date === "string" && ev.date.length >= 4) {
        const y = Number(ev.date.slice(0, 4));
        if (Number.isFinite(y) && y >= 1990 && y <= 2100) years.add(y);
      }
    }
    return Array.from(years)
      .sort((a, b) => a - b)
      .slice(0, 5);
  }, [events, parsed.year, pickerYear]);

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  return (
    <div
      className="pcalJumpPanel"
      role="dialog"
      aria-label="Jump to month and year"
      data-cal-jump-panel=""
      onKeyDown={handleKeyDown}
    >
      <div className="pcalJumpYearBar">
        <button
          type="button"
          className="pcalJumpYearStep"
          aria-label="Previous year"
          data-cal-year-nav="prev"
          onClick={() => setPickerYear((y) => y - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>

        <div className="pcalJumpYearPills" role="group" aria-label="Select year">
          {quickYears.map((y) => (
            <button
              key={y}
              type="button"
              className={`pcalJumpYearChip ${y === pickerYear ? "is-active" : ""}`.trim()}
              aria-pressed={y === pickerYear}
              data-cal-year={y}
              onClick={() => setPickerYear(y)}
            >
              {y}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="pcalJumpYearStep"
          aria-label="Next year"
          data-cal-year-nav="next"
          onClick={() => setPickerYear((y) => y + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>

      <div className="pcalJumpMonthGrid" role="grid" aria-label={`Months in ${pickerYear}`}>
        {months.map((m) => {
          const isCurrent = m.monthKey === monthKey;
          const wash =
            !isCurrent && m.bucket > 0
              ? heatFill(m.bucket, "var(--pcal-terracotta)", HEAT_WASH_STEPS)
              : undefined;
          return (
            <button
              key={m.monthKey}
              type="button"
              className={`pcalJumpMonthBtn ${isCurrent ? "is-current" : ""} ${
                m.count > 0 ? "has-activity" : ""
              }`.trim()}
              style={wash ? { "--heat-bg": wash } : undefined}
              data-cal-jump-month={m.monthKey}
              aria-label={`${m.fullLabel} ${pickerYear}${
                m.count > 0 ? `, ${m.count} ${m.count === 1 ? "event" : "events"}` : ""
              }`}
              aria-current={isCurrent ? "date" : undefined}
              onClick={() => {
                onSelectMonth(m.monthKey);
                onClose();
              }}
            >
              <span className="pcalJumpMonthName">{m.shortLabel}</span>
              {m.count > 0 ? (
                <span className="pcalJumpMonthMeta">
                  <span
                    className={`pcalJumpMonthDot ${m.hasUrgent ? "is-urgent" : ""}`.trim()}
                    aria-hidden="true"
                  />
                  <span>{m.count}</span>
                </span>
              ) : (
                <span className="pcalJumpMonthEmpty" aria-hidden="true">
                  &ndash;
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Ported from beUI HeatCalendarLegend:
 * Hovering, focusing, or clicking any of the 5 intensity steps highlights
 * days at that level and dims non-matching days in the month grid.
 */
function HeatActivityLegend({
  activeStep,
  lockedStep,
  onHoverStep,
  onToggleStep,
  canHover,
  reduced,
  activeDayCount,
}) {
  const effectiveStep = activeStep ?? lockedStep;
  return (
    <div className="pcalHeatFooter" data-cal-heat-legend="">
      <span className="pcalHeatSummary">
        {activeDayCount > 0
          ? `${activeDayCount} active ${activeDayCount === 1 ? "day" : "days"}`
          : "Quiet month"}
      </span>
      <span
        className="pcalHeatScale"
        role="group"
        aria-label="Filter calendar highlights by daily activity intensity"
        onPointerLeave={() => onHoverStep(null)}
      >
        <span className="pcalHeatLabel">Less</span>
        {HEAT_STEPS.map((pct, bucketIdx) => {
          const isLit = effectiveStep === bucketIdx;
          const swatchBg =
            bucketIdx === 0
              ? "rgba(50, 41, 33, 0.06)"
              : heatFill(bucketIdx, "var(--pcal-terracotta)", HEAT_STEPS);
          return (
            <button
              key={pct}
              type="button"
              className={`pcalHeatSwatch ${isLit ? "is-active" : ""}`.trim()}
              style={{
                background: swatchBg,
                transform: !reduced && isLit ? "scale(1.22)" : undefined,
              }}
              aria-label={
                bucketIdx === 0
                  ? "Highlight quiet days with no events"
                  : `Highlight activity level ${bucketIdx} of 4`
              }
              aria-pressed={lockedStep === bucketIdx}
              data-cal-heat-step={bucketIdx}
              onPointerEnter={() => {
                if (canHover) onHoverStep(bucketIdx);
              }}
              onFocus={() => onHoverStep(bucketIdx)}
              onBlur={() => onHoverStep(null)}
              onClick={() => onToggleStep(bucketIdx)}
            />
          );
        })}
        <span className="pcalHeatLabel">More</span>
      </span>
    </div>
  );
}

export default function ArcCalendarGrid({
  monthKey,
  monthTitle,
  direction,
  weeks,
  eventsByDate,
  visibleEvents,
  safeToday,
  selectedDate,
  focusDate,
  cellRefs,
  pickerOpen,
  onClosePicker,
  onJumpMonth,
  onSelectDate,
  onGridKeyDown,
}) {
  const canHover = useHoverCapable();
  const reduced = useReducedMotionPref();

  // Ported from beUI HeatCalendar: pointer-hover cell for neighbor ripple
  const [hoveredCell, setHoveredCell] = useState(null);
  // Ported from beUI HeatCalendarLegend: hover/locked intensity bucket filter
  const [hoverHeatStep, setHoverHeatStep] = useState(null);
  const [lockedHeatStep, setLockedHeatStep] = useState(null);
  const activeHeatStep = hoverHeatStep ?? lockedHeatStep;

  // Reset heat filter when switching months so days are never left unexpectedly dimmed.
  useEffect(() => {
    setHoverHeatStep(null);
    setLockedHeatStep(null);
    setHoveredCell(null);
  }, [monthKey]);

  // Ported from uiarc Calendar: handoff delay so day numeral flips color as SelectionDisc passes it.
  const [lastSelected, setLastSelected] = useState(selectedDate);
  const [handoff, setHandoff] = useState({
    from: "",
    to: "",
    distance: 0,
    toDelayMs: 0,
    fromDelayMs: 0,
  });

  if (lastSelected !== selectedDate) {
    setLastSelected(selectedDate);
    setHandoff(computeSelectionHandoff(lastSelected, selectedDate));
  }

  // Compute month max daily count & active day count for beUI single-hue heat scaling.
  const { monthMaxCount, activeDayCount } = useMemo(() => {
    let maxCount = 0;
    let activeDays = 0;
    for (const week of weeks) {
      for (const cell of week) {
        if (!cell.inMonth) continue;
        const c = eventsByDate.get(cell.date)?.length || 0;
        if (c > 0) activeDays += 1;
        if (c > maxCount) maxCount = c;
      }
    }
    return { monthMaxCount: Math.max(4, maxCount), activeDayCount: activeDays };
  }, [weeks, eventsByDate]);

  const selectedCellIndex = useMemo(
    () => gridCellIndex(monthKey, selectedDate),
    [monthKey, selectedDate],
  );

  function handleToggleHeatStep(step) {
    if (lockedHeatStep === step) {
      setLockedHeatStep(null);
      setHoverHeatStep(null);
    } else {
      setLockedHeatStep(step);
    }
  }

  function numberDelayStyle(dateKey) {
    if (reduced || !handoff.distance) return undefined;
    if (dateKey === handoff.to) {
      return { "--number-delay": `${handoff.toDelayMs}ms` };
    }
    if (dateKey === handoff.from) {
      return { "--number-delay": `${handoff.fromDelayMs}ms` };
    }
    return undefined;
  }

  return (
    <div className="pcalGridWrap">
      {!pickerOpen ? (
        <div className="pcalWeekdays" aria-hidden="true">
          {WEEKDAYS_SHORT.map((dayName, idx) => (
            <div key={dayName} className="pcalWeekday">
              <span className="pcalWeekdayFull">{dayName.slice(0, 2)}</span>
              <span className="pcalWeekdayNarrow">{WEEKDAYS_NARROW[idx]}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="pcalMonthViewport" data-picker-open={pickerOpen ? "true" : undefined}>
        {pickerOpen ? (
          <ArcMonthYearJump
            monthKey={monthKey}
            events={visibleEvents}
            onSelectMonth={onJumpMonth}
            onClose={onClosePicker}
          />
        ) : (
          <div
            key={monthKey}
            className={`pcalMonthPane ${
              !reduced && direction > 0
                ? "dir-next"
                : !reduced && direction < 0
                  ? "dir-prev"
                  : ""
            }`.trim()}
            onPointerLeave={() => setHoveredCell(null)}
          >
            <SelectionDisc cellIndex={selectedCellIndex} reduced={reduced} />

            <div
              className="pcalGrid"
              role="grid"
              aria-label={monthTitle}
              data-cal-grid=""
            >
              {weeks.map((week, rowIdx) => (
                <div key={week[0].date || rowIdx} className="pcalWeek" role="row">
                  {week.map((cell) => {
                    const dayEvents = eventsByDate.get(cell.date) || [];
                    const summary = summarizeDayByKind(dayEvents);
                    const isToday = cell.date === safeToday;
                    const isSelected = cell.date === selectedDate;
                    const bucket = heatBucket(summary.total, monthMaxCount);
                    const heatBg =
                      cell.inMonth && !isSelected && bucket > 0
                        ? heatFill(bucket, "var(--pcal-terracotta)", HEAT_WASH_STEPS)
                        : undefined;

                    // Ported from beUI HeatCalendar: legend dimming + Chebyshev neighbor ripple
                    const isDimmed =
                      activeHeatStep !== null && bucket !== activeHeatStep;
                    const dist = hoveredCell
                      ? chebyshevCellDistance(hoveredCell, cell)
                      : 99;
                    const lift =
                      !reduced && canHover && dist < HEAT_LIFT.length && !isSelected
                        ? HEAT_LIFT[dist]
                        : 1;

                    const summaryText =
                      summary.total === 0
                        ? "no events"
                        : `${summary.total} ${
                            summary.total === 1 ? "event" : "events"
                          }: ${summary.groups.map((g) => g.label).join(", ")}`;
                    const ariaLabel = `${formatDayHeading(cell.date)}${
                      isToday ? ", Today" : ""
                    }, ${summaryText}`;

                    const cellClass = [
                      "pcalCell",
                      cell.inMonth ? "in-month" : "out-month",
                      isToday ? "is-today" : "",
                      isSelected ? "is-selected" : "",
                      summary.total > 0 ? "has-events" : "",
                      summary.hasUrgent ? "has-urgent" : "",
                      isDimmed ? "is-heat-dim" : "",
                    ]
                      .filter(Boolean)
                      .join(" ");

                    const cellStyle = {
                      ...numberDelayStyle(cell.date),
                      ...(heatBg ? { "--heat-bg": heatBg } : null),
                      ...(lift > 1 ? { "--cell-lift": lift } : null),
                    };

                    return (
                      <div key={cell.date} className="pcalCellSlot" role="gridcell">
                        <button
                          ref={(node) => {
                            if (node) cellRefs.current.set(cell.date, node);
                            else cellRefs.current.delete(cell.date);
                          }}
                          type="button"
                          className={cellClass}
                          style={Object.keys(cellStyle).length > 0 ? cellStyle : undefined}
                          data-cal-date={cell.date}
                          data-cal-count={summary.total}
                          data-heat-bucket={bucket}
                          tabIndex={cell.date === focusDate ? 0 : -1}
                          aria-selected={isSelected}
                          aria-current={isToday ? "date" : undefined}
                          aria-label={ariaLabel}
                          onPointerEnter={() => {
                            if (canHover) setHoveredCell({ row: cell.row, col: cell.col });
                          }}
                          onClick={() => onSelectDate(cell.date, false)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape" && lockedHeatStep !== null) {
                              e.preventDefault();
                              setLockedHeatStep(null);
                              return;
                            }
                            onGridKeyDown(e, cell.date);
                          }}
                        >
                          <span className="pcalDayNum">{cell.day}</span>
                          {summary.total > 0 ? (
                            <span className="pcalCellMarkers" aria-hidden="true">
                              {summary.groups.slice(0, 3).map((group) => (
                                <span
                                  key={group.kind}
                                  className={`pcalDot kind-${group.kind} ${
                                    group.hasUrgent ? "is-urgent" : ""
                                  }`.trim()}
                                />
                              ))}
                              {summary.total >= 4 ? (
                                <span className="pcalCellBadgeCount">
                                  {summary.total}
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="pcalCellMarkers is-empty" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {!pickerOpen ? (
        <HeatActivityLegend
          activeStep={hoverHeatStep}
          lockedStep={lockedHeatStep}
          onHoverStep={setHoverHeatStep}
          onToggleStep={handleToggleHeatStep}
          canHover={canHover}
          reduced={reduced}
          activeDayCount={activeDayCount}
        />
      ) : null}
    </div>
  );
}
