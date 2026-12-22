import React, { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  buildYearGrid,
  canStepMonth,
  formatMonthLabel,
  monthBounds,
  parseMonth,
  shiftMonth,
} from "./monthPickerModel.js";

export default function MonthPicker({
  value,
  onChange,
  maxMonth,
  label = "Reporting month",
}) {
  const bounds = monthBounds(maxMonth || value);
  const parsed = parseMonth(value) || parseMonth(bounds.maxMonth);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed?.year || bounds.maxYear);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const p = parseMonth(value);
    if (p) setViewYear(p.year);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target =
        dialog.querySelector('button[aria-pressed="true"]:not(:disabled)') ||
        dialog.querySelector("button:not(:disabled)");
      target?.focus();
    });
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const prevAllowed = canStepMonth(value, -1, bounds);
  const nextAllowed = canStepMonth(value, 1, bounds);
  const months = buildYearGrid(viewYear, {
    selected: value,
    minMonth: bounds.minMonth,
    maxMonth: bounds.maxMonth,
  });

  const pick = (ym) => {
    onChange(ym);
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <div
      className="monthPicker"
      ref={rootRef}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        className="monthStep"
        aria-label="Previous reporting month"
        disabled={!prevAllowed}
        onClick={() => prevAllowed && onChange(shiftMonth(value, -1))}
      >
        <ChevronLeft size={15} aria-hidden="true" />
      </button>
      <button
        ref={triggerRef}
        type="button"
        className="monthTrigger"
        aria-label={`${label}: ${formatMonthLabel(value, "long")}. Choose month`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <CalendarDays size={15} aria-hidden="true" />
        <span className="monthLabelLong">{formatMonthLabel(value, "long")}</span>
        <span className="monthLabelShort" aria-hidden="true">
          {formatMonthLabel(value, "short")}
        </span>
      </button>
      <button
        type="button"
        className="monthStep"
        aria-label="Next reporting month"
        disabled={!nextAllowed}
        onClick={() => nextAllowed && onChange(shiftMonth(value, 1))}
      >
        <ChevronRight size={15} aria-hidden="true" />
      </button>

      {open && (
        <div
          className="monthDialogLayer"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpen(false);
              requestAnimationFrame(() => triggerRef.current?.focus());
            }
          }}
        >
          <section
            ref={dialogRef}
            className="monthDialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="monthDialogHead">
              <div className="monthYearNav">
                <button
                  type="button"
                  className="monthYearBtn"
                  aria-label="Previous year"
                  disabled={viewYear <= bounds.minYear}
                  onClick={() => setViewYear((y) => Math.max(bounds.minYear, y - 1))}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <h2 id={titleId} className="monthYearTitle">
                  {viewYear}
                </h2>
                <button
                  type="button"
                  className="monthYearBtn"
                  aria-label="Next year"
                  disabled={viewYear >= bounds.maxYear}
                  onClick={() => setViewYear((y) => Math.min(bounds.maxYear, y + 1))}
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                className="monthCloseBtn"
                aria-label="Close month picker"
                onClick={() => {
                  setOpen(false);
                  requestAnimationFrame(() => triggerRef.current?.focus());
                }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="monthGrid" role="group" aria-label={`Months in ${viewYear}`}>
              {months.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  className="monthCell"
                  aria-label={m.fullLabel}
                  aria-pressed={m.selected}
                  disabled={m.disabled}
                  onClick={() => pick(m.value)}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>
            {value !== bounds.maxMonth && (
              <div className="monthDialogFoot">
                <button
                  type="button"
                  className="link monthJumpNow"
                  onClick={() => pick(bounds.maxMonth)}
                >
                  Current month ({formatMonthLabel(bounds.maxMonth, "short")})
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
