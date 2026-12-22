import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Droplets,
  Hammer,
  RotateCcw,
  Wind,
  X,
} from "lucide-react";
import {
  money,
  date,
  today as defaultToday,
  download,
  Row,
  Tag,
  Empty,
} from "./common";
import { formatAxisCurrency } from "./owner";
import {
  buildSpendingDataset,
  filterDataset,
  buildTimeSeries,
  aggregateBreakdown,
  getAvailableDimensions,
  buildReporterSummary,
  defaultDateWindow,
  defaultExplorerRange,
  defaultExplorerMetric,
  filterAllExpenseRecords,
  parseUtcDay,
  formatUtcDay,
  monthBounds,
  fromCents,
} from "./spending";
import BrushSeriesChart from "./BrushSeriesChart.jsx";
import DonutBreakdown from "./DonutBreakdown.jsx";
import "./spending.css";

const DEFAULT_VISIBLE_RECORDS = 5;

const DIM_PLURAL = {
  category: "categories",
  property: "properties",
  unit: "units",
  service: "services",
  reporter: "people",
};

function requestIcon(title) {
  if (/water|leak|faucet|plumb|pipe|sink|drain/i.test(title || ""))
    return Droplets;
  if (/ac\b|cool|heat|hvac|furnace|thermostat/i.test(title || "")) return Wind;
  return Hammer;
}

