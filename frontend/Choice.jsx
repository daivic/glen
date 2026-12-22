import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Search, X } from "lucide-react";
import {
  measureRelativeBox,
  prefersReducedMotion,
  trapFocusKeyDown,
  usePresence,
} from "./controlMotion.js";
import "./choice.css";

const SEARCH_THRESHOLD = 7;

function normalizeOptions(options) {
  if (!Array.isArray(options)) return [];
  return options.map((entry) => {
    if (Array.isArray(entry)) {
      const val = String(entry[0] ?? "");
      const lbl = String(entry[1] ?? entry[0] ?? "");
      return [val, lbl];
    }
    const str = String(entry ?? "");
    return [str, str];
  });
}

export function Choice({
  label,
  value,
  onChange,
  options,
  mode,
  prefix,
  className = "",
  disabled = false,
  searchPlaceholder,
}) {
  const items = useMemo(() => normalizeOptions(options), [options]);
  const current = String(value ?? "");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const titleId = useId();
  const listId = useId();
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);
  const searchRef = useRef(null);
  const optionRefs = useRef([]);
  const segRef = useRef(null);
  const thumbRef = useRef(null);
  const segBtnRefs = useRef(new Map());
  const prevActiveRef = useRef(null);
  const thumbReadyRef = useRef(false);
  const presence = usePresence(open, 150);

  const resolvedMode =
    mode === "inline" || mode === "dialog"
      ? mode
      : items.length <= 3
        ? "inline"
        : "dialog";

  const activeItem =
    items.find(([v]) => v === current) || items[0] || ["", ""];
  const activeVal = activeItem[0];
  const itemsKey = useMemo(
    () => items.map(([v, l]) => `${v}\u0001${l}`).join("\u0000"),
    [items],
  );
  const showSearch = items.length >= SEARCH_THRESHOLD;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !showSearch) return items;
    return items.filter(
      ([v, lbl]) =>
        lbl.toLowerCase().includes(q) || v.toLowerCase().includes(q),
    );
  }, [items, query, showSearch]);

  const closeDialog = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!presence.mounted) {
      setQuery("");
    }
  }, [presence.mounted]);

  const choose = (nextVal) => {
    if (nextVal !== current) {
      onChange?.(nextVal);
    }
    closeDialog(true);
  };

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeDialog(true);
        return;
      }
      trapFocusKeyDown(e, dialogRef.current);
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (showSearch && searchRef.current) {
      searchRef.current.focus();
    } else {
      const activeIdx = Math.max(
        0,
        filtered.findIndex(([v]) => v === current),
      );
      const target = optionRefs.current[activeIdx];
      target?.focus();
      target?.scrollIntoView?.({ block: "nearest" });
    }
  }, [open]);

  useLayoutEffect(() => {
    if (resolvedMode !== "inline") {
      prevActiveRef.current = null;
      thumbReadyRef.current = false;
      return;
    }
    const seg = segRef.current;
    const thumb = thumbRef.current;
    const btn = segBtnRefs.current.get(activeVal);
    const box = measureRelativeBox(seg, btn);
    if (!seg || !thumb || !box) {
      if (seg) delete seg.dataset.thumbReady;
      thumbReadyRef.current = false;
      return;
    }
    const shouldAnimate =
      thumbReadyRef.current &&
      prevActiveRef.current !== null &&
      prevActiveRef.current !== activeVal &&
      !prefersReducedMotion();
    thumb.dataset.animate = shouldAnimate ? "true" : "false";
    thumb.style.width = `${box.w}px`;
    thumb.style.height = `${box.h}px`;
    thumb.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
    if (!shouldAnimate) {
      void thumb.offsetWidth;
    }
    seg.dataset.thumbReady = "true";
    thumbReadyRef.current = true;
    prevActiveRef.current = activeVal;
  }, [resolvedMode, activeVal, itemsKey]);

  useEffect(() => {
    if (resolvedMode !== "inline") return;
    const seg = segRef.current;
    if (!seg || typeof ResizeObserver === "undefined") return;
    const syncThumb = () => {
      const thumb = thumbRef.current;
      const btn = segBtnRefs.current.get(prevActiveRef.current);
      const box = measureRelativeBox(seg, btn);
      if (!thumb || !box) return;
      thumb.dataset.animate = "false";
      thumb.style.width = `${box.w}px`;
      thumb.style.height = `${box.h}px`;
      thumb.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
      seg.dataset.thumbReady = "true";
      thumbReadyRef.current = true;
    };
    const ro = new ResizeObserver(syncThumb);
    ro.observe(seg);
    for (const el of segBtnRefs.current.values()) {
      if (el) ro.observe(el);
    }
    let cancelled = false;
    document.fonts?.ready?.then(() => {
      if (!cancelled) syncThumb();
    });
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [resolvedMode, itemsKey]);

  if (!items.length) return null;

  if (resolvedMode === "inline") {
    return (
      <div
        ref={segRef}
        className={`choiceSeg${className ? ` ${className}` : ""}`}
        role="group"
        aria-label={label}
      >
        <span ref={thumbRef} className="choiceSegThumb" aria-hidden="true" />
        {items.map(([optVal, optLabel]) => {
          const selected = optVal === activeVal;
          return (
            <button
              key={optVal}
              ref={(el) => {
                if (el) segBtnRefs.current.set(optVal, el);
                else segBtnRefs.current.delete(optVal);
              }}
              type="button"
              className="choiceSegBtn"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => {
                if (optVal !== current) onChange?.(optVal);
              }}
            >
              {optLabel}
            </button>
          );
        })}
      </div>
    );
  }

  const onListKeyDown = (e) => {
    const count = filtered.length;
    if (!count) return;
    const cur = optionRefs.current.findIndex(
      (el) => el === document.activeElement,
    );
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = cur < 0 ? 0 : (cur + 1) % count;
      optionRefs.current[next]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (cur <= 0 && showSearch && searchRef.current) {
        searchRef.current.focus();
      } else {
        const prev = cur < 0 ? count - 1 : (cur - 1 + count) % count;
        optionRefs.current[prev]?.focus();
      }
    } else if (e.key === "Home") {
      e.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      optionRefs.current[count - 1]?.focus();
    }
  };

  const onSearchKeyDown = (e) => {
    if (e.key === "ArrowDown" && filtered.length > 0) {
      e.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (e.key === "Enter" && filtered.length === 1) {
      e.preventDefault();
      choose(filtered[0][0]);
    }
  };

  optionRefs.current = [];

  const dialog = presence.mounted
    ? createPortal(
        <div
          className="choiceBackdrop"
          data-state={presence.state}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) closeDialog(true);
          }}
        >
          <div
            ref={dialogRef}
            className="choiceDialog"
            data-state={presence.state}
            role={presence.isClosing ? undefined : "dialog"}
            aria-modal={presence.isClosing ? undefined : "true"}
            aria-hidden={presence.isClosing ? "true" : undefined}
            aria-labelledby={titleId}
          >
            <div className="choiceSheetGrab" aria-hidden="true" />
            <div className="choiceDialogHead">
              <h2 id={titleId} className="choiceDialogTitle">
                {label}
              </h2>
              <button
                type="button"
                className="choiceDialogClose"
                aria-label={`Close ${label}`}
                onClick={() => closeDialog(true)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {showSearch && (
              <div className="choiceSearchWrap">
                <Search size={15} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="search"
                  className="choiceSearchInput"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKeyDown}
                  placeholder={searchPlaceholder || `Search ${label.toLowerCase()}…`}
                  aria-label={`Search ${label}`}
                />
              </div>
            )}

            <div
              id={listId}
              className="choiceList"
              role="listbox"
              aria-label={label}
              onKeyDown={onListKeyDown}
            >
              {filtered.length === 0 ? (
                <p className="choiceEmpty">No matching options</p>
              ) : (
                filtered.map(([optVal, optLabel], idx) => {
                  const selected = optVal === activeItem[0];
                  return (
                    <button
                      key={optVal}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className="choiceOption"
                      onClick={() => choose(optVal)}
                    >
                      <span className="choiceOptionLabel">{optLabel}</span>
                      {selected && (
                        <Check
                          size={15}
                          className="choiceOptionCheck"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  const triggerValue =
    !prefix && label === "Status" && activeItem[1] === "All"
      ? "All statuses"
      : activeItem[1];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`choiceTrigger${className ? ` ${className}` : ""}`}
        aria-label={`${label}: ${activeItem[1]}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {prefix && <span className="choiceTriggerPrefix">{prefix}</span>}
        <span className="choiceTriggerValue">{triggerValue}</span>
      </button>
      {dialog}
    </>
  );
}

export default Choice;
