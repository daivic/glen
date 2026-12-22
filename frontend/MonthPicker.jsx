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
import { trapFocusKeyDown, usePresence } from "./controlMotion.js";
import "./monthPicker.css";

export function MonthGridDialog({
  open,
  onClose,
  value,
  maxMonth,
  onSelect,
  rootRef,
  align = "right",
  dialogId,
}) {
  const bounds = monthBounds(maxMonth || value);
  const parsed = parseMonth(value) || parseMonth(bounds.maxMonth);
  const [viewYear, setViewYear] = useState(parsed?.year || bounds.maxYear);
  const [yearShift, setYearShift] = useState({ dir: 0, seq: 0 });
  const dialogRef = useRef(null);
  const cellRefs = useRef([]);
  const titleId = useId();
  const presence = usePresence(open, 150);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const p = parseMonth(value);
    if (p) {
      setViewYear(p.year);
      setYearShift({ dir: 0, seq: 0 });
    }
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
        onCloseRef.current(true);
        return;
      }
      trapFocusKeyDown(e, dialogRef.current);
    };
    const onPointerDown = (e) => {
      if (rootRef?.current && !rootRef.current.contains(e.target)) {
        onCloseRef.current(false);
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open, rootRef]);

  const months = buildYearGrid(viewYear, {
    selected: value,
    minMonth: bounds.minMonth,
    maxMonth: bounds.maxMonth,
  });

  const stepYear = (delta) => {
    setViewYear((y) => {
      const next = Math.max(bounds.minYear, Math.min(bounds.maxYear, y + delta));
      if (next !== y) {
        setYearShift((prev) => ({ dir: delta > 0 ? 1 : -1, seq: prev.seq + 1 }));
      }
      return next;
    });
  };

  const pick = (ym) => {
    onSelect(ym);
    onClose(true);
  };

  const onGridKeyDown = (e) => {
    const stepMap = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: 4,
      ArrowUp: -4,
    };
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const enabled = months
        .map((m, i) => (m.disabled ? -1 : i))
        .filter((i) => i >= 0);
      if (!enabled.length) return;
      const idx = e.key === "Home" ? enabled[0] : enabled[enabled.length - 1];
      cellRefs.current[idx]?.focus();
      return;
    }
    const delta = stepMap[e.key];
    if (!delta) return;
    const cur = cellRefs.current.findIndex((el) => el === document.activeElement);
    if (cur < 0) return;
    e.preventDefault();
    let next = cur + delta;
    while (next >= 0 && next < months.length && months[next].disabled) {
      next += Math.sign(delta);
    }
    if (next >= 0 && next < months.length && !months[next].disabled) {
      cellRefs.current[next]?.focus();
    }
  };

  if (!presence.mounted) return null;

  return (
    <div
      className="monthDialogLayer"
      data-state={presence.state}
      data-align={align === "left" ? "left" : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose(true);
        }
      }}
    >
      <section
        ref={dialogRef}
        id={dialogId}
        className="monthDialog"
        data-state={presence.state}
        data-align={align === "left" ? "left" : undefined}
        role={presence.isClosing ? undefined : "dialog"}
        aria-modal={presence.isClosing ? undefined : "true"}
        aria-hidden={presence.isClosing ? "true" : undefined}
        aria-labelledby={titleId}
      >
        <div className="monthSheetGrab" aria-hidden="true" />
        <div className="monthDialogHead">
          <div className="monthYearNav">
            <button
              type="button"
              className="monthYearBtn"
              aria-label="Previous year"
              disabled={viewYear <= bounds.minYear}
              onClick={() => stepYear(-1)}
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
              onClick={() => stepYear(1)}
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="monthCloseBtn"
            aria-label="Close month picker"
            onClick={() => onClose(true)}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        <div className="monthGridViewport">
          <div
            key={`${viewYear}-${yearShift.seq}`}
            className="monthGrid"
            data-year-dir={yearShift.dir || undefined}
            role="group"
            aria-label={`Months in ${viewYear}`}
            onKeyDown={onGridKeyDown}
          >
            {months.map((m, idx) => (
              <button
                key={m.value}
                ref={(el) => {
                  cellRefs.current[idx] = el;
                }}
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
  );
}

export default function MonthPicker({
  value,
  onChange,
  maxMonth,
  label = "Reporting month",
}) {
  const bounds = monthBounds(maxMonth || value);
  const [open, setOpen] = useState(false);
  const [labelShift, setLabelShift] = useState({ dir: 0, seq: 0 });
  const prevValueRef = useRef(value);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  const closeDialog = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  useEffect(() => {
    if (prevValueRef.current === value) return;
    const dir = value > prevValueRef.current ? 1 : -1;
    prevValueRef.current = value;
    setLabelShift((prev) => ({ dir, seq: prev.seq + 1 }));
  }, [value]);

  const prevAllowed = canStepMonth(value, -1, bounds);
  const nextAllowed = canStepMonth(value, 1, bounds);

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
        <span
          key={labelShift.seq}
          className="monthLabelWrap"
          data-dir={labelShift.dir || undefined}
        >
          <span className="monthLabelLong">{formatMonthLabel(value, "long")}</span>
          <span className="monthLabelShort" aria-hidden="true">
            {formatMonthLabel(value, "short")}
          </span>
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

      <MonthGridDialog
        open={open}
        onClose={closeDialog}
        value={value}
        maxMonth={maxMonth}
        onSelect={onChange}
        rootRef={rootRef}
      />
    </div>
  );
}
