import React, { useEffect, useId, useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import { date, money, today as defaultToday } from "./common";
import {
  MAX_AUTOPAY_DAY,
  MIN_AUTOPAY_DAY,
  clampAutopayDay,
  clearAutopayConfig,
  defaultAutopayDay,
  formatOrdinalDay,
  getLeaseId,
  loadAutopayConfig,
  previewNextAutopay,
  saveAutopayConfig,
} from "./demoSchedule.js";
import "./demoAutopay.css";

const DAY_OPTIONS = Array.from(
  { length: MAX_AUTOPAY_DAY - MIN_AUTOPAY_DAY + 1 },
  (_, index) => MIN_AUTOPAY_DAY + index,
);

export function DemoAutopay({ userId, lease, charges, today }) {
  const leaseId = getLeaseId(lease);
  const currentDate = today || defaultToday;
  const selectId = useId();

  const [saved, setSaved] = useState(() => loadAutopayConfig(userId, leaseId));
  const [editing, setEditing] = useState(false);
  const [selectedDay, setSelectedDay] = useState(() =>
    saved?.day ?? defaultAutopayDay(charges, currentDate),
  );

  useEffect(() => {
    const existing = loadAutopayConfig(userId, leaseId);
    setSaved(existing);
    setEditing(false);
    setSelectedDay(existing?.day ?? defaultAutopayDay(charges, currentDate));
  }, [userId, leaseId]);

  const activeDay = editing ? selectedDay : saved?.day ?? selectedDay;
  const preview = useMemo(
    () =>
      previewNextAutopay({
        charges,
        recurringDay: activeDay,
        today: currentDate,
      }),
    [charges, activeDay, currentDate],
  );

  if (!leaseId) return null;

  const openSetup = () => {
    setSelectedDay(saved?.day ?? defaultAutopayDay(charges, currentDate));
    setEditing(true);
  };

  const handleConfirm = (event) => {
    event.preventDefault();
    const nextConfig = {
      day: clampAutopayDay(selectedDay),
      updatedAt: currentDate,
    };
    const stored = saveAutopayConfig(userId, leaseId, nextConfig);
    setSaved(stored || nextConfig);
    setEditing(false);
  };

  const handleCancelEdit = () => {
    setSelectedDay(saved?.day ?? defaultAutopayDay(charges, currentDate));
    setEditing(false);
  };

  const handleRemove = () => {
    clearAutopayConfig(userId, leaseId);
    setSaved(null);
    setEditing(false);
    setSelectedDay(defaultAutopayDay(charges, currentDate));
  };

  if (!editing && !saved) {
    return (
      <div className="demoAutopayCompact">
        <button
          type="button"
          className="secondary demoAutopayTrigger"
          aria-expanded={false}
          onClick={openSetup}
        >
          <CalendarClock size={16} aria-hidden="true" />
          Set up autopay
        </button>
      </div>
    );
  }

  if (editing) {
    return (
      <form className="demoAutopay" onSubmit={handleConfirm}>
        <div className="demoAutopayHead">
          <span className="demoAutopayTitle">
            <CalendarClock size={16} aria-hidden="true" />
            {saved ? "Edit autopay" : "Set up autopay"}
          </span>
          <span className="demoAutopayBadge">Demo preview</span>
        </div>

        <div className="demoAutopayField">
          <label htmlFor={selectId}>Recurring payment day</label>
          <select
            id={selectId}
            value={selectedDay}
            onChange={(e) => setSelectedDay(clampAutopayDay(e.target.value))}
          >
            {DAY_OPTIONS.map((day) => (
              <option key={day} value={day}>
                {formatOrdinalDay(day)} of each month
              </option>
            ))}
          </select>
        </div>

        <div className="demoAutopayPreview" aria-live="polite">
          {preview.hasUpcomingCharge ? (
            <>
              <div className="demoAutopayPreviewRow">
                <span>Next scheduled rent</span>
                <b>
                  {money(preview.amount)} on {date(preview.scheduledDate)}
                </b>
              </div>
              <span className="demoAutopaySub">
                Resident share from unpaid rent due {date(preview.dueDate)}
                {preview.afterDueDate ? " (scheduled after due date)" : ""}.
              </span>
            </>
          ) : (
            <>
              <div className="demoAutopayPreviewRow">
                <span>Next scheduled rent</span>
                <b>No upcoming rent charge</b>
              </div>
              <span className="demoAutopaySub">
                No unpaid rent charge is posted for upcoming cycles yet.
                {preview.scheduledDate
                  ? ` Preview applies on the ${formatOrdinalDay(preview.recurringDay)} (next: ${date(preview.scheduledDate)}) once a rent charge posts.`
                  : ""}
              </span>
            </>
          )}
        </div>

        <p className="demoAutopayNote">
          Simulated preview only — no bank data is collected, no money moves,
          and nothing is sent to a server.
        </p>

        <div className="demoAutopayButtons">
          <button type="submit" className="primary">
            {saved ? "Save autopay" : "Confirm autopay"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={handleCancelEdit}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="demoAutopay" aria-live="polite">
      <div className="demoAutopayHead">
        <span className="demoAutopayTitle">
          <CalendarClock size={16} aria-hidden="true" />
          Autopay scheduled
        </span>
        <span className="demoAutopayBadge">Demo preview</span>
      </div>

      <div className="demoAutopayPreview">
        {preview.hasUpcomingCharge ? (
          <>
            <div className="demoAutopayPreviewRow">
              <span>
                Repeats {formatOrdinalDay(saved.day)} of each month
              </span>
              <b>
                {money(preview.amount)} on {date(preview.scheduledDate)}
              </b>
            </div>
            <span className="demoAutopaySub">
              Resident share from unpaid rent due {date(preview.dueDate)}
              {preview.afterDueDate ? " (scheduled after due date)" : ""}.
            </span>
          </>
        ) : (
          <>
            <div className="demoAutopayPreviewRow">
              <span>
                Repeats {formatOrdinalDay(saved.day)} of each month
              </span>
              <b>No upcoming rent charge</b>
            </div>
            <span className="demoAutopaySub">
              Waiting for the next unpaid rent charge to post.
            </span>
          </>
        )}
      </div>

      <p className="demoAutopayNote">
        Simulated preview only — no money movement or bank connection.
      </p>

      <div className="demoAutopayButtons">
        <button type="button" className="demoAutopayLinkBtn" onClick={openSetup}>
          Edit
        </button>
        <button
          type="button"
          className="demoAutopayLinkBtn demoAutopayLinkBtnMuted"
          onClick={handleRemove}
        >
          Cancel autopay
        </button>
      </div>
    </div>
  );
}
