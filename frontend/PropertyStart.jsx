import React, { useEffect, useRef, useState } from "react";
import { FileUp, Table2, Upload } from "lucide-react";
import { readFile, money, Parts, Field } from "./common";
import AddressTypeahead from "./AddressTypeahead";
import {
  MAX_MEMO_BYTES,
  buildWelcomeDraft,
  mapOnboardingError,
  fetchOnboarding,
  applyAddressToForm,
  applyDocumentDraftToForm,
} from "./addressAutocomplete";
import "./propertyStart.css";

function MemoDraftCards({ results, complex, onApply, open }) {
  if (!results.length) return null;
  return results.map((d, i) => (
    <div className="memoCard" key={i}>
      <div className="memoCardHead">
        <span className="memoCardTitle">
          {[d.title, d.address, d.city, d.state, d.zip]
            .filter(Boolean)
            .join(", ") || "Property details"}
        </span>
        {d.source && <span className="memoCardSource">{d.source}</span>}
      </div>
      <div className="memoCardMeta">
        <Parts
          items={[
            d.units && d.units + " units",
            d.rent && money(+d.rent) + " monthly rent",
            d.asking && money(+d.asking) + " asking price",
            d.noi && money(+d.noi) + " NOI",
            d.beds && d.beds + " bedrooms",
            d.baths && d.baths + " baths",
            d.area && d.area + " sq ft",
          ]}
        />
      </div>
      <div className="memoCardActions">
        <button
          type="button"
          className="secondary"
          onClick={(e) => onApply(e, d)}
        >
          {complex ? "Fill complex" : "Fill one unit"}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => open("Migrate from AppFolio", { draft: d })}
        >
          Add a rent roll
        </button>
      </div>
    </div>
  ));
}

