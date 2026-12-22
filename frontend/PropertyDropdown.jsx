import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { usePresence } from "./controlMotion.js";
import {
  SEARCH_THRESHOLD,
  filterProperties,
  findTypeaheadMatch,
  isPrintableKey,
  resolveHighlightedIndex,
  stepHighlightedIndex,
} from "./propertyDropdown.js";
import "./propertyDropdown.css";

function scrollOptionIntoView(listEl, optEl, center = false) {
  if (!listEl || !optEl) return;
  const optTop = optEl.offsetTop;
  const optBottom = optTop + optEl.offsetHeight;
  const viewTop = listEl.scrollTop;
  const viewBottom = viewTop + listEl.clientHeight;

  if (center) {
    const target = optTop - (listEl.clientHeight - optEl.offsetHeight) / 2;
    listEl.scrollTop = Math.max(0, target);
    return;
  }

  const pad = 6;
  if (optTop - pad < viewTop) {
    listEl.scrollTop = Math.max(0, optTop - pad);
  } else if (optBottom + pad > viewBottom) {
    listEl.scrollTop = optBottom + pad - listEl.clientHeight;
  }
}

export function PropertyDropdown({
  label = "Property",
  value,
  options,
  onChange,
  disabled = false,
}) {
  const items = useMemo(
    () => (Array.isArray(options) ? options.map((v) => String(v)) : []),
    [options],
  );
  const current = items.includes(value) ? value : items[0] ?? "";
  const showSearch = items.length >= SEARCH_THRESHOLD;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const optionRefs = useRef([]);
  const typeaheadRef = useRef({ buffer: "", timer: null });
  const initialScrollRef = useRef(false);

  const listId = useId();
  const presence = usePresence(open, 120);

  const filtered = useMemo(
    () => (showSearch ? filterProperties(items, query) : items),
    [items, query, showSearch],
  );

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const openMenu = ({ seedQuery = "", initialIdx } = {}) => {
    if (disabled || !items.length) return;
    const nextQuery = showSearch ? seedQuery : "";
    const nextFiltered = showSearch ? filterProperties(items, nextQuery) : items;
    const idx =
      typeof initialIdx === "number" && initialIdx >= 0 && initialIdx < nextFiltered.length
        ? initialIdx
        : resolveHighlightedIndex(nextFiltered, current, nextQuery);
    setQuery(nextQuery);
    setHighlightedIdx(idx);
    initialScrollRef.current = true;
    setOpen(true);
  };

  const commit = (nextVal) => {
    if (nextVal !== undefined && nextVal !== current) {
      onChange?.(nextVal);
    }
    closeMenu(true);
  };

  // Clear filter text after exit transition finishes
  useEffect(() => {
    if (!presence.mounted) {
      setQuery("");
    }
  }, [presence.mounted]);

  // Clean up typeahead timer on unmount
  useEffect(() => {
    return () => {
      if (typeaheadRef.current.timer) {
        clearTimeout(typeaheadRef.current.timer);
      }
    };
  }, []);

  // Keep highlighted index in bounds if options change while open
  useEffect(() => {
    if (!open) return;
    setHighlightedIdx((prev) => {
      if (!filtered.length) return -1;
      if (prev < 0 || prev >= filtered.length) {
        return resolveHighlightedIndex(filtered, current, query);
      }
      return prev;
    });
  }, [filtered, current, query, open]);

  // Focus search input (or listbox) synchronously when opened
  useEffect(() => {
    if (!open) return;
    if (showSearch && searchRef.current) {
      searchRef.current.focus();
      const len = searchRef.current.value.length;
      searchRef.current.setSelectionRange?.(len, len);
    } else {
      listRef.current?.focus();
    }
  }, [open, showSearch]);

  // Scroll highlighted option into view inside the listbox
  useEffect(() => {
    if (!open || highlightedIdx < 0) return;
    const frame = requestAnimationFrame(() => {
      const optEl = optionRefs.current[highlightedIdx];
      scrollOptionIntoView(listRef.current, optEl, initialScrollRef.current);
      initialScrollRef.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, highlightedIdx, filtered]);

  // Outside click dismissal
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        closeMenu(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  if (!items.length) return null;

  const activeOptionId =
    open && highlightedIdx >= 0 && highlightedIdx < filtered.length
      ? `${listId}-opt-${highlightedIdx}`
      : undefined;

  const handleTypeahead = (key) => {
    const state = typeaheadRef.current;
    if (state.timer) clearTimeout(state.timer);
    state.buffer += key;
    state.timer = setTimeout(() => {
      state.buffer = "";
      state.timer = null;
    }, 600);
    const matchIdx = findTypeaheadMatch(filtered, state.buffer, highlightedIdx);
    if (matchIdx >= 0) {
      setHighlightedIdx(matchIdx);
    }
  };

  const onTriggerKeyDown = (e) => {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openMenu();
      }
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      openMenu({ initialIdx: 0 });
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      openMenu({ initialIdx: items.length - 1 });
      return;
    }
    if (e.key === "Escape" && open) {
      e.preventDefault();
      closeMenu(true);
      return;
    }
    if (!open && isPrintableKey(e)) {
      e.preventDefault();
      if (showSearch) {
        openMenu({ seedQuery: e.key });
      } else {
        const matchIdx = findTypeaheadMatch(items, e.key, items.indexOf(current));
        openMenu({ initialIdx: matchIdx >= 0 ? matchIdx : undefined });
      }
    }
  };

  const onPanelKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
      return;
    }
    if (e.key === "Tab") {
      // Allow natural Tab/Shift+Tab focus movement, then close menu
      setTimeout(() => setOpen(false), 0);
      return;
    }
    const stepped = stepHighlightedIndex(highlightedIdx, e.key, filtered.length);
    if (stepped !== null) {
      e.preventDefault();
      setHighlightedIdx(stepped);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (highlightedIdx >= 0 && highlightedIdx < filtered.length) {
        commit(filtered[highlightedIdx]);
      }
      return;
    }
    if (!showSearch && e.key === " ") {
      e.preventDefault();
      if (highlightedIdx >= 0 && highlightedIdx < filtered.length) {
        commit(filtered[highlightedIdx]);
      }
      return;
    }
    if (!showSearch && isPrintableKey(e)) {
      e.preventDefault();
      handleTypeahead(e.key);
    }
  };

  optionRefs.current = [];

  return (
    <div ref={rootRef} className="propDrop">
      <button
        ref={triggerRef}
        type="button"
        className="propDropTrigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${label}: ${current}`}
        onClick={() => (open ? closeMenu(true) : openMenu())}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="propDropValue">{current}</span>
        <ChevronDown
          size={15}
          strokeWidth={1.9}
          className="propDropChevron"
          aria-hidden="true"
        />
      </button>

      {presence.mounted && (
        <div
          className="propDropPanel"
          data-state={presence.state}
          aria-hidden={presence.isClosing || undefined}
        >
          {showSearch && (
            <div className="propDropSearch">
              <Search size={14} strokeWidth={1.85} aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                className="propDropSearchInput"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={activeOptionId}
                aria-label="Filter properties"
                placeholder="Filter properties…"
                value={query}
                onChange={(e) => {
                  const nextQuery = e.target.value;
                  const nextFiltered = filterProperties(items, nextQuery);
                  setQuery(nextQuery);
                  setHighlightedIdx(
                    resolveHighlightedIndex(nextFiltered, current, nextQuery),
                  );
                }}
                onKeyDown={onPanelKeyDown}
              />
              {query && (
                <button
                  type="button"
                  className="propDropClear"
                  tabIndex={-1}
                  aria-label="Clear filter"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setQuery("");
                    setHighlightedIdx(resolveHighlightedIndex(items, current, ""));
                    searchRef.current?.focus();
                  }}
                >
                  <X size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <div
            id={listId}
            ref={listRef}
            role="listbox"
            aria-label={label}
            aria-activedescendant={!showSearch ? activeOptionId : undefined}
            tabIndex={showSearch ? -1 : 0}
            className="propDropList"
            onKeyDown={!showSearch ? onPanelKeyDown : undefined}
          >
            {filtered.length === 0 ? (
              <p className="propDropEmpty" role="status">
                No matching properties
              </p>
            ) : (
              filtered.map((name, idx) => {
                const isSelected = name === current;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <div
                    key={name}
                    id={`${listId}-opt-${idx}`}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    role="option"
                    aria-selected={isSelected}
                    data-highlighted={isHighlighted ? "true" : undefined}
                    className="propDropOption"
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => commit(name)}
                  >
                    <span className="propDropOptionLabel">{name}</span>
                    {isSelected && (
                      <Check
                        size={14}
                        strokeWidth={2.2}
                        className="propDropCheck"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
