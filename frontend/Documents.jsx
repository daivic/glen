import React, { useState } from "react";
import { Upload, Download, FileText, Trash2, ArrowRight, Lock } from "lucide-react";
import { api, download, Row, date } from "./common";
import { parseFields } from "./parseFields";
import "./operations.css";
import { FilingCabinetMark, UploadFolioMark } from "./ArchitecturalMotifs";
import "./impressions.css";
import { formatUnitName } from "./displayUnitName.js";

function AskDocument({ text }) {
  const [result, show] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const question = e.target.elements.question.value.trim();
    if (!question || busy) return;
    wait(true);
    try {
      const { retrieve } = await import("./semantic");
      const line = await retrieve(question, text);
      show(
        line
          ? "“" + line + "”"
          : "No close match found. Check the document text below.",
      );
    } catch {
      show("The local model could not load. Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="excerpt">
      <h3>Ask Glen about this file</h3>
      <form className="flex" onSubmit={submit}>
        <input
          required
          maxLength={250}
          name="question"
          placeholder="What does it say about pets?"
        />
        <button disabled={busy} className="secondary">
          {busy ? "Reading…" : "Ask"}
        </button>
      </form>
      {result && (
        <>
          <small>Closest passage. Check the surrounding terms.</small>
          <blockquote>{result}</blockquote>
        </>
      )}
    </div>
  );
}
export function Documents({
  complex,
  data,
  props,
  leases,
  prop,
  host,
  refresh,
  open,
  applications,
  toast,
}) {
  const [current, set] = useState(null),
    [q, search] = useState(""),
    [upload, toggle] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [confirm, ask] = useState(false),
    [emptyIntent, setEmptyIntent] = useState(""),
    [dragOver, setDragOver] = useState(false),
    [dropHover, setDropHover] = useState(false),
    [pickedFile, setPickedFile] = useState(false),
    [selectHover, setSelectHover] = useState(false);
  const options = host
    ? props
    : data.properties.filter((p) =>
        leases.some((l) => l.property_id === p.property_id),
      );
  const linked =
    host &&
    current &&
    data.bills.find((b) => b.file_id === current.id && !b.voided);
  const parsed = parseFields(current?.text || "");
  const list = data.files.filter((f) =>
    [f.name, f.category, prop(f).name, f.preview]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const perform = async (fn) => {
    fail("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  };
  async function request(path, method, body) {
    const res = await fetch("/api/files" + path, {
      method,
      body,
      headers: { "X-Glen": "1" },
    });
    if (!res.ok) throw Error(await res.text());
    return res;
  }
  const hasFiles = data.files.length > 0;
  return (
    <div className="documents">
      {hasFiles && (
        <div className="tools">
          <input
            aria-label="Search files"
            placeholder="Search files and extracted text"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <button
            className="primary"
            onClick={() => {
              toggle(!upload);
              fail("");
              setDragOver(false);
              setPickedFile(false);
            }}
          >
            <Upload />
            {upload ? "Cancel" : "Upload file"}
          </button>
        </div>
      )}
      {upload && (
        <form
          className="panel upload opsUpload"
          onSubmit={(e) => {
            e.preventDefault();
            const body = new FormData(e.target);
            perform(async () => {
              const result = await (await request("", "POST", body)).json();
              await refresh();
              toggle(false);
              ask(false);
              setDragOver(false);
              setPickedFile(false);
              set({
                ...result,
                name: body.get("file").name,
                category: body.get("category"),
                property_id: body.get("property"),
              });
              toast("Saved privately");
            });
          }}
        >
          <div className="opsUploadHead">
            <h2>Upload file</h2>
            <span className="opsPrivacyBadge">
              <Lock size={13} aria-hidden="true" />
              Private to your account
            </span>
          </div>
          <div className="opsUploadFields">
            <label
              className="drop"
              data-drag={dragOver ? "true" : undefined}
              data-picked={pickedFile ? "true" : undefined}
              onMouseEnter={() => setDropHover(true)}
              onMouseLeave={() => setDropHover(false)}
              onDragEnter={() => setDragOver(true)}
              onDragOver={() => setDragOver(true)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false);
              }}
              onDrop={() => setDragOver(false)}
            >
              <span className="dropHead">
                <UploadFolioMark
                  drag={dragOver}
                  picked={pickedFile}
                  hover={dropHover}
                />
                <span>PDF, JPG, PNG, TXT, or CSV up to 8 MB</span>
              </span>
              <input
                type="file"
                required
                accept=".pdf,.jpg,.jpeg,.png,.txt,.csv"
                name="file"
                onChange={(e) => setPickedFile(Boolean(e.target.files?.length))}
              />
            </label>
            <label>
              Category
              <select name="category">
                {["Lease", "Invoice", "Receipt", "Inspection", "Other"].map(
                  (k) => (
                    <option key={k}>{k}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              Property
              <select name="property">
                {!complex && <option value="">Unassigned</option>}
                {options.map((p) => (
                  <option value={p.property_id} key={p.property_id}>
                    {formatUnitName(p.name)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="opsUploadFoot">
            <p className="opsUploadNote">
              {host ? "To share a signed lease with a resident, upload the PDF in Leases." : "Your uploads are private. Look in Leases for signed lease PDFs."}
            </p>
            <div className="opsUploadActions">
              {!hasFiles && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    toggle(false);
                    fail("");
                    setDragOver(false);
                    setPickedFile(false);
                  }}
                >
                  Cancel
                </button>
              )}
              <button disabled={busy} className="primary">
                {busy ? "Reading file…" : "Upload and parse"}
              </button>
            </div>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {!hasFiles ? (
        !upload && (
          <div
            className="opsEmpty"
            onMouseEnter={() => setEmptyIntent("hover")}
            onMouseLeave={() => setEmptyIntent("")}
          >
            <FilingCabinetMark
              variant="empty"
              active={emptyIntent === "hover" || emptyIntent === "press"}
              pressed={emptyIntent === "press"}
            />
            <h2>{host ? "No documents yet" : "No personal files yet"}</h2>
            <p>
              Store receipts, invoices, and notices privately on your account.
            </p>
            <button
              className="primary"
              onFocus={() => setEmptyIntent("hover")}
              onBlur={() => setEmptyIntent("")}
              onPointerDown={() => setEmptyIntent("press")}
              onPointerUp={() => setEmptyIntent("hover")}
              onClick={() => {
                setEmptyIntent("");
                toggle(true);
                fail("");
              }}
            >
              <Upload />
              Upload file
            </button>
          </div>
        )
      ) : !list.length ? (
        <div
          className="opsEmpty"
          onMouseEnter={() => setEmptyIntent("search")}
          onMouseLeave={() => setEmptyIntent("")}
        >
          <FilingCabinetMark variant="search" active={emptyIntent === "search"} />
          <h2>No matching files</h2>
          <p>No files matched “{q}”.</p>
          <button
            type="button"
            className="secondary"
            onFocus={() => setEmptyIntent("search")}
            onBlur={() => setEmptyIntent("")}
            onClick={() => {
              setEmptyIntent("");
              search("");
            }}
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="file-grid">
          <section>
            {list.map((f) => (
              <div
                key={f.id}
                className={
                  "docRowWrap" + (current?.id === f.id ? " isActive" : "")
                }
              >
                <Row
                  left={<FileText />}
                  title={f.name}
                  sub={[formatUnitName(prop(f).name), f.category, date(f.created)]
                    .filter(Boolean)
                    .join(", ")}
                  onClick={() =>
                    perform(async () => {
                      ask(false);
                      set({ ...f, ...(await api("files?id=" + f.id + "&text")) });
                    })
                  }
                />
              </div>
            ))}
          </section>
          {current ? (
            <section className="panel">
              <div className="between">
                <h2>{current.name}</h2>
                <div className="flex">
                  <button
                    aria-label="Download file"
                    onClick={() =>
                      perform(async () =>
                        download(
                          await (
                            await request("?id=" + current.id, "GET")
                          ).blob(),
                          current.name,
                        ),
                      )
                    }
                  >
                    <Download />
                  </button>
                  <button aria-label="Delete file" onClick={() => ask(!confirm)}>
                    <Trash2 />
                  </button>
                </div>
              </div>
              {confirm && (
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() =>
                    perform(async () => {
                      await request("?id=" + current.id, "DELETE");
                      await refresh();
                      set(null);
                      ask(false);
                    })
                  }
                >
                  Permanently delete file
                </button>
              )}
              {linked ? (
                <button
                  className="link"
                  onClick={() => open("Bill details", linked)}
                >
                  View bill {linked.invoice} <ArrowRight />
                </button>
              ) : (
                host &&
                props.length > 0 && (
                  <button
                    className="link"
                    onClick={() =>
                      open("New bill", {
                        document: current.id,
                        name: current.name,
                        property_id: current.property_id,
                        parsed,
                      })
                    }
                  >
                    Create vendor bill <ArrowRight />
                  </button>
                )
              )}
              {Object.values(parsed).some(Boolean) && (
                <>
                  <h3>Review extracted values</h3>
                  <dl>
                    {Object.entries(parsed)
                      .filter(([, v]) => v)
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                  </dl>
                  {host && !linked && parsed.amount && props.length > 0 && (
                    <button
                      className="link"
                      onClick={() => open("Add expense", { ...current, parsed })}
                    >
                      Review expense <ArrowRight />
                    </button>
                  )}
                  {host &&
                    parsed.rent &&
                    applications
                      .filter(
                        (a) =>
                          a.status === "APPROVED" &&
                          a.property_id === current.property_id,
                      )
                      .map((a) => (
                        <button
                          key={a.application_id}
                          className="link"
                          onClick={() => open("Lease terms", { ...a, parsed })}
                        >
                          Review terms for {a.name} <ArrowRight />
                        </button>
                      ))}
                </>
              )}
              {current.text && (
                <AskDocument key={current.id} text={current.text} />
              )}
              <h3>Document text</h3>
              <pre>
                {current.text ||
                  "No text detected. Try uploading a clear photo of the page."}
              </pre>
            </section>
          ) : (
            <div
              className="docSelectEmpty"
              onMouseEnter={() => setSelectHover(true)}
              onMouseLeave={() => setSelectHover(false)}
            >
              <FilingCabinetMark variant="select" active={selectHover} />
              <span>Select a file to review its contents</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
