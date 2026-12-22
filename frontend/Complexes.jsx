import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Pencil,
  Wrench,
  FileText,
  CreditCard,
  Home,
  X,
  SlidersHorizontal,
} from "lucide-react";
import { money, date, today, Row, Empty, Tag } from "./common";
import { Listings } from "./Listings";
import { Documents } from "./Documents";
import Performance, { usePerformance } from "./Performance";
import RentBank from "./RentBank";
import RentRoll from "./RentRoll";
import SpendingExplorer from "./SpendingExplorer.jsx";
import CalendarView, {
  COMPLEX_CALENDAR_TABS,
  resolveInitialCalendarMonth,
} from "./CalendarView.jsx";
import {
  STATUSES,
  SORT_OPTIONS,
  MAX_COMPACT_PROPERTIES,
  balance,
  monthly,
  buildPortfolioEntries,
  filterAndSortEntries,
  buildComplexUnits,
  fallbackTone,
  pickDistinctPhotos,
} from "./portfolioModel.js";
import {
  capturePropertyMedia,
  consumePropertyMedia,
  measureIndicator,
  peekPendingPropertyMedia,
  playPropertyMediaFlight,
  prefersReducedMotion,
  readElementRect,
} from "./propertyTransition.js";
import "./complex.css";
import { formatUnitName } from "./displayUnitName.js";

const FALLBACK_PALETTES = [
  { sky: "#efe5d8", wall: "#d7b59a", shadow: "#b87450", arch: "#7c3f26", accent: "#f8f1e6" },
  { sky: "#e6ebe1", wall: "#bcc8b3", shadow: "#748668", arch: "#48583e", accent: "#f5f7f2" },
  { sky: "#f2eadb", wall: "#dfc59b", shadow: "#bd8d47", arch: "#7d5822", accent: "#fbf6ec" },
  { sky: "#eae4de", wall: "#cabfb4", shadow: "#8b7968", arch: "#54473c", accent: "#f6f2ed" },
  { sky: "#e4eaec", wall: "#b8c7ce", shadow: "#647f8c", arch: "#3c5460", accent: "#f3f6f8" },
];

function ArchitecturalFallback({ tone = 0 }) {
  const p = FALLBACK_PALETTES[tone % FALLBACK_PALETTES.length];
  return (
    <svg
      className="cxFallback"
      viewBox="0 0 640 400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="640" height="400" fill={p.sky} />
      <circle cx="525" cy="84" r="46" fill={p.accent} opacity="0.72" />
      <path d="M0 318 Q180 286 380 312 T640 296 L640 400 L0 400 Z" fill={p.shadow} opacity="0.28" />
      <rect x="92" y="138" width="248" height="262" fill={p.wall} />
      <rect x="340" y="176" width="204" height="224" fill={p.shadow} />
      <rect x="76" y="124" width="280" height="16" fill={p.accent} />
      <rect x="340" y="164" width="218" height="14" fill={p.wall} />
      <path d="M132 400 V248 A42 42 0 0 1 216 248 V400 Z" fill={p.arch} opacity="0.88" />
      <rect x="246" y="196" width="54" height="72" rx="4" fill={p.accent} opacity="0.85" />
      <rect x="246" y="290" width="54" height="62" rx="4" fill={p.accent} opacity="0.55" />
      <rect x="378" y="212" width="44" height="58" rx="4" fill={p.accent} opacity="0.82" />
      <rect x="446" y="212" width="44" height="58" rx="4" fill={p.accent} opacity="0.82" />
      <rect x="378" y="294" width="44" height="58" rx="4" fill={p.accent} opacity="0.5" />
      <rect x="446" y="294" width="44" height="58" rx="4" fill={p.accent} opacity="0.5" />
    </svg>
  );
}