function GroupByMenu({ dimensions, value, onChange }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);

  const active =
    dimensions.find((d) => d.key === value) || dimensions[0] || null;

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onDocKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDocDown);
    document.addEventListener("keydown", onDocKey);
    return () => {
      document.removeEventListener("pointerdown", onDocDown);
      document.removeEventListener("keydown", onDocKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const idx = Math.max(
      0,
      dimensions.findIndex((d) => d.key === value),
    );
    itemRefs.current[idx]?.focus();
  }, [open, dimensions, value]);

  if (!active) return null;

  if (dimensions.length <= 1) {
    return (
      <span className="spGroupStatic">
        By {active.label.toLowerCase()}
      </span>
    );
  }

  const onMenuKeyDown = (e) => {
    const count = dimensions.length;
    const cur = itemRefs.current.findIndex((el) => el === document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      itemRefs.current[(cur + 1 + count) % count]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      itemRefs.current[(cur - 1 + count) % count]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      itemRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      itemRefs.current[count - 1]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className="spGroupMenu" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="spMenuTrigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="spMenuPrefix">Group by</span>
        <span className="spMenuValue">{active.label}</span>
        <ChevronDown
          size={14}
          className={open ? "spChevronOpen" : undefined}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={menuId}
          className="spMenuPopover"
          role="menu"
          aria-label="Group breakdown by"
          onKeyDown={onMenuKeyDown}
        >
          {dimensions.map((d, idx) => {
            const checked = d.key === active.key;
            return (
              <button
                key={d.key}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                className="spMenuItem"
                onClick={() => {
                  onChange(d.key);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <span>{d.label}</span>
                {checked && <Check size={14} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function SpendingExplorer({
  mode = "maintenance",
  ctx,
  actionLabel,
  onAction,
  initialFilter = "All",
}) {
  const businessToday = ctx.me?.today || defaultToday;

  // Build scoped dataset from authoritative /api/state tables
  const dataset = useMemo(
    () =>
      buildSpendingDataset({
        mode,
        props: ctx.props || [],
        journal: ctx.data?.journal || [],
        book: ctx.data?.book || [],
        expenses: ctx.expenses || [],
        bills: ctx.data?.bills || [],
        vendors: ctx.data?.vendors || [],
        repairs: ctx.repairs || [],
        chart: ctx.data?.chart || [],
        groups: ctx.data?.groups || [],
        complexes: ctx.data?.complexes || [],
      }),
    [
      mode,
      ctx.props,
      ctx.data?.journal,
      ctx.data?.book,
      ctx.expenses,
      ctx.data?.bills,
      ctx.data?.vendors,
      ctx.repairs,
      ctx.data?.chart,
      ctx.data?.groups,
      ctx.data?.complexes,
    ],
  );

  // Full available bounds & default 12-month window ending on Glen business date
  const { fullRange, defaultRange } = useMemo(() => {
    const allDates = [
      ...dataset.spendEntries.map((s) => s.posted),
      ...dataset.requestRecords.map((r) => r.createdDate),
    ];
    return defaultDateWindow(businessToday, allDates);
  }, [businessToday, dataset]);

  const initialRange = useMemo(
    () =>
      defaultExplorerRange({
        mode,
        initialFilter,
        fullRange,
        defaultRange,
      }),
    [mode, initialFilter, fullRange, defaultRange],
  );

  const initialMetric = useMemo(
    () =>
      defaultExplorerMetric({
        mode,
        initialFilter,
        dataset,
        initialRange,
      }),
    [mode, initialFilter, dataset, initialRange],
  );

  const [range, setRange] = useState(initialRange);
  const [showDates, setShowDates] = useState(false);
  const [metric, setMetric] = useState(initialMetric); // "spend" | "requests" (maintenance only)
  const [expenseView, setExpenseView] = useState("operating"); // "operating" | "all" (expenses only)
  const [allRecordsDates, setAllRecordsDates] = useState("all"); // "all" | "range"
  const [preferredDim, setPreferredDim] = useState(null);
  const [drillSlice, setDrillSlice] = useState(null); // { dim, key, label } | null (local drill into records)
  const [statusFilter, setStatusFilter] = useState(
    ["All", "Open", "Resolved"].includes(initialFilter) ? initialFilter : "All",
  );
  const [query, setQuery] = useState("");
  const [recordsExpanded, setRecordsExpanded] = useState(
    initialFilter === "Open",
  );

  const activeMetric = mode === "maintenance" ? metric : "spend";
  const [startDate, endDate] = range;
  const isCustomRange =
    startDate !== defaultRange[0] || endDate !== defaultRange[1];

  // Stable window dataset for top trend + breakdown (no surprise global filters from slice/search/status)
  const windowFiltered = useMemo(
    () =>
      filterDataset(dataset, {
        startDate,
        endDate,
      }),
    [dataset, startDate, endDate],
  );

  // Overview series across fullRange (stays rock-solid across dimension/drill/search changes)
  const overviewFiltered = useMemo(
    () =>
      filterDataset(dataset, {
        startDate: fullRange[0],
        endDate: fullRange[1],
      }),
    [dataset, fullRange],
  );

  const series = useMemo(
    () =>
      buildTimeSeries(windowFiltered, {
        startDate,
        endDate,
        metric: activeMetric,
      }),
    [windowFiltered, startDate, endDate, activeMetric],
  );

  const overviewSeries = useMemo(
    () =>
      buildTimeSeries(overviewFiltered, {
        startDate: fullRange[0],
        endDate: fullRange[1],
        metric: activeMetric,
        forceGranularity: "month",
      }),
    [overviewFiltered, fullRange, activeMetric],
  );

  // Meaningful, non-redundant breakdown dimensions for the current window
  const { dimensions: availableDims, defaultDim } = useMemo(
    () =>
      getAvailableDimensions(windowFiltered, {
        mode,
        metric: activeMetric,
      }),
    [windowFiltered, mode, activeMetric],
  );

  const activeDim = useMemo(() => {
    if (preferredDim && availableDims.some((d) => d.key === preferredDim)) {
      return preferredDim;
    }
    return defaultDim;
  }, [preferredDim, availableDims, defaultDim]);

  const breakdown = useMemo(
    () =>
      aggregateBreakdown(windowFiltered, {
        dim: activeDim,
        metric: activeMetric,
      }),
    [windowFiltered, activeDim, activeMetric],
  );

  // Local drill slice applies only when its dimension & key still match the active breakdown
  const activeDrill = useMemo(() => {
    if (!drillSlice || drillSlice.dim !== activeDim) return null;
    const exists =
      breakdown.slices.some((s) => s.key === drillSlice.key) ||
      breakdown.adjustments.some((a) => a.key === drillSlice.key);
    return exists ? drillSlice : null;
  }, [drillSlice, activeDim, breakdown]);

  const selectedKey = activeDrill ? activeDrill.key : null;

  // Local records list dataset (respects local drill, statusFilter, and search query)
  const recordsFiltered = useMemo(
    () =>
      filterDataset(dataset, {
        startDate,
        endDate,
        sliceFilter: activeDrill,
        statusFilter: mode === "maintenance" ? statusFilter : "All",
        query,
      }),
    [dataset, startDate, endDate, activeDrill, statusFilter, query, mode],
  );

  // Requested-by drilldown (when grouped by "reporter" and a real person slice is selected)
  const reporterSummary = useMemo(() => {
    if (
      !activeDrill ||
      activeDrill.dim !== "reporter" ||
      activeDrill.key === "__unlinked__"
    ) {
      return null;
    }
    const scopedPayments = Array.isArray(ctx.charges)
      ? ctx.charges
      : ctx.payments || ctx.data?.payments || [];
    return buildReporterSummary({
      reporterId: activeDrill.key,
      reporterName: activeDrill.label,
      startDate,
      endDate,
      statusFilter: mode === "maintenance" ? statusFilter : "All",
      query,
      dataset,
      journal: ctx.data?.journal || [],
      book: ctx.data?.book || [],
      leases: ctx.leases || [],
      payments: scopedPayments,
      props: ctx.props || [],
    });
  }, [
    activeDrill,
    startDate,
    endDate,
    statusFilter,
    query,
    mode,
    dataset,
    ctx.data?.journal,
    ctx.data?.book,
    ctx.leases,
    ctx.charges,
    ctx.data?.payments,
    ctx.payments,
    ctx.props,
  ]);

  const fullBounds = useMemo(
    () => [parseUtcDay(fullRange[0]), parseUtcDay(fullRange[1])],
    [fullRange],
  );
  const windowBounds = useMemo(
    () => [parseUtcDay(startDate), parseUtcDay(endDate)],
    [startDate, endDate],
  );

  const handleWindowChange = ([sMs, eMs]) => {
    const nextStart = formatUtcDay(sMs);
    const nextEnd = formatUtcDay(eMs);
    if (nextStart <= nextEnd) setRange([nextStart, nextEnd]);
  };

  const handleMonthClick = (pt) => {
    if (!pt?.key || pt.key.length !== 7) return;
    const [mStart, mEnd] = monthBounds(pt.key);
    const clampedEnd = mEnd > fullRange[1] ? fullRange[1] : mEnd;
    const clampedStart = mStart < fullRange[0] ? fullRange[0] : mStart;
    setRange([clampedStart, clampedEnd]);
  };

  const handleResetRange = () => setRange(defaultRange);

  const handleSelectSlice = (key) => {
    if (!key) {
      setDrillSlice(null);
      return;
    }
    const found =
      breakdown.slices.find((s) => s.key === key) ||
      breakdown.adjustments.find((a) => a.key === key);
    if (found) {
      setDrillSlice({ dim: activeDim, key: found.key, label: found.label });
      if (mode === "expenses" && expenseView === "all") {
        setExpenseView("operating");
      }
    }
  };

  const handleDimChange = (nextDim) => {
    setPreferredDim(nextDim);
    if (drillSlice && drillSlice.dim !== nextDim) {
      setDrillSlice(null);
    }
  };

  const formatMetricValue = (v) =>
    activeMetric === "requests"
      ? `${v} ${v === 1 ? "request" : "requests"}`
      : money(v);

  const formatMetricTick = (v) =>
    activeMetric === "requests"
      ? String(Math.round(v))
      : formatAxisCurrency(v);

  const headlineValue =
    activeMetric === "requests"
      ? `${windowFiltered.requestCount} ${windowFiltered.requestCount === 1 ? "request" : "requests"}`
      : money(fromCents(windowFiltered.totalCents));

  const allRequestsUnpaid =
    activeMetric === "requests" &&
    windowFiltered.requestCount > 0 &&
    windowFiltered.unpaidRequestCount === windowFiltered.requestCount;

  const rangeSummary = `${date(startDate)} – ${date(endDate)}${
    series.granularity === "day" ? " · Daily" : ""
  }${
    activeMetric === "requests" && windowFiltered.unpaidRequestCount > 0
      ? allRequestsUnpaid
        ? " · No payments recorded"
        : ` · ${windowFiltered.unpaidRequestCount} unpaid`
      : ""
  }`;

  // Underlying list items (local drill & filters applied)
  const unpaidRequests = useMemo(() => {
    if (mode !== "maintenance") return [];
    return recordsFiltered.requests.filter((r) => r.allTimePaidCents <= 0);
  }, [mode, recordsFiltered.requests]);

  const allExpenseRecords = useMemo(() => {
    if (mode !== "expenses") return [];
    return filterAllExpenseRecords({
      expenses: ctx.expenses || [],
      props: ctx.props || [],
      chart: ctx.data?.chart || [],
      startDate,
      endDate,
      allDates: allRecordsDates === "all",
      query,
    });
  }, [
    mode,
    ctx.expenses,
    ctx.props,
    ctx.data?.chart,
    startDate,
    endDate,
    allRecordsDates,
    query,
  ]);

  const allExpenseTotalCents = useMemo(
    () => allExpenseRecords.reduce((acc, r) => acc + r.cents, 0),
    [allExpenseRecords],
  );

  const showingAllRecords = mode === "expenses" && expenseView === "all";

  // Build unified flat list of record descriptors so collapsing behind count/action is clean & consistent
  const recordRows = useMemo(() => {
    if (mode === "maintenance") {
      if (activeMetric === "requests") {
        return recordsFiltered.requests.map((r) => ({
          kind: "request",
          key: `req-${r.id}`,
          item: r,
        }));
      }
      return [
        ...recordsFiltered.spend.map((s) => ({
          kind: "maint-spend",
          key: `spend-${s.id}`,
          item: s,
        })),
        ...unpaidRequests.map((r) => ({
          kind: "unpaid-request",
          key: `unpaid-${r.id}`,
          item: r,
        })),
      ];
    }
    if (showingAllRecords) {
      return allExpenseRecords.map((r) => ({
        kind: "all-expense",
        key: `all-exp-${r.id}`,
        item: r,
      }));
    }
    return recordsFiltered.spend.map((s) => ({
      kind: "operating-expense",
      key: `exp-${s.id}`,
      item: s,
    }));
  }, [
    mode,
    activeMetric,
    recordsFiltered.requests,
    recordsFiltered.spend,
    unpaidRequests,
    showingAllRecords,
    allExpenseRecords,
  ]);

  const listCount = recordRows.length;
  const visibleRecords = recordsExpanded
    ? recordRows
    : recordRows.slice(0, DEFAULT_VISIBLE_RECORDS);
  const hiddenRecordCount = Math.max(0, listCount - visibleRecords.length);

  const hasSeriesData = series.points.some((p) => p.value !== 0);
  const hasOverviewData = overviewSeries.points.some((p) => p.value !== 0);
  const showCompactEmpty = !hasSeriesData && !hasOverviewData;
  const hasBreakdownContent =
    breakdown.slices.length > 0 || breakdown.adjustments.length > 0;

  const emptyChartText =
    activeMetric === "requests"
      ? "No maintenance requests in this period."
      : mode === "maintenance"
        ? "No posted maintenance payments in this period."
        : "No posted operating expenses in this period.";

  const exportShownExpenses = () => {
    const escapeCell = (s) =>
      '"' +
      String(s ?? "")
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const csvRows = showingAllRecords
      ? [
          "Property,Item,Account,Date,Amount USD",
          ...allExpenseRecords.map((r) =>
            [
              r.unitName,
              r.title,
              `${r.accountCode} ${r.accountName}`,
              r.incurred,
              r.amount,
            ]
              .map(escapeCell)
              .join(","),
          ),
        ]
      : [
          "Property,Item,Account,Posted Date,Amount USD,Type",
          ...recordsFiltered.spend.map((s) =>
            [
              s.unitName,
              s.expense?.title || s.bill?.title || s.memo || s.service,
              `${s.categoryCode} ${s.categoryName}`,
              s.posted,
              fromCents(s.cents),
              s.isReversal ? "Reversal" : "Posted expense",
            ]
              .map(escapeCell)
              .join(","),
          ),
        ];
    const filename = showingAllRecords
      ? allRecordsDates === "all" && !query.trim()
        ? "Expenses-all.csv"
        : "Expenses-filtered.csv"
      : "Operating-expenses-filtered.csv";
    download(new Blob([csvRows.join("\n")], { type: "text/csv" }), filename);
  };

  const exportButtonLabel = showingAllRecords
    ? allRecordsDates === "all" && !query.trim()
      ? "Export all"
      : "Export filtered"
    : "Export operating";

  const activeDimLabel =
    availableDims.find((d) => d.key === activeDim)?.label || "Group";

  return (
    <div className="spExplorer">
      {/* 1. Unified High-Level Interactive Canvas (borderless, airy) */}
      <section className="spCanvas" aria-label={mode === "maintenance" ? "Maintenance overview" : "Expenses overview"}>
        <div className="spHead">
          <div className="spHeadline">
            <strong className="spTotal">{headlineValue}</strong>
            <span className="spRangeMeta">{rangeSummary}</span>
          </div>

          <div className="spHeadControls">
            {mode === "maintenance" && (
              <div className="spSeg" role="group" aria-label="Chart metric">
                <button
                  type="button"
                  aria-pressed={activeMetric === "spend"}
                  onClick={() => setMetric("spend")}
                >
                  Spend
                </button>
                <button
                  type="button"
                  aria-pressed={activeMetric === "requests"}
                  onClick={() => setMetric("requests")}
                >
                  Requests
                </button>
              </div>
            )}

            <button
              type="button"
              className={`spBtn${showDates ? " spBtnActive" : ""}`}
              aria-expanded={showDates}
              onClick={() => setShowDates((v) => !v)}
            >
              <CalendarDays size={14} />
              Dates
            </button>

            {isCustomRange && (
              <button
                type="button"
                className="spBtn"
                onClick={handleResetRange}
              >
                <RotateCcw size={13} />
                Reset
              </button>
            )}

            {actionLabel && onAction && (
              <button type="button" className="link" onClick={onAction}>
                {actionLabel}
              </button>
            )}
          </div>
        </div>

        {showDates && (
          <div className="spDateBar">
            <label>
              Start
              <input
                type="date"
                aria-label="Start date"
                min={fullRange[0]}
                max={endDate}
                value={startDate}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && v <= endDate) setRange([v, endDate]);
                }}
              />
            </label>
            <label>
              End
              <input
                type="date"
                aria-label="End date"
                min={startDate}
                max={fullRange[1]}
                value={endDate}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v && v >= startDate) setRange([startDate, v]);
                }}
              />
            </label>
          </div>
        )}

        {showCompactEmpty ? (
          <div className="spCompactEmpty">
            <span>{emptyChartText}</span>
            {mode === "maintenance" &&
              activeMetric === "spend" &&
              windowFiltered.requestCount > 0 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => setMetric("requests")}
                >
                  View {windowFiltered.requestCount}{" "}
                  {windowFiltered.requestCount === 1 ? "request" : "requests"}
                </button>
              )}
          </div>
        ) : (
          <div
            className={`spWorkspace${hasBreakdownContent ? "" : " spWorkspaceSingle"}`}
          >
            <div className="spTrendPane">
              <BrushSeriesChart
                points={series.points}
                overviewPoints={overviewSeries.points}
                fullBounds={fullBounds}
                windowBounds={windowBounds}
                granularity={series.granularity}
                label={
                  mode === "maintenance"
                    ? activeMetric === "requests"
                      ? "Maintenance requests over time"
                      : "Maintenance spend over time"
                    : "Operating expenses over time"
                }
                formatValue={formatMetricValue}
                formatTick={formatMetricTick}
                onWindowChange={handleWindowChange}
                onPointClick={
                  series.granularity === "month" ? handleMonthClick : null
                }
                onReset={handleResetRange}
                integerTicks={activeMetric === "requests"}
                emptyLabel={emptyChartText}
              />
            </div>

            {hasBreakdownContent && (
              <div className="spBreakdownPane">
                <div className="spBreakdownHead">
                  <GroupByMenu
                    dimensions={availableDims}
                    value={activeDim}
                    onChange={handleDimChange}
                  />
                  {activeDrill && (
                    <button
                      type="button"
                      className="spClearDrill"
                      onClick={() => setDrillSlice(null)}
                    >
                      Clear
                    </button>
                  )}
                </div>

                <DonutBreakdown
                  slices={breakdown.slices}
                  adjustments={breakdown.adjustments}
                  signedRows={breakdown.signedRows}
                  maxAbsCents={breakdown.maxAbsCents}
                  selectedKey={selectedKey}
                  onSelect={handleSelectSlice}
                  dimensionPlural={DIM_PLURAL[activeDim] || "groups"}
                  formatRowValue={(s) =>
                    activeMetric === "requests"
                      ? breakdown.slices.every((x) => x.requestCount === 1)
                        ? `${Math.round(s.share * 100)}%`
                        : String(s.requestCount)
                      : money(s.amount)
                  }
                  formatRowMeta={(s, pct) => {
                    if (activeMetric === "requests") {
                      if (breakdown.slices.every((x) => x.requestCount === 1)) {
                        return s.cents !== 0 ? money(s.amount) : "";
                      }
                      return s.cents !== 0
                        ? `${money(s.amount)} · ${pct}%`
                        : `${pct}%`;
                    }
                    return `${pct}%`;
                  }}
                  formatSignedValue={(s) => money(s.amount)}
                  formatSingleMeta={(s) => {
                    if (activeMetric === "requests") {
                      const reqText = `${s.requestCount} ${s.requestCount === 1 ? "request" : "requests"}`;
                      return s.cents !== 0
                        ? `${reqText} · ${money(s.amount)}`
                        : reqText;
                    }
                    return `${s.itemCount} ${s.itemCount === 1 ? "item" : "items"}`;
                  }}
                  emptyLabel={
                    activeMetric === "requests"
                      ? "No requests in this period."
                      : "No posted spend in this period."
                  }
                />
              </div>
            )}
          </div>
        )}

        {reporterSummary && (
          <div
            className="spReporterCard"
            role="region"
            aria-label="Requested by summary"
          >
            <div className="spReporterHead">
              <b>{reporterSummary.reporterName}</b>
              <small>{reporterSummary.attributionNote}</small>
            </div>
            <div className="spReporterStats">
              <div>
                <small>Distinct requests</small>
                <strong>
                  {reporterSummary.requestCount}
                  {reporterSummary.unpaidRequestCount > 0
                    ? ` (${reporterSummary.unpaidRequestCount} unpaid)`
                    : ""}
                </strong>
              </div>
              <div>
                <small>Linked paid spend</small>
                <strong>{money(reporterSummary.linkedPaidAmount)}</strong>
              </div>
              <div>
                <small>Same-period recorded rent</small>
                <strong>
                  {reporterSummary.rentCollectedAmount !== null
                    ? money(reporterSummary.rentCollectedAmount)
                    : reporterSummary.rentStatus === "no_lease"
                      ? "No matching lease"
                      : "No recorded rent"}
                </strong>
              </div>
            </div>
            {reporterSummary.prompt && (
              <p className="spReporterPrompt">{reporterSummary.prompt}</p>
            )}
          </div>
        )}
      </section>

      {/* 2. Local Records Section (borderless, collapses long lists behind count/action) */}
      <section className="spRecords" aria-label={mode === "maintenance" ? "Maintenance records" : "Expense records"}>
        <div className="spListBar">
          <div className="spListBarLeft">
            <h3>
              {mode === "maintenance"
                ? "Maintenance records"
                : "Expense records"}
            </h3>
            {(mode !== "maintenance" ||
              activeMetric !== "requests" ||
              activeDrill ||
              statusFilter !== "All" ||
              query.trim() !== "") && (
              <span className="spListCount">
                {listCount}
                {showingAllRecords && allExpenseRecords.length > 0
                  ? ` · ${money(fromCents(allExpenseTotalCents))}`
                  : ""}
              </span>
            )}
            {mode === "expenses" && (
              <div
                className="spSeg"
                role="group"
                aria-label="Expense list scope"
              >
                <button
                  type="button"
                  aria-pressed={expenseView === "operating"}
                  onClick={() => setExpenseView("operating")}
                >
                  Operating
                </button>
                <button
                  type="button"
                  aria-pressed={expenseView === "all"}
                  onClick={() => setExpenseView("all")}
                >
                  All records
                </button>
              </div>
            )}
            {!showingAllRecords && activeDrill && (
              <button
                type="button"
                className="spFilterChip"
                onClick={() => setDrillSlice(null)}
              >
                {activeDimLabel}: {activeDrill.label}
                <X size={13} />
              </button>
            )}
          </div>

          <div className="spListTools">
            <input
              type="search"
              placeholder={
                mode === "maintenance"
                  ? "Search maintenance"
                  : "Search expenses"
              }
              aria-label="Filter records"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {mode === "maintenance" && (
              <select
                aria-label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All statuses</option>
                <option value="Open">Open</option>
                <option value="Resolved">Resolved</option>
              </select>
            )}
            {showingAllRecords && (
              <button
                type="button"
                className="spBtn"
                onClick={() =>
                  setAllRecordsDates((v) => (v === "all" ? "range" : "all"))
                }
              >
                {allRecordsDates === "all" ? "All dates" : "Selected range"}
              </button>
            )}
            {mode === "expenses" && listCount > 0 && (
              <button
                type="button"
                className="spBtn"
                onClick={exportShownExpenses}
              >
                <Download size={13} />
                {exportButtonLabel}
              </button>
            )}
          </div>
        </div>

        {listCount === 0 ? (
          <Empty>
            {mode === "maintenance"
              ? "No matching maintenance records"
              : "No matching expense records"}
          </Empty>
        ) : (
          <div className="spRecordsList">
            {visibleRecords.map((entry) => {
              if (entry.kind === "request") {
                const r = entry.item;
                const Icon = requestIcon(r.title);
                return (
                  <Row
                    key={entry.key}
                    title={r.title}
                    sub={`${r.unitName} · ${date(r.createdDate)} · ${r.reporterName}`}
                    left={
                      <span className={"tile " + r.priority}>
                        <Icon />
                      </span>
                    }
                    right={
                      <span className="spRecordMeta">
                        {r.windowPaidCents !== 0 ? (
                          <b>{money(fromCents(r.windowPaidCents))}</b>
                        ) : r.allTimePaidCents > 0 ? (
                          <span className="spPaidOutsideBadge">
                            Paid outside range
                          </span>
                        ) : !allRequestsUnpaid ? (
                          <span className="spUnpaidBadge">No payment</span>
                        ) : null}
                        <Tag>
                          {r.status === "Open" ? r.priority : r.status}
                        </Tag>
                      </span>
                    }
                    onClick={() => ctx.open("Request details", r.raw)}
                  />
                );
              }

              if (entry.kind === "maint-spend") {
                const s = entry.item;
                const Icon = s.repair ? requestIcon(s.repair.title) : Hammer;
                return (
                  <Row
                    key={entry.key}
                    title={
                      s.expense?.title ||
                      s.repair?.title ||
                      s.bill?.title ||
                      s.memo ||
                      s.service
                    }
                    sub={`${s.unitName} · ${date(s.posted)} · ${
                      s.repair ? s.reporterName : "No linked request"
                    }`}
                    left={
                      s.repair ? (
                        <span className={"tile " + s.repair.priority}>
                          <Icon />
                        </span>
                      ) : undefined
                    }
                    right={
                      <span className="spRecordMeta">
                        <b>{money(fromCents(s.cents))}</b>
                        {s.isReversal && <Tag>Reversal</Tag>}
                        {s.repair && (
                          <Tag>
                            {s.repair.status === "Open"
                              ? s.repair.priority
                              : s.repair.status}
                          </Tag>
                        )}
                      </span>
                    }
                    onClick={() =>
                      s.expense
                        ? ctx.open("Expense", s.expense)
                        : s.repair
                          ? ctx.open("Request details", s.repair)
                          : ctx.go("Books")
                    }
                  />
                );
              }

              if (entry.kind === "unpaid-request") {
                const r = entry.item;
                const Icon = requestIcon(r.title);
                return (
                  <Row
                    key={entry.key}
                    title={r.title}
                    sub={`${r.unitName} · ${date(r.createdDate)} · ${r.reporterName}`}
                    left={
                      <span className={"tile " + r.priority}>
                        <Icon />
                      </span>
                    }
                    right={
                      <span className="spRecordMeta">
                        <span className="spUnpaidBadge">No payment</span>
                        <Tag>
                          {r.status === "Open" ? r.priority : r.status}
                        </Tag>
                      </span>
                    }
                    onClick={() => ctx.open("Request details", r.raw)}
                  />
                );
              }

              if (entry.kind === "all-expense") {
                const r = entry.item;
                return (
                  <Row
                    key={entry.key}
                    title={r.title}
                    sub={`${r.unitName} · ${date(r.incurred)} · ${r.accountName} (${r.accountCode})`}
                    right={
                      <span className="spRecordMeta">
                        <b>{money(r.amount)}</b>
                        {!r.isOperating && <Tag>Non-operating</Tag>}
                      </span>
                    }
                    onClick={() => ctx.open("Expense", r.raw)}
                  />
                );
              }

              const s = entry.item;
              return (
                <Row
                  key={entry.key}
                  title={s.expense?.title || s.bill?.title || s.memo || s.service}
                  sub={`${s.unitName} · ${date(s.posted)} · ${s.categoryName}${
                    s.reporterId ? ` · ${s.reporterName}` : ""
                  }`}
                  right={
                    <span className="spRecordMeta">
                      <b>{money(fromCents(s.cents))}</b>
                      {s.isReversal && <Tag>Reversal</Tag>}
                    </span>
                  }
                  onClick={() =>
                    s.expense ? ctx.open("Expense", s.expense) : ctx.go("Books")
                  }
                />
              );
            })}

            {listCount > DEFAULT_VISIBLE_RECORDS && (
              <button
                type="button"
                className="spRecordsToggle"
                aria-expanded={recordsExpanded}
                onClick={() => setRecordsExpanded((v) => !v)}
              >
                {recordsExpanded ? (
                  <>
                    Show fewer <ChevronUp size={14} />
                  </>
                ) : (
                  <>
                    Show {hiddenRecordCount} more{" "}
                    <ChevronDown size={14} />
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