export default function PropertyStart({
  open,
  welcome = false,
  compact = false,
  complex = false,
  onCount,
  onUploadStart,
  onDraftApply,
}) {
  const [results, setResults] = useState([]);
  const [errorState, setErrorState] = useState(null);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef(null);
  const abortRef = useRef(null);
  const dialogObserverRef = useRef(null);
  const seqRef = useRef(0);

  function disconnectDialogObserver() {
    if (dialogObserverRef.current) {
      dialogObserverRef.current.disconnect();
      dialogObserverRef.current = null;
    }
  }

  function cancelUpload() {
    disconnectDialogObserver();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    seqRef.current += 1;
    setBusy(false);
  }

  useEffect(() => {
    return () => {
      disconnectDialogObserver();
      if (abortRef.current) abortRef.current.abort();
      seqRef.current += 1;
    };
  }, []);

  async function uploadMemo(file) {
    if (!file) return;
    onUploadStart?.();
    cancelUpload();
    const seq = seqRef.current;

    setBusy(true);
    setErrorState(null);
    setResults([]);
    try {
      if (file.size > MAX_MEMO_BYTES) {
        throw Error("Choose a document under 8 MB.");
      }
      const controller = new AbortController();
      abortRef.current = controller;
      if (
        welcome &&
        typeof document !== "undefined" &&
        typeof MutationObserver !== "undefined" &&
        document.body
      ) {
        const observer = new MutationObserver(() => {
          if (document.querySelector('[role="dialog"]')) {
            cancelUpload();
          }
        });
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["role"],
        });
        dialogObserverRef.current = observer;
      }
      const doc = await readFile(file);
      if (seq !== seqRef.current || controller.signal.aborted) return;
      const rows = await fetchOnboarding(
        { kind: "document", document: doc },
        { signal: controller.signal },
      );
      if (seq !== seqRef.current || controller.signal.aborted) return;
      if (welcome) {
        if (!rows.length) {
          setErrorState({ message: "No property details found", action: "manual" });
          return;
        }
        if (typeof document !== "undefined" && document.querySelector('[role="dialog"]')) {
          return;
        }
        open("Add property", buildWelcomeDraft(rows[0]));
        return;
      }
      setResults(rows);
      if (!rows.length) {
        setErrorState({ message: "No property details found", action: "manual" });
      }
    } catch (err) {
      if (seq !== seqRef.current || err?.name === "AbortError") return;
      setErrorState(mapOnboardingError(err, "document"));
    } finally {
      if (seq === seqRef.current) {
        disconnectDialogObserver();
        abortRef.current = null;
        setBusy(false);
      }
    }
  }

  function applyDraft(e, d) {
    const form = e.currentTarget.form;
    applyDocumentDraftToForm(form, d, { complex, onCount });
    onDraftApply?.(d);
    setResults([]);
    setErrorState(null);
  }

  function openManual() {
    cancelUpload();
    setErrorState(null);
    open("Add property", {});
  }

  if (welcome) {
    return (
      <div className="welcomeStart">
        <input
          ref={fileInputRef}
          className="welcomeFileInput"
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          disabled={busy}
          accept=".pdf,.txt,.jpg,.jpeg,.png"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) uploadMemo(f);
          }}
        />
        <button
          type="button"
          className="primary welcomeUploadBtn"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={18} aria-hidden="true" />
          Upload property docs for auto parsing
        </button>
        <button
          type="button"
          className="welcomeManualBtn"
          onClick={openManual}
        >
          or add manually
        </button>
        {busy && (
          <div className="welcomeStatus" role="status">
            Reading document…
          </div>
        )}
        {errorState && !busy && (
          <div className="welcomeStatus welcomeStatus--error" role="status">
            {errorState.message}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        "propertyStartClean" +
        (compact ? " propertyStartClean--compact" : "")
      }
    >
      <div className="startSecondary">
        <label className="startAction">
          <FileUp size={14} aria-hidden="true" />
          Upload memorandum
          <input
            aria-label="Property memorandum"
            type="file"
            disabled={busy}
            accept=".pdf,.txt,.jpg,.jpeg,.png"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) uploadMemo(f);
            }}
          />
        </label>

        <button
          type="button"
          className="startAction"
          aria-label="Migrate from AppFolio"
          onClick={() => open("Migrate from AppFolio")}
        >
          <Table2 size={14} aria-hidden="true" />
          Import rent roll
        </button>
      </div>

      {busy && (
        <div className="startStatus" role="status">
          Reading memorandum…
        </div>
      )}

      {errorState && !busy && (
        <div className="startStatus" role="status">
          <span>{errorState.message}</span>
        </div>
      )}

      <MemoDraftCards
        results={results}
        complex={complex}
        onApply={applyDraft}
        open={open}
      />
    </div>
  );
}

export function PropertyAddressBlock({
  label = "Street address",
  maxLength,
  initial = {},
  existingProperties,
  stripUnit = false,
  complex = false,
  open,
  onCount,
  onAddressChange,
}) {
  const [cancelToken, setCancelToken] = useState(0);
  const [externalValue, setExternalValue] = useState(undefined);

  function handleSelect(d, inputEl) {
    const form = inputEl?.form;
    applyAddressToForm(form, d);
  }

  return (
    <>
      <AddressTypeahead
        label={label}
        ariaLabel="Search a US address"
        name="address"
        required
        maxLength={maxLength}
        placeholder="Enter a U.S. street address"
        initialValue={initial.address_line1 || ""}
        externalValue={externalValue}
        stripUnit={stripUnit}
        existingProperties={existingProperties}
        cancelToken={cancelToken}
        onValueChange={onAddressChange}
        onSelect={handleSelect}
      />
      <div className="triple">
        <Field label="City" name="city" value={initial.city} />
        <Field label="State" name="state" value={initial.state} />
        <Field label="ZIP code" name="zip" value={initial.zip_code} />
      </div>
      <PropertyStart
        open={open}
        compact
        complex={complex}
        onCount={onCount}
        onUploadStart={() => setCancelToken((n) => n + 1)}
        onDraftApply={(d) => {
          if (d?.address) setExternalValue(d.address);
        }}
      />
    </>
  );
}