function OccupancyBar({ counts }) {
  const { total, occupied, reserved, vacant, offMarket } = counts;
  if (!total) return null;
  const segments = [
    { key: "occupied", n: occupied, cls: "cxOccSeg--occupied" },
    { key: "reserved", n: reserved, cls: "cxOccSeg--reserved" },
    { key: "vacant", n: vacant, cls: "cxOccSeg--vacant" },
    { key: "off", n: offMarket, cls: "cxOccSeg--off" },
  ].filter((s) => s.n > 0);

  return (
    <div
      className="cxOccBar"
      role="img"
      aria-label={`${occupied} of ${total} units occupied`}
    >
      {segments.map((s) => (
        <span
          key={s.key}
          className={`cxOccSeg ${s.cls}`}
          style={{ flexGrow: s.n }}
        />
      ))}
    </div>
  );
}

function useMovingIndicator(containerRef, itemRefs, activeKey) {
  const [state, setState] = useState({
    ready: false,
    animate: false,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const hadReadyRef = useRef(false);
  const activeKeyRef = useRef(activeKey);
  activeKeyRef.current = activeKey;

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const activeEl = itemRefs.current.get(activeKey);
    const rect = measureIndicator(container, activeEl);
    if (!rect) return;
    const animate = hadReadyRef.current && !prefersReducedMotion();
    hadReadyRef.current = true;
    setState({
      ready: true,
      animate,
      ...rect,
    });
  }, [containerRef, itemRefs, activeKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    let prevW = container.clientWidth;
    let prevH = container.clientHeight;
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === prevW && h === prevH) return;
      prevW = w;
      prevH = h;
      const activeEl = itemRefs.current.get(activeKeyRef.current);
      const rect = measureIndicator(container, activeEl);
      if (!rect) return;
      setState({
        ready: true,
        animate: false,
        ...rect,
      });
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [containerRef, itemRefs]);

  const style = state.ready
    ? {
        "--ind-x": `${state.x}px`,
        "--ind-y": `${state.y}px`,
        "--ind-w": `${state.width}px`,
        "--ind-h": `${state.height}px`,
      }
    : undefined;

  return {
    ready: state.ready,
    animate: state.animate,
    style,
  };
}

