import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Search, X } from "lucide-react";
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

  const resolvedMode =
    mode === "inline" || mode === "dialog"
      ? mode
      : items.length <= 3
        ? "inline"
        : "dialog";

  const activeItem =
    items.find(([v]) => v === current) || items[0] || ["", ""];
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
    setQuery("");
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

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
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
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

  if (!items.length) return null;

  if (resolvedMode === "inline") {
    return (
      <div
        className={`choiceSeg${className ? ` ${className}` : ""}`}
        role="group"
        aria-label={label}
      >
        {items.map(([optVal, optLabel]) => {
          const selected = optVal === activeItem[0];
          return (
            <button
              key={optVal}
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

  const dialog = open
    ? createPortal(
        <div
          className="choiceBackdrop"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) closeDialog(true);
          }}
        >
          <div
            ref={dialogRef}
            className="choiceDialog"
            role="dialog"
            aria-modal="true"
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
