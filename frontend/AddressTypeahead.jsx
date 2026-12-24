import React, { useEffect, useId, useRef, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";
import {
  SUGGEST_DEBOUNCE_MS,
  MAX_ADDRESS_CHARS,
  OSM_ATTRIBUTION_URL,
  OSM_ATTRIBUTION_LABEL,
  isMeaningfulAddressQuery,
  buildLocalAddressSuggestions,
  mergeAddressSuggestions,
  hasOsmSuggestions,
  formatSuggestionSecondary,
  mapOnboardingError,
  fetchOnboarding,
} from "./addressAutocomplete";
import "./propertyStart.css";

export default function AddressTypeahead({
  label,
  ariaLabel = "Search a US address",
  name,
  required = false,
  maxLength = MAX_ADDRESS_CHARS,
  placeholder = "Enter a U.S. street address",
  initialValue = "",
  externalValue,
  stripUnit = false,
  existingProperties,
  cancelToken = 0,
  onValueChange,
  onSelect,
}) {
  const uid = useId();
  const inputId = `${uid}-input`;
  const listboxId = `${uid}-listbox`;

  const [value, setValue] = useState(initialValue || "");
  const [localItems, setLocalItems] = useState([]);
  const [remoteItems, setRemoteItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(null);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const abortRef = useRef(null);
  const seqRef = useRef(0);
  const composingRef = useRef(false);
  const lastSelectedRef = useRef(initialValue || "");
  const dirtyUnselectedRef = useRef(false);
  const openRef = useRef(false);

  const suggestions = mergeAddressSuggestions(localItems, remoteItems);
  const showOsmAttribution = hasOsmSuggestions(suggestions);
  const hasMenuContent =
    suggestions.length > 0 || loading || Boolean(errorState);
  const isExpanded = open && hasMenuContent;
  openRef.current = isExpanded;

  function cancelPending() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    seqRef.current += 1;
    setLoading(false);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (abortRef.current) abortRef.current.abort();
      seqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (initialValue === undefined) return;
    cancelPending();
    setValue(initialValue || "");
    lastSelectedRef.current = initialValue || "";
    dirtyUnselectedRef.current = false;
    setLocalItems([]);
    setRemoteItems([]);
    setErrorState(null);
    setOpen(false);
    setActiveIndex(-1);
  }, [initialValue]);

  useEffect(() => {
    if (externalValue === undefined) return;
    cancelPending();
    setValue(externalValue || "");
    lastSelectedRef.current = externalValue || "";
    dirtyUnselectedRef.current = false;
    setLocalItems([]);
    setRemoteItems([]);
    setErrorState(null);
    setOpen(false);
    setActiveIndex(-1);
  }, [externalValue]);

  useEffect(() => {
    if (!cancelToken) return;
    cancelPending();
    setRemoteItems([]);
    setLocalItems([]);
    setErrorState(null);
    setOpen(false);
    setActiveIndex(-1);
  }, [cancelToken]);

  // Native keydown listener directly on the input ensures Escape closes the
  // dropdown BEFORE window's global Escape listener in main.jsx can close the dialog.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onNativeKeyDown = (ev) => {
      if (ev.key !== "Escape") return;
      if (ev.isComposing || composingRef.current) return;
      if (!openRef.current) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      cancelPending();
      dirtyUnselectedRef.current = false;
      setOpen(false);
      setActiveIndex(-1);
      setErrorState(null);
      if (document.activeElement !== inputRef.current) {
        inputRef.current?.focus();
      }
    };
    el.addEventListener("keydown", onNativeKeyDown);
    return () => el.removeEventListener("keydown", onNativeKeyDown);
  }, []);

  function scheduleSuggest(nextVal) {
    cancelPending();
    setErrorState(null);

    const trimmed = nextVal.trim();
    if (!trimmed) {
      setLocalItems([]);
      setRemoteItems([]);
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (trimmed === lastSelectedRef.current.trim()) {
      dirtyUnselectedRef.current = false;
      setLocalItems([]);
      setRemoteItems([]);
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    const locals = buildLocalAddressSuggestions(existingProperties, trimmed, {
      stripUnit,
    });
    setLocalItems(locals);
    setRemoteItems([]);
    setActiveIndex(-1);

    if (locals.length > 0) {
      setOpen(true);
    }

    if (!isMeaningfulAddressQuery(trimmed)) {
      if (locals.length === 0) setOpen(false);
      return;
    }

    const seq = seqRef.current;
    timerRef.current = setTimeout(async () => {
      timerRef.current = null;
      if (seq !== seqRef.current || composingRef.current) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setOpen(true);
      try {
        const rows = await fetchOnboarding(
          { kind: "suggest", address: trimmed },
          { signal: controller.signal },
        );
        if (seq !== seqRef.current || controller.signal.aborted) return;
        setRemoteItems(rows);
        setErrorState(null);
        setOpen(rows.length > 0 || locals.length > 0);
        setActiveIndex(-1);
      } catch (err) {
        if (
          seq !== seqRef.current ||
          controller.signal.aborted ||
          err?.name === "AbortError"
        ) {
          return;
        }
        setRemoteItems([]);
        if (locals.length === 0) {
          setErrorState(mapOnboardingError(err, "suggest"));
          setOpen(true);
        }
      } finally {
        if (seq === seqRef.current) {
          abortRef.current = null;
          setLoading(false);
        }
      }
    }, SUGGEST_DEBOUNCE_MS);
  }

  async function runCensusLookup(query) {
    const trimmed = query.trim();
    if (!trimmed) return;
    cancelPending();
    setErrorState(null);

    const locals = buildLocalAddressSuggestions(existingProperties, trimmed, {
      stripUnit,
    });
    setLocalItems(locals);

    const seq = seqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setOpen(true);
    try {
      const rows = await fetchOnboarding(
        { kind: "address", address: trimmed },
        { signal: controller.signal },
      );
      if (seq !== seqRef.current || controller.signal.aborted) return;
      setRemoteItems(rows);
      setActiveIndex(rows.length ? 0 : -1);
      if (!rows.length && !locals.length) {
        setErrorState({ message: "No exact match", action: "manual" });
      }
      setOpen(true);
    } catch (err) {
      if (
        seq !== seqRef.current ||
        controller.signal.aborted ||
        err?.name === "AbortError"
      ) {
        return;
      }
      setRemoteItems([]);
      setErrorState(mapOnboardingError(err, "address"));
      setOpen(true);
    } finally {
      if (seq === seqRef.current) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  }

  function handleChange(e) {
    const next = e.target.value;
    setValue(next);
    dirtyUnselectedRef.current = Boolean(next.trim());
    onValueChange?.(next);
    if (composingRef.current) return;
    scheduleSuggest(next);
  }

  function handleCompositionStart() {
    composingRef.current = true;
    cancelPending();
  }

  function handleCompositionEnd(e) {
    composingRef.current = false;
    const next = e.target.value;
    setValue(next);
    dirtyUnselectedRef.current = Boolean(next.trim());
    onValueChange?.(next);
    scheduleSuggest(next);
  }

  function choose(item) {
    cancelPending();
    const chosenAddress = item.address || value;
    lastSelectedRef.current = chosenAddress;
    dirtyUnselectedRef.current = false;
    setValue(chosenAddress);
    setLocalItems([]);
    setRemoteItems([]);
    setErrorState(null);
    setOpen(false);
    setActiveIndex(-1);
    onValueChange?.(chosenAddress);
    onSelect?.(item, inputRef.current);
  }

  function handleKeyDown(e) {
    if (e.nativeEvent?.isComposing || e.keyCode === 229 || composingRef.current) {
      return;
    }

    if (e.key === "ArrowDown") {
      if (suggestions.length > 0) {
        e.preventDefault();
        setOpen(true);
        setActiveIndex((prev) =>
          prev < suggestions.length - 1 ? prev + 1 : 0,
        );
      }
      return;
    }

    if (e.key === "ArrowUp") {
      if (suggestions.length > 0) {
        e.preventDefault();
        setOpen(true);
        setActiveIndex((prev) =>
          prev > 0 ? prev - 1 : suggestions.length - 1,
        );
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (isExpanded && activeIndex >= 0 && suggestions[activeIndex]) {
        choose(suggestions[activeIndex]);
        return;
      }
      const trimmed = value.trim();
      const alreadySelected =
        Boolean(trimmed) && trimmed === lastSelectedRef.current.trim();
      if (
        trimmed &&
        !alreadySelected &&
        (isExpanded || dirtyUnselectedRef.current)
      ) {
        runCensusLookup(trimmed);
      }
      return;
    }

    if (e.key === "Escape" && isExpanded) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent?.stopPropagation?.();
      e.nativeEvent?.stopImmediatePropagation?.();
      cancelPending();
      dirtyUnselectedRef.current = false;
      setOpen(false);
      setActiveIndex(-1);
      setErrorState(null);
      return;
    }
  }

  function handleBlur(e) {
    if (containerRef.current?.contains(e.relatedTarget)) return;
    cancelPending();
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleManualClick() {
    cancelPending();
    dirtyUnselectedRef.current = false;
    setOpen(false);
    setActiveIndex(-1);
    setErrorState(null);
    inputRef.current?.focus();
  }

  const activeDescendant =
    isExpanded && activeIndex >= 0 && suggestions[activeIndex]
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  return (
    <div
      ref={containerRef}
      className="addrBox"
      onBlur={handleBlur}
    >
      {label && (
        <label className="addrLabel" htmlFor={inputId}>
          {label}
        </label>
      )}
      <div className="addrControl">
        <MapPin className="addrIcon" size={16} aria-hidden="true" />
        <input
          ref={inputRef}
          id={inputId}
          name={name}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={isExpanded}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendant}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          data-1p-ignore="true"
          required={required}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (suggestions.length > 0 && dirtyUnselectedRef.current) {
              setOpen(true);
            }
          }}
        />
        {loading && (
          <Loader2
            className="addrSpinner"
            size={15}
            aria-hidden="true"
          />
        )}
      </div>

      {isExpanded && (
        <div className="addrPopover">
          {suggestions.length > 0 && (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Address suggestions"
              className="addrMenu"
            >
              {suggestions.map((item, i) => {
                const secondary = formatSuggestionSecondary(item);
                const selected = i === activeIndex;
                return (
                  <li
                    key={`${item.address}-${item.city}-${item.state}-${item.zip}-${i}`}
                    id={`${listboxId}-opt-${i}`}
                    role="option"
                    aria-selected={selected}
                    className={"addrOption" + (selected ? " is-active" : "")}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(item);
                    }}
                    onMouseEnter={() => setActiveIndex(i)}
                  >
                    <span className="addrOptionMain">{item.address}</span>
                    <span className="addrOptionMeta">
                      {secondary && (
                        <span className="addrOptionSub">{secondary}</span>
                      )}
                      {item.local && (
                        <span className="addrOptionBadge">Saved</span>
                      )}
                      {!item.local && /unverified/i.test(item.source || "") && (
                        <span className="addrOptionBadge addrOptionBadge--muted">
                          Unverified
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {loading && suggestions.length === 0 && (
            <div className="addrStatus" role="status">
              Searching…
            </div>
          )}

          {errorState && suggestions.length === 0 && !loading && (
            <div className="addrStatus addrStatus--error" role="status">
              <span>{errorState.message}</span>
              {errorState.action === "manual" && (
                <button
                  type="button"
                  className="addrInlineAction"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleManualClick}
                >
                  Keep typed address
                </button>
              )}
            </div>
          )}

          {showOsmAttribution && (
            <div className="addrAttr">
              <a
                href={OSM_ATTRIBUTION_URL}
                target="_blank"
                rel="noopener noreferrer"
                onMouseDown={(e) => e.stopPropagation()}
              >
                {OSM_ATTRIBUTION_LABEL}
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