export function Directory(ctx) {
  const { data, props, open, go } = ctx;
  const [localGallery, setLocalGallery] = useState({
    query: "",
    filter: STATUSES.includes(ctx.filter) ? ctx.filter : "All",
    sort: "attention",
    expanded: false,
    filterOpen: false,
  });
  const gallery = ctx.gallery || localGallery;
  const setGallery = ctx.setGallery || setLocalGallery;
  const { query, filter, sort, expanded, filterOpen } = gallery;
  const patchGallery = (patch) => setGallery((g) => ({ ...g, ...patch }));
  const directoryRef = useRef(null);

  useEffect(() => {
    const pending = peekPendingPropertyMedia("to-card");
    if (!pending) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const snapshot = consumePropertyMedia(pending.complexId, "to-card");
        if (!snapshot || !directoryRef.current) return;
        const nodes = directoryRef.current.querySelectorAll("[data-cx-media]");
        let targetElement = null;
        for (const node of nodes) {
          if (node.getAttribute("data-cx-media") === snapshot.complexId) {
            targetElement = node;
            break;
          }
        }
        if (targetElement) {
          playPropertyMediaFlight({ snapshot, targetElement });
        }
      });
    });
    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, []);

  const groups = useMemo(
    () => new Map((data.groups || []).map((g) => [g.property_id, g])),
    [data.groups],
  );
  const entries = useMemo(() => buildPortfolioEntries(ctx), [
    ctx.data,
    ctx.props,
    ctx.charges,
    ctx.repairs,
    ctx.selected,
  ]);

  const { items: allItems } = useMemo(
    () =>
      filterAndSortEntries(entries, {
        query,
        filter,
        sort,
        compact: false,
        groups,
      }),
    [entries, query, filter, sort, groups],
  );

  const canCollapse = allItems.length > MAX_COMPACT_PROPERTIES;
  const hasMore = !expanded && canCollapse;
  const visible = hasMore ? allItems.slice(0, MAX_COMPACT_PROPERTIES) : allItems;
  const hiddenCount = hasMore ? allItems.length - MAX_COMPACT_PROPERTIES : 0;
  const activeFilterCount =
    (filter !== "All" ? 1 : 0) + (sort !== "attention" ? 1 : 0);
  const sortLabel =
    SORT_OPTIONS.find(([v]) => v === sort)?.[1] || "Needs attention";
  const hasAnyFilter = Boolean(query.trim()) || activeFilterCount > 0;
  const countText =
    hiddenCount > 0
      ? `${visible.length} of ${allItems.length}`
      : allItems.length !== entries.length
        ? `${allItems.length} of ${entries.length}`
        : `${allItems.length}`;

  return (
    <section ref={directoryRef} id="overview-properties" className="cxDirectory">
      <div className="between cxDirHead">
        <h2 className="cxDirHeading">
          Properties <span className="cxCount">({countText})</span>
        </h2>
      </div>

      <div className="cxDirTools">
        <div className="cxDirSearch">
          <input
            type="search"
            aria-label="Search properties or units"
            placeholder="Search properties or units"
            value={query}
            onChange={(e) => patchGallery({ query: e.target.value })}
          />
        </div>
        <button
          type="button"
          className="cxFilterToggle"
          aria-expanded={filterOpen}
          aria-controls="cx-gallery-filters"
          data-active={activeFilterCount > 0 ? "true" : undefined}
          onClick={() => patchGallery({ filterOpen: !filterOpen })}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>Filter &amp; sort</span>
          {activeFilterCount > 0 && (
            <span className="cxFilterBadge">{activeFilterCount}</span>
          )}
        </button>
        {!filterOpen && activeFilterCount > 0 && (
          <div className="cxActiveFilters">
            {filter !== "All" && (
              <span className="cxActiveNote">Status: {filter}</span>
            )}
            {sort !== "attention" && (
              <span className="cxActiveNote">Sort: {sortLabel}</span>
            )}
            <button
              type="button"
              className="link cxFilterReset"
              onClick={() =>
                patchGallery({ query: "", filter: "All", sort: "attention" })
              }
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {filterOpen && (
        <div id="cx-gallery-filters" className="cxFilterPanel">
          <div className="cxFilterRow">
            <span className="cxFilterLabel">Unit status</span>
            <div className="cxChoiceGroup" role="group" aria-label="Unit status">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="cxChoice"
                  aria-pressed={filter === s}
                  onClick={() => patchGallery({ filter: s })}
                >
                  {s === "All" ? "All statuses" : s}
                </button>
              ))}
            </div>
          </div>
          <div className="cxFilterRow">
            <span className="cxFilterLabel">Sort by</span>
            <div className="cxChoiceGroup" role="group" aria-label="Sort properties">
              {SORT_OPTIONS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="cxChoice"
                  aria-pressed={sort === value}
                  onClick={() => patchGallery({ sort: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {hasAnyFilter && (
            <div className="cxFilterFoot">
              <button
                type="button"
                className="link cxFilterReset"
                onClick={() =>
                  patchGallery({ query: "", filter: "All", sort: "attention" })
                }
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      )}

      {visible.length > 0 ? (
        <>
          <div className="cxGallery" data-count={visible.length}>
            {visible.map((c) => {
              const location = [c.address, c.city].filter(Boolean).join(", ");
              return (
                <button
                  type="button"
                  className="cxCard cxBuilding"
                  key={c.key}
                  aria-label={"Open " + formatUnitName(c.building)}
                  onClick={(e) => {
                    if (c.id) {
                      capturePropertyMedia({
                        complexId: c.id,
                        direction: "to-hero",
                        element: e.currentTarget.querySelector(".cxMedia"),
                      });
                      go("Properties", c.id);
                    } else {
                      open("Property details", c.units[0]);
                    }
                  }}
                >
                  <div className="cxMedia" data-cx-media={c.id || undefined}>
                    {c.heroPhoto ? (
                      <img src={c.heroPhoto} alt="" decoding="async" />
                    ) : (
                      <ArchitecturalFallback tone={c.tone} />
                    )}
                  </div>

                  <div className="cxBody">
                    <div className="cxTitleRow">
                      <h3 className="cxName">{formatUnitName(c.building)}</h3>
                      <span className="cxOccNum">
                        {c.counts.occupied}/{c.counts.total} occupied
                      </span>
                    </div>
                    {location && <p className="cxLocation">{location}</p>}
                    <OccupancyBar counts={c.counts} />
                    {c.exceptions.length > 0 && (
                      <div className="cxSignals">
                        {c.exceptions.map((ex) => (
                          <span
                            key={ex.kind}
                            className={`cxSignal cxSignal--${ex.kind}`}
                          >
                            {ex.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {canCollapse && (
            <div className="cxShowAllRow">
              {hiddenCount > 0 ? (
                <button
                  type="button"
                  className="secondary cxShowAll"
                  aria-expanded="false"
                  onClick={() => patchGallery({ expanded: true })}
                >
                  Show all {allItems.length} properties
                </button>
              ) : (
                <button
                  type="button"
                  className="link cxShowAll"
                  aria-expanded="true"
                  onClick={() => patchGallery({ expanded: false })}
                >
                  Show fewer properties
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <Empty>
          {props.length
            ? "No matching properties"
            : "Add a complex or import a rent roll to begin."}
        </Empty>
      )}
      <div
        className="cxImportLinks"
        role="group"
        aria-label="Import properties"
        style={{ columnGap: 20 }}
      >
        <button
          type="button"
          className="link cxImportLink"
          onClick={() => open("Import rent roll")}
        >
          Import rent roll
        </button>
        <button
          type="button"
          className="link cxImportLink"
          onClick={() => open("Migrate from AppFolio")}
        >
          Migrate from AppFolio
        </button>
      </div>
    </section>
  );
}

function formatLayout(p) {
  if (p.bedrooms == null) return "Layout unset";
  const beds = p.bedrooms === 0 ? "Studio" : `${p.bedrooms} bd`;
  return p.bathrooms != null ? `${beds}, ${p.bathrooms} ba` : beds;
}

function UnitInspector({ unit, open, onClose }) {
  const closeBtnRef = useRef(null);
  const [renderedUnit, setRenderedUnit] = useState(unit);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (unit) {
      setRenderedUnit(unit);
      setClosing(false);
    } else if (renderedUnit) {
      if (prefersReducedMotion()) {
        setRenderedUnit(null);
        setClosing(false);
      } else {
        setClosing(true);
        closeTimerRef.current = setTimeout(() => {
          closeTimerRef.current = null;
          setRenderedUnit(null);
          setClosing(false);
        }, 150);
      }
    }
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [unit]);

  useEffect(() => {
    if (!unit) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !document.querySelector(".modal")) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [unit, onClose]);

  if (!renderedUnit) return null;
  const { p, unitLabel, status: unitStatus, lease, charges, due, residentDue, agencyDue, pendingCheck, openRepairs } =
    renderedUnit;
  const unitPhoto = p.images?.[0]?.url;
  const primaryCharge = charges.find((c) => balance([c]) > 0) || charges[0];

  return (
    <div
      className="cxInspectorLayer"
      data-closing={closing ? "true" : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="cxInspector"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cx-inspector-title"
      >
        <div className="cxInspectorBody" key={p.property_id}>
        <div className="cxInspectorHead">
          <div>
            <span className="cxInspectorKicker">Unit {unitLabel}</span>
            <h3 id="cx-inspector-title">{lease ? lease.tenant : unitStatus}</h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="cxInspectorClose"
            aria-label="Close unit details"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

      {unitPhoto && (
        <div className="cxInspectorPhoto">
          <img src={unitPhoto} alt="" loading="lazy" />
        </div>
      )}

      <div className="cxInspectorMeta">
        <Tag>{unitStatus}</Tag>
        <span>{formatLayout(p)}</span>
        <span>{p.rent_amount ? `${money(p.rent_amount)}/mo` : "Rent unset"}</span>
      </div>

      <div className="cxInspectorSection">
        <span className="cxInspectorLabel">Lease</span>
        {lease ? (
          <button
            type="button"
            className="cxInspectorRow"
            onClick={() => open("Lease details", lease)}
          >
            <FileText size={15} />
            <span>
              <b>{lease.tenant}</b>
              <small>
                {date(lease.start_date)} – {date(lease.end_date)}
              </small>
            </span>
            <ChevronRight size={15} />
          </button>
        ) : (
          <p className="cxInspectorMuted">No active lease today</p>
        )}
      </div>

      <div className="cxInspectorSection">
        <span className="cxInspectorLabel">Monthly rent</span>
        {charges.length > 0 ? (
          <button
            type="button"
            className="cxInspectorRow"
            onClick={() => open("Payment details", primaryCharge)}
          >
            <CreditCard size={15} />
            <span>
              {due > 0 ? (
                <span className="cxDue">
                  {residentDue > 0 && <b>{money(residentDue)} resident due</b>}
                  {agencyDue > 0 && <b>{money(agencyDue)} agency due</b>}
                  {pendingCheck > 0 && (
                    <small>{money(pendingCheck)} pending check</small>
                  )}
                </span>
              ) : (
                <b>Paid in full</b>
              )}
            </span>
            <ChevronRight size={15} />
          </button>
        ) : (
          <p className="cxInspectorMuted">No scheduled rent charge</p>
        )}
      </div>

      {openRepairs.length > 0 && (
        <div className="cxInspectorSection">
          <span className="cxInspectorLabel">
            Open maintenance ({openRepairs.length})
          </span>
          <div className="cxInspectorList">
            {openRepairs.slice(0, 3).map((r) => (
              <button
                key={r.id || r.repair_id}
                type="button"
                className="cxInspectorRow"
                onClick={() => open("Request details", r)}
              >
                <Wrench size={15} />
                <span>
                  <b>{r.title}</b>
                  <small>{r.priority || r.status}</small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="cxInspectorActions">
        <button
          type="button"
          className="secondary"
          onClick={() => open("Property details", p)}
        >
          <Home size={14} /> Unit details
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => open("Edit property", p)}
        >
          <Pencil size={14} /> Edit unit
        </button>
      </div>
        </div>
    </section>
    </div>
  );
}

function ComplexUnits({
  scoped,
  model,
  query: controlledQuery,
  search: controlledSearch,
  filter: controlledFilter,
  setFilter: controlledSetFilter,
}) {
  const { open } = scoped;
  const [localQuery, setLocalQuery] = useState("");
  const [localFilter, setLocalFilter] = useState("All");
  const query = controlledQuery ?? localQuery;
  const search = controlledSearch || setLocalQuery;
  const filter = controlledFilter ?? localFilter;
  const setFilter = controlledSetFilter || setLocalFilter;
  const [selectedId, setSelectedId] = useState(null);
  const lastTriggerRef = useRef(null);
  const filterChoicesRef = useRef(null);
  const filterBtnRefs = useRef(new Map());
  const filterIndicator = useMovingIndicator(filterChoicesRef, filterBtnRefs, filter);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return model.units.filter((u) => {
      if (filter === "Attention") {
        if (!u.hasAttention) return false;
      } else if (filter !== "All" && u.status !== filter) {
        return false;
      }
      if (!q) return true;
      return [u.unitLabel, u.p.name, u.lease?.tenant]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [model.units, query, filter]);

  const selectedUnit = useMemo(() => {
    if (!selectedId) return null;
    return model.units.find((u) => u.p.property_id === selectedId) || null;
  }, [model.units, selectedId]);

  const closeInspector = () => {
    setSelectedId(null);
    requestAnimationFrame(() => lastTriggerRef.current?.focus());
  };

  const statusPills = [
    { key: "All", label: "All", count: model.total },
    ...["Occupied", "Vacant", "Reserved", "Off market"]
      .filter((s) => model.counts[s] > 0)
      .map((s) => ({ key: s, label: s, count: model.counts[s], status: s })),
    ...(model.attentionCount > 0
      ? [{ key: "Attention", label: "Attention", count: model.attentionCount }]
      : []),
  ];

  const renderTile = (u) => {
    const isSelected = selectedUnit?.p.property_id === u.p.property_id;
    return (
      <div
        key={u.p.property_id}
        className="cxTile"
        data-status={u.status}
        data-selected={isSelected ? "true" : undefined}
      >
        <button
          type="button"
          className="cxTileMain"
          aria-pressed={isSelected}
          aria-label={`Inspect unit ${u.unitLabel}`}
          onClick={(e) => {
            lastTriggerRef.current = e.currentTarget;
            setSelectedId((prev) =>
              prev === u.p.property_id ? null : u.p.property_id,
            );
          }}
        >
          <div className="cxTileTop">
            <span className="cxTileUnit">{u.unitLabel}</span>
            <span className="cxTileStatus" data-status={u.status}>
              <span className="cxStatusDot" aria-hidden="true" />
              {u.status}
            </span>
          </div>
          <div className="cxTileTenant">
            {u.lease ? u.lease.tenant : formatLayout(u.p)}
          </div>
          <div className="cxTileFoot">
            <span className="cxTileRent">
              {u.p.rent_amount ? money(u.p.rent_amount) : "Rent unset"}
            </span>
            {u.due > 0 && (
              <span className="cxTileAlert">{money(u.due)} due</span>
            )}
            {u.openRepairs.length > 0 && (
              <span className="cxTileRepair">
                <Wrench size={12} aria-hidden="true" />
                {u.openRepairs.length}
              </span>
            )}
          </div>
        </button>
        <button
          type="button"
          className="cxEdit"
          aria-label={"Edit unit " + u.unitLabel}
          onClick={() => open("Edit property", u.p)}
        >
          <Pencil size={13} />
        </button>
      </div>
    );
  };

  return (
    <section className="cxUnits">
      <div className="cxUnitBar">
        <div
          ref={filterChoicesRef}
          className="cxFilterChoices"
          role="group"
          aria-label="Filter units by status"
          style={filterIndicator.style}
          data-indicator={filterIndicator.ready ? "ready" : undefined}
          data-indicator-animate={filterIndicator.animate ? "true" : "false"}
        >
          {filterIndicator.ready && (
            <span className="cxChoiceIndicator" aria-hidden="true" />
          )}
          {statusPills.map((pill) => (
            <button
              ref={(el) => {
                if (el) filterBtnRefs.current.set(pill.key, el);
                else filterBtnRefs.current.delete(pill.key);
              }}
              key={pill.key}
              type="button"
              className="cxUnitChoice"
              data-status={pill.status}
              aria-pressed={filter === pill.key}
              onClick={() => setFilter(pill.key)}
            >
              {pill.status && (
                <span className="cxStatusDot" data-status={pill.status} aria-hidden="true" />
              )}
              <span>{pill.label}</span>
              <span className="cxUnitChoiceCount">{pill.count}</span>
            </button>
          ))}
        </div>
        <div className="cxUnitSearch">
          <input
            type="search"
            aria-label="Find unit or resident"
            placeholder="Find unit or resident"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>

      {visible.length > 0 ? (
        <div className="cxMapGrid" data-count={visible.length}>
          {visible.map(renderTile)}
        </div>
      ) : (
        <Empty>No matching units</Empty>
      )}

      <UnitInspector
        unit={selectedUnit}
        open={open}
        onClose={closeInspector}
      />
    </section>
  );
}

function Landing(ctx) {
  const { complex: c, data, selected, go, open } = ctx;
  const [localTab, setLocalTab] = useState("Units");
  const [unitQuery, setUnitQuery] = useState("");
  const [unitFilter, setUnitFilter] = useState("All");
  const tab = ctx.activeTab || localTab;
  const selectTab = (nextTab) => {
    if (ctx.onTabChange) ctx.onTabChange(nextTab);
    else setLocalTab(nextTab);
  };
  const heroMediaRef = useRef(null);
  const lastHeroRectRef = useRef(null);
  const tabsRef = useRef(null);
  const tabBtnRefs = useRef(new Map());
  const tabIndicator = useMovingIndicator(tabsRef, tabBtnRefs, tab);

  useLayoutEffect(() => {
    const heroEl = heroMediaRef.current;
    const syncRect = () => {
      const rect = readElementRect(heroMediaRef.current);
      if (rect) lastHeroRectRef.current = rect;
    };
    syncRect();

    const snapshot = consumePropertyMedia(c.id, "to-hero");
    if (snapshot && heroEl) {
      playPropertyMediaFlight({ snapshot, targetElement: heroEl });
    }

    window.addEventListener("scroll", syncRect, { passive: true });
    window.addEventListener("resize", syncRect, { passive: true });
    return () => {
      window.removeEventListener("scroll", syncRect);
      window.removeEventListener("resize", syncRect);
      capturePropertyMedia({
        complexId: c.id,
        direction: "to-card",
        element: heroMediaRef.current,
        fallbackRect: lastHeroRectRef.current,
      });
    };
  }, [c.id]);
  const showCalendar = Boolean(ctx.calendarMode && COMPLEX_CALENDAR_TABS.has(tab));
  const report = usePerformance(selected, data, c.id);
  const groups = data.groups.filter((g) => g.complex_id === c.id);
  const ids = new Set(groups.map((g) => g.property_id));
  const within = (x) => ids.has(x.property_id);

  const scoped = {
    ...ctx,
    data: {
      ...data,
      groups,
      channels: data.channels.filter(within),
      files: data.files.filter(within),
    },
  };
  for (const k of [
    "props",
    "charges",
    "payments",
    "applications",
    "leases",
    "repairs",
    "expenses",
  ])
    scoped[k] = ctx[k].filter(within);

  const { props, leases, applications } = scoped;
  const model = useMemo(() => buildComplexUnits(scoped, today), [
    scoped.props,
    scoped.leases,
    scoped.repairs,
    scoped.charges,
    scoped.selected,
    scoped.data.groups,
  ]);
  const { heroPhoto } = useMemo(
    () => pickDistinctPhotos(props, new Set()),
    [props],
  );
  const tone = fallbackTone(c.id || c.building);
  const missingRentLabel =
    model.missingRentCount > 0
      ? `Asking rent missing on ${model.missingRentCount} ${model.missingRentCount === 1 ? "unit" : "units"}`
      : null;
  const unitMap = useMemo(
    () => new Map(groups.map((g) => [g.property_id, g.unit])),
    [groups],
  );
  const monthCharges = useMemo(() => monthly(scoped), [scoped.charges, scoped.selected]);
  const rentSummary =
    model.totalDue > 0
      ? model.unscheduledOccupiedCount > 0
        ? `${money(model.totalDue)} due (${model.unscheduledOccupiedCount} unscheduled)`
        : `${money(model.totalDue)} rent due`
      : model.scheduledCount === 0
        ? "No rent charges"
        : model.unscheduledOccupiedCount > 0
          ? `$0 due (${model.unscheduledOccupiedCount} unscheduled)`
          : "Rent paid";
  const repairSummary =
    model.openRepairsCount > 0
      ? model.urgentRepairsCount > 0
        ? `${model.openRepairsCount} open ${model.openRepairsCount === 1 ? "repair" : "repairs"} (${model.urgentRepairsCount} urgent)`
        : `${model.openRepairsCount} open ${model.openRepairsCount === 1 ? "repair" : "repairs"}`
      : "No open repairs";

  const rows = (items, title, info) =>
    items.length ? (
      items.map((x) => {
        const unitNo = unitMap.get(x.property_id);
        const place = unitNo ? `Unit ${unitNo}` : formatUnitName(ctx.prop(x).name);
        return (
          <Row
            key={
              x.id ||
              x.lease_id ||
              x.application_id ||
              x.repair_id ||
              x.expense_id
            }
            title={x.title || x.tenant || x.name}
            sub={[place, info(x)].filter(Boolean).join(", ")}
            onClick={() => open(title, x)}
          />
        );
      })
    ) : (
      <Empty />
    );

  return (
    <>
      <div className="cxHero">
        <div ref={heroMediaRef} className="cxHeroMedia">
          {heroPhoto ? (
            <img src={heroPhoto} alt="" />
          ) : (
            <ArchitecturalFallback tone={tone} />
          )}
        </div>
        <div className="cxHeroContent">
          <p className="cxIntro">
            {c.address}, {c.city}, {c.state} {c.zip}
          </p>
          <div className="cxHeroMeta">
            <span className="cxHeroItem">
              {model.counts.Occupied}/{model.total} occupied
            </span>
            {!showCalendar && (
              <span
                className={`cxHeroItem${model.totalDue > 0 ? " cxHeroItem--alert" : ""}`}
              >
                {rentSummary}
              </span>
            )}
            <span
              className={`cxHeroItem${model.urgentRepairsCount > 0 ? " cxHeroItem--alert" : ""}`}
            >
              {repairSummary}
            </span>
          </div>
        </div>
      </div>

      <div
        ref={tabsRef}
        className="cxTabs"
        style={tabIndicator.style}
        data-indicator={tabIndicator.ready ? "ready" : undefined}
        data-indicator-animate={tabIndicator.animate ? "true" : "false"}
      >
        {tabIndicator.ready && (
          <span className="cxTabIndicator" aria-hidden="true" />
        )}
        {[
          "Units",
          "Rent roll",
          "Leasing",
          "Listings",
          "Maintenance",
          "Expenses",
          "Documents",
          "Insights",
        ].map((t) => (
          <button
            ref={(el) => {
              if (el) tabBtnRefs.current.set(t, el);
              else tabBtnRefs.current.delete(t);
            }}
            type="button"
            key={t}
            aria-pressed={t === tab}
            onClick={() => selectTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {showCalendar && (
        <CalendarView
          ctx={scoped}
          section={tab}
          initialMonth={resolveInitialCalendarMonth({
            page: "Properties",
            activeComplex: c,
            selected,
            today,
          })}
          action={
            tab === "Maintenance"
              ? {
                  label: "New request",
                  onClick: () =>
                    open("New request", { property_id: props[0]?.property_id }),
                }
              : tab === "Expenses"
                ? {
                    label: "Add expense",
                    onClick: () =>
                      open("Add expense", { property_id: props[0]?.property_id }),
                  }
                : null
          }
        />
      )}
      <React.Activity mode={showCalendar ? "hidden" : "visible"}>
        <div className="cxTabStage" key={tab}>
          {tab === "Units" && (
            <ComplexUnits
              scoped={scoped}
              model={model}
              query={unitQuery}
              search={setUnitQuery}
              filter={unitFilter}
              setFilter={setUnitFilter}
            />
          )}
      {(tab === "Units" || tab === "Rent roll") && <RentBank complex={c} />}
      {tab === "Rent roll" && (
        <>
          {missingRentLabel && <p className="cxMissing">{missingRentLabel}</p>}
          {monthCharges.length ? (
            <div className="cxRentRoll">
              <RentRoll {...scoped} />
            </div>
          ) : (
            <Empty>No scheduled rent for this month</Empty>
          )}
        </>
      )}
      {tab === "Listings" && <Listings {...scoped} />}
      {tab === "Leasing" && (
        <div className="cxLeasing">
          <section>
            <h2>Leases ({leases.length})</h2>
            {rows(
              leases,
              "Lease details",
              (l) => date(l.start_date) + " – " + date(l.end_date),
            )}
          </section>
          <section>
            <h2>Applications ({applications.length})</h2>
            {rows(applications, "Application", (a) => a.status)}
          </section>
        </div>
      )}
      {tab === "Maintenance" && (
        <SpendingExplorer
          key={`cx-maint-${c.id}`}
          mode="maintenance"
          ctx={scoped}
          actionLabel="New request"
          onAction={() =>
            open("New request", { property_id: props[0]?.property_id })
          }
        />
      )}
      {tab === "Expenses" && (
        <SpendingExplorer
          key={`cx-exp-${c.id}`}
          mode="expenses"
          ctx={scoped}
          actionLabel="Add expense"
          onAction={() =>
            open("Add expense", { property_id: props[0]?.property_id })
          }
        />
      )}
      {tab === "Documents" && <Documents {...scoped} />}
      {tab === "Insights" && (
        <>
          {missingRentLabel && <p className="cxMissing">{missingRentLabel}</p>}
          <Performance
            key={selected}
            ctx={scoped}
            report={report}
            extraAction={
              <button
                type="button"
                className="link"
                onClick={() => go("Valuation", c.building)}
              >
                Property valuation <ChevronRight size={14} />
              </button>
            }
          />
        </>
      )}
        </div>
      </React.Activity>
    </>
  );
}

export default function Complexes(ctx) {
  return ctx.complex ? <Landing {...ctx} /> : <Directory {...ctx} />;
}
