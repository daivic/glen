import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { MonthGridDialog } from "./MonthPicker.jsx";
import { formatMonthLabel } from "./monthPickerModel.js";
import { measureRelativeBox } from "./controlMotion.js";
import {
  formatOverviewMonthButton,
  normalizeOverviewPeriod,
} from "./overviewPeriodModel.js";
import "./overviewPeriodControl.css";

export default function OverviewPeriodControl({
  period,
  onPeriodChange,
  pickedMonth,
  onMonthPick,
  maxMonth,
}) {
  const activePeriod = normalizeOverviewPeriod(period);
  const effectivePicked = pickedMonth || maxMonth;
  const monthMeta = formatOverviewMonthButton({
    pickedMonth: effectivePicked,
    currentMonth: maxMonth,
  });

  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const monthSegRef = useRef(null);
  const monthBtnRef = useRef(null);
  const chevronRef = useRef(null);
  const ytdBtnRef = useRef(null);
  const rollingBtnRef = useRef(null);
  const gliderInitRef = useRef(false);
  const lastPeriodRef = useRef(activePeriod);
  const dialogId = useId();

  const [glider, setGlider] = useState({
    ready: false,
    animate: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  });

  const getActiveTarget = (targetPeriod) => {
    if (targetPeriod === "Year to date") return ytdBtnRef.current;
    if (targetPeriod === "Last 12 months") return rollingBtnRef.current;
    return monthSegRef.current;
  };

  useLayoutEffect(() => {
    const container = rootRef.current;
    const target = getActiveTarget(activePeriod);
    const box = measureRelativeBox(container, target);
    if (!box) {
      setGlider((curr) => (curr.ready ? { ...curr, ready: false } : curr));
      return;
    }
    const changed = gliderInitRef.current && lastPeriodRef.current !== activePeriod;
    gliderInitRef.current = true;
    lastPeriodRef.current = activePeriod;
    setGlider({
      ready: true,
      animate: changed,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
    });
  }, [activePeriod, monthMeta.label]);

  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;
    const sync = () => {
      const target = getActiveTarget(lastPeriodRef.current);
      const box = measureRelativeBox(container, target);
      if (!box) return;
      setGlider((curr) =>
        curr.ready &&
        curr.x === box.x &&
        curr.y === box.y &&
        curr.w === box.w &&
        curr.h === box.h
          ? curr
          : {
              ready: true,
              animate: false,
              x: box.x,
              y: box.y,
              w: box.w,
              h: box.h,
            },
      );
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    ro?.observe(container);
    if (monthSegRef.current) ro?.observe(monthSegRef.current);
    window.addEventListener("resize", sync);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", sync);
    };
  }, []);

  const closeDialog = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) {
      chevronRef.current?.focus();
    }
  };

  const onGroupKeyDown = (e) => {
    if (open) return;
    const buttons = [
      monthBtnRef.current,
      chevronRef.current,
      ytdBtnRef.current,
      rollingBtnRef.current,
    ].filter(Boolean);
    const idx = buttons.indexOf(document.activeElement);
    if (idx < 0) return;

    if (
      e.key === "ArrowDown" &&
      (document.activeElement === monthBtnRef.current ||
        document.activeElement === chevronRef.current)
    ) {
      e.preventDefault();
      setOpen(true);
      return;
    }

    if (e.key === "ArrowRight") {
      e.preventDefault();
      buttons[(idx + 1) % buttons.length]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      buttons[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      buttons[buttons.length - 1]?.focus();
    }
  };

  const choosePeriod = (nextPeriod) => {
    setOpen(false);
    onPeriodChange(nextPeriod);
  };

  return (
    <div
      ref={rootRef}
      className={`overviewPeriod${glider.ready ? " hasGlider" : ""}`}
      role="group"
      aria-label="Overview reporting period"
      onKeyDown={onGroupKeyDown}
    >
      <span
        className="overviewPeriodGlider"
        aria-hidden="true"
        data-ready={glider.ready ? "true" : "false"}
        data-animate={glider.animate ? "true" : "false"}
        style={{
          "--op-x": `${glider.x}px`,
          "--op-y": `${glider.y}px`,
          "--op-w": `${glider.w}px`,
          "--op-h": `${glider.h}px`,
        }}
      />

      <div
        ref={monthSegRef}
        className="overviewPeriodMonth"
        data-active={activePeriod === "Month" ? "true" : "false"}
        data-open={open ? "true" : "false"}
      >
        <button
          ref={monthBtnRef}
          type="button"
          className="overviewPeriodBtn overviewPeriodMonthBody"
          data-active={activePeriod === "Month" ? "true" : "false"}
          aria-pressed={activePeriod === "Month"}
          aria-label={monthMeta.ariaLabel}
          onClick={() => choosePeriod("Month")}
        >
          <span>{monthMeta.label}</span>
        </button>
        <button
          ref={chevronRef}
          type="button"
          className="overviewPeriodChevron"
          aria-label={`Choose month (currently ${formatMonthLabel(effectivePicked, "long")})`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronDown
            size={13}
            strokeWidth={2.2}
            className="overviewPeriodChevronIcon"
            aria-hidden="true"
          />
        </button>
      </div>

      <button
        ref={ytdBtnRef}
        type="button"
        className="overviewPeriodBtn"
        data-active={activePeriod === "Year to date" ? "true" : "false"}
        aria-pressed={activePeriod === "Year to date"}
        aria-label="Year to date"
        onClick={() => choosePeriod("Year to date")}
      >
        YTD
      </button>

      <button
        ref={rollingBtnRef}
        type="button"
        className="overviewPeriodBtn"
        data-active={activePeriod === "Last 12 months" ? "true" : "false"}
        aria-pressed={activePeriod === "Last 12 months"}
        aria-label="Last 12 months"
        onClick={() => choosePeriod("Last 12 months")}
      >
        12 months
      </button>

      <MonthGridDialog
        open={open}
        onClose={closeDialog}
        value={effectivePicked}
        maxMonth={maxMonth}
        onSelect={onMonthPick}
        rootRef={rootRef}
        align="left"
        dialogId={dialogId}
      />
    </div>
  );
}
