import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  FileText,
  Files,
  Home,
  KeyRound,
  Megaphone,
  ReceiptText,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  KIND_META,
  displayEventStatus,
  formatAgendaDateHeading,
  formatDayHeading,
  formatDayParts,
  formatEventAmount,
  formatShortMonth,
  shouldShowAgendaGroupCount,
  summarizeDayByKind,
} from "./calendarGrid.js";

const KIND_ICONS = {
  rent: Home,
  payment: Wallet,
  lease: KeyRound,
  application: Files,
  maintenance: Wrench,
  bill: ReceiptText,
  expense: ReceiptText,
  listing: Megaphone,
  document: FileText,
};

function toneClass(tone) {
  if (tone === "urgent") return "is-urgent";
  if (tone === "positive") return "is-positive";
  if (tone === "muted") return "is-muted";
  return "";
}

export function EventRow({ event, onOpen }) {
  const Icon = KIND_ICONS[event.kind] || FileText;
  const amountText = formatEventAmount(event.amount);
  const statusText = displayEventStatus(event);
  const hasAction = Boolean(
    event.action &&
      typeof onOpen === "function" &&
      (event.action.title != null || event.action.item != null),
  );
  const kindClass = `kind-${event.kind || "document"}`;
  const cls = `pcalEvent ${kindClass} ${toneClass(event.tone)} ${
    hasAction ? "is-action" : "is-static"
  }`.trim();

  const content = (
    <>
      <span className="pcalEventIcon" aria-hidden="true">
        <Icon />
      </span>
      <span className="pcalEventBody">
        <span className="pcalEventTitleRow">
          <span className="pcalEventTitle">{event.title || "Untitled event"}</span>
          {statusText ? (
            <span className={`pcalStatus ${toneClass(event.tone)}`}>
              {statusText}
            </span>
          ) : null}
        </span>
        {event.subtitle ? (
          <span className="pcalEventSub">{event.subtitle}</span>
        ) : null}
      </span>
      {(amountText || hasAction) && (
        <span className="pcalEventRight">
          {amountText ? <span className="pcalAmount">{amountText}</span> : null}
          {hasAction ? (
            <ChevronRight className="pcalChevron" aria-hidden="true" />
          ) : null}
        </span>
      )}
    </>
  );

  if (hasAction) {
    return (
      <button
        type="button"
        className={cls}
        data-cal-event={event.id}
        data-cal-kind={event.kind}
        onClick={() => onOpen(event.action.title, event.action.item)}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={cls} data-cal-event={event.id} data-cal-kind={event.kind}>
      {content}
    </div>
  );
}

export function EmptyMonthNotice({
  activeKind,
  totalInMonthBeforeFilter,
  nearestMonths,
  onJumpMonth,
  onResetKind,
}) {
  const kindLabel =
    activeKind !== "all" ? (KIND_META[activeKind]?.label || activeKind).toLowerCase() : "";
  const canResetKind = activeKind !== "all" && totalInMonthBeforeFilter > 0;
  const hasActions = canResetKind || Boolean(nearestMonths.prev || nearestMonths.next);

  return (
    <div className="pcalEmptyMonth" data-cal-empty="month">
      <p className="pcalEmptyTitle">
        {activeKind !== "all"
          ? `No ${kindLabel} this month`
          : "No events this month"}
      </p>
      {hasActions ? (
        <div className="pcalEmptyActions">
          {canResetKind ? (
            <button
              type="button"
              className="pcalJumpBtn is-primary"
              data-cal-action="clear-filter"
              onClick={onResetKind}
            >
              Show all ({totalInMonthBeforeFilter})
            </button>
          ) : null}
          {nearestMonths.prev ? (
            <button
              type="button"
              className={`pcalJumpBtn ${
                nearestMonths.nearest === nearestMonths.prev && !canResetKind
                  ? "is-primary"
                  : ""
              }`.trim()}
              data-cal-jump={nearestMonths.prev}
              onClick={() => onJumpMonth(nearestMonths.prev)}
            >
              <ArrowLeft aria-hidden="true" />
              <span>{formatShortMonth(nearestMonths.prev)}</span>
            </button>
          ) : null}
          {nearestMonths.next ? (
            <button
              type="button"
              className={`pcalJumpBtn ${
                nearestMonths.nearest === nearestMonths.next && !canResetKind
                  ? "is-primary"
                  : ""
              }`.trim()}
              data-cal-jump={nearestMonths.next}
              onClick={() => onJumpMonth(nearestMonths.next)}
            >
              <span>{formatShortMonth(nearestMonths.next)}</span>
              <ArrowRight aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Right-hand timeline pane for Month view.
 * Preserves [data-cal-detail], [data-cal-day-list], and [data-cal-empty="day"].
 */
export function SelectedDayTimeline({
  selectedDate,
  safeToday,
  selectedDayEvents,
  monthGroups,
  monthEventCount,
  activeKind,
  totalInMonthBeforeFilter,
  nearestMonths,
  onJumpMonth,
  onResetKind,
  onSelectDate,
  onOpen,
}) {
  const dayParts = formatDayParts(selectedDate);
  const isToday = selectedDate === safeToday;
  const firstEventDayInMonth = monthGroups[0]?.date || null;

  // Other active dates in this month for quick one-click timeline hopping
  const otherActiveDays = monthGroups
    .filter((g) => g.date !== selectedDate)
    .slice(0, 4);

  return (
    <div
      className="pcalDetail"
      role="region"
      aria-label="Selected day details"
      data-cal-detail={selectedDate}
    >
      {monthEventCount === 0 ? (
        <EmptyMonthNotice
          activeKind={activeKind}
          totalInMonthBeforeFilter={totalInMonthBeforeFilter}
          nearestMonths={nearestMonths}
          onJumpMonth={onJumpMonth}
          onResetKind={onResetKind}
        />
      ) : (
        <>
          <div className="pcalDetailHead">
            <div className="pcalDetailEyebrow">
              <span>{dayParts.weekday}</span>
              {isToday ? <span className="pcalTodayBadge">Today</span> : null}
            </div>
            <div className="pcalDetailTitleRow">
              <h3 className="pcalDetailTitle">
                {dayParts.month} {dayParts.day}
                <span className="pcalSrOnly">, {dayParts.year}</span>
              </h3>
              {selectedDayEvents.length === 0 ? (
                <span className="pcalDetailCount">Clear</span>
              ) : selectedDayEvents.length > 1 ? (
                <span className="pcalDetailCount">
                  {selectedDayEvents.length} items
                </span>
              ) : null}
            </div>
          </div>

          {selectedDayEvents.length === 0 ? (
            <div className="pcalEmptyDay" data-cal-empty="day">
              <p>No scheduled items on {formatDayHeading(selectedDate)}</p>
              {firstEventDayInMonth ? (
                <button
                  type="button"
                  className="pcalQuietLink"
                  onClick={() => onSelectDate(firstEventDayInMonth, false)}
                >
                  Jump to {formatAgendaDateHeading(firstEventDayInMonth)}
                </button>
              ) : null}
            </div>
          ) : (
            <div className="pcalEventList" data-cal-day-list="">
              {selectedDayEvents.map((event) => (
                <EventRow key={event.id} event={event} onOpen={onOpen} />
              ))}
            </div>
          )}

          {otherActiveDays.length > 0 ? (
            <div className="pcalMonthRail" aria-label="Other active days this month">
              <div className="pcalMonthRailLabel">Also in {dayParts.month}</div>
              <div className="pcalMonthRailList">
                {otherActiveDays.map((group) => {
                  const summary = summarizeDayByKind(group.events);
                  const preview = summary.groups
                    .slice(0, 2)
                    .map((g) => g.label)
                    .join(" · ");
                  return (
                    <button
                      key={group.date}
                      type="button"
                      className="pcalMonthRailRow"
                      onClick={() => onSelectDate(group.date, false)}
                    >
                      <span className="pcalMonthRailDate">
                        {formatAgendaDateHeading(group.date)}
                      </span>
                      <span className="pcalMonthRailPreview">
                        <span className="pcalMonthRailDots" aria-hidden="true">
                          {summary.groups.slice(0, 2).map((g) => (
                            <span
                              key={g.kind}
                              className={`pcalDot kind-${g.kind} ${
                                g.hasUrgent ? "is-urgent" : ""
                              }`.trim()}
                            />
                          ))}
                        </span>
                        <span className="pcalMonthRailText">{preview}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * Full-month Agenda timeline view.
 * Preserves [data-cal-agenda] and [data-cal-agenda-date].
 */
export function AgendaTimeline({
  monthGroups,
  monthEventCount,
  safeToday,
  activeKind,
  totalInMonthBeforeFilter,
  nearestMonths,
  onJumpMonth,
  onResetKind,
  onOpen,
}) {
  return (
    <div className="pcalAgenda" data-cal-agenda="">
      {monthGroups.length === 0 ? (
        <EmptyMonthNotice
          activeKind={activeKind}
          totalInMonthBeforeFilter={totalInMonthBeforeFilter}
          nearestMonths={nearestMonths}
          onJumpMonth={onJumpMonth}
          onResetKind={onResetKind}
        />
      ) : (
        monthGroups.map((group) => {
          const isTodayGroup = group.date === safeToday;
          return (
            <div
              key={group.date}
              className={`pcalAgendaGroup ${isTodayGroup ? "is-today" : ""}`.trim()}
              data-cal-agenda-date={group.date}
            >
              <div className="pcalAgendaDateCol">
                <div className="pcalAgendaDateRow">
                  <h3 className="pcalAgendaDate">
                    {formatAgendaDateHeading(group.date)}
                  </h3>
                  {isTodayGroup ? (
                    <span className="pcalTodayBadge">Today</span>
                  ) : null}
                </div>
                {shouldShowAgendaGroupCount(
                  group.events.length,
                  monthGroups.length,
                  monthEventCount,
                ) ? (
                  <span className="pcalAgendaCount">
                    {group.events.length} events
                  </span>
                ) : null}
              </div>
              <div className="pcalAgendaEvents">
                {group.events.map((event) => (
                  <EventRow key={event.id} event={event} onOpen={onOpen} />
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
