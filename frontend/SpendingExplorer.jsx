import React, { useMemo, useState } from "react";
import { CalendarDays, Download, RotateCcw, X, Droplets, Wind, Hammer } from "lucide-react";
import { money, date, today as defaultToday, download, Row, Tag, Empty } from "./common";
import { formatAxisCurrency } from "./owner";
import {
  buildSpendingDataset,
  filterDataset,
  buildTimeSeries,
  aggregateBreakdown,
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

const DIMS_BY_MODE = {
  maintenance: [
    ["service", "Service"],
    ["unit", "Unit"],
    ["reporter", "Reporter"],
  ],
  expenses: [
    ["category", "Category"],
    ["service", "Service"],
    ["unit", "Unit"],
    ["reporter", "Reporter"],
  ],
};

function requestIcon(title) {
  if (/water|leak|faucet|plumb|pipe|sink|drain/i.test(title || "")) return Droplets;
  if (/ac\b|cool|heat|hvac|furnace|thermostat/i.test(title || "")) return Wind;
  return Hammer;
}

export default function SpendingExplorer({
  mode = "maintenance",
  ctx,
  actionLabel,
  onAction,
  initialFilter = "All",
}) {
  const businessToday = ctx.me?.today || defaultToday;
  const dims = DIMS_BY_MODE[mode] || DIMS_BY_MODE.maintenance;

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
  const [dim, setDim] = useState(mode === "expenses" ? "category" : "service");
  const [repeatFilter, setRepeatFilter] = useState("all"); // "all" | "repeat" | "single"
  const [sliceFilter, setSliceFilter] = useState(null); // { dim, key, label } | null
  const [statusFilter, setStatusFilter] = useState(
    ["All", "Open", "Resolved"].includes(initialFilter) ? initialFilter : "All",
  );
  const [query, setQuery] = useState("");

  const activeMetric = mode === "maintenance" ? metric : "spend";
  const [startDate, endDate] = range;
  const isCustomRange =
    startDate !== defaultRange[0] || endDate !== defaultRange[1];

  // Filtered data WITHOUT sliceFilter (so donut stays populated while highlighting the selected slice)
  const baseFiltered = useMemo(
    () =>
      filterDataset(dataset, {
        startDate,
        endDate,
        repeatFilter,
        sliceFilter: null,
        statusFilter: mode === "maintenance" ? statusFilter : "All",
        query,
      }),
    [dataset, startDate, endDate, repeatFilter, statusFilter, query, mode],
  );

  // Fully filtered data (with sliceFilter applied) — drives time series, headline total, and records list
  const filtered = useMemo(
    () =>
      sliceFilter
        ? filterDataset(dataset, {
            startDate,
            endDate,
            repeatFilter,
            sliceFilter,
            statusFilter: mode === "maintenance" ? statusFilter : "All",
            query,
          })
        : baseFiltered,
    [
      dataset,
      startDate,
      endDate,
      repeatFilter,
      sliceFilter,
      statusFilter,
      query,
      mode,
      baseFiltered,
    ],
  );

  // Overview series across fullRange (respecting repeat/slice/status/query filters)
  const overviewFiltered = useMemo(
    () =>
      filterDataset(dataset, {
        startDate: fullRange[0],
        endDate: fullRange[1],
        repeatFilter,
        sliceFilter,
        statusFilter: mode === "maintenance" ? statusFilter : "All",
        query,
      }),
    [dataset, fullRange, repeatFilter, sliceFilter, statusFilter, query, mode],
  );

  const series = useMemo(
    () =>
      buildTimeSeries(filtered, {
        startDate,
        endDate,
        metric: activeMetric,
      }),
    [filtered, startDate, endDate, activeMetric],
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

  const breakdown = useMemo(
    () =>
      aggregateBreakdown(baseFiltered, {
        dim,
        metric: activeMetric,
      }),
    [baseFiltered, dim, activeMetric],
  );

  const selectedKey =
    sliceFilter && sliceFilter.dim === dim ? sliceFilter.key : null;

  // Reporter drilldown (when grouped by reporter and a real reporter slice is selected)
  const reporterSummary = useMemo(() => {
    if (
      !sliceFilter ||
      sliceFilter.dim !== "reporter" ||
      sliceFilter.key === "__unlinked__"
    ) {
      return null;
    }
    const scopedPayments = Array.isArray(ctx.charges)
      ? ctx.charges
      : ctx.payments || ctx.data?.payments || [];
    return buildReporterSummary({
      reporterId: sliceFilter.key,
      reporterName: sliceFilter.label,
      startDate,
      endDate,
      repeatFilter,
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
    sliceFilter,
    startDate,
    endDate,
    repeatFilter,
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
      setSliceFilter(null);
      return;
    }
    const found = breakdown.slices.find((s) => s.key === key);
    if (found) setSliceFilter({ dim, key: found.key, label: found.label });
  };

  const handleDimChange = (nextDim) => {
    setDim(nextDim);
    if (sliceFilter && sliceFilter.dim !== nextDim) {
      setSliceFilter(null);
    }
  };

  const formatMetricValue = (v) =>
    activeMetric === "requests"
      ? `${v} ${v === 1 ? "request" : "requests"}`
      : money(v);

  const formatMetricTick = (v) =>
    activeMetric === "requests" ? String(Math.round(v)) : formatAxisCurrency(v);

  const headlineValue =
    activeMetric === "requests"
      ? `${filtered.requestCount} ${filtered.requestCount === 1 ? "request" : "requests"}`
      : money(fromCents(filtered.totalCents));

  const rangeSummary = `${date(startDate)} – ${date(endDate)}${
    series.granularity === "day" ? " · Daily" : ""
  }${
    activeMetric === "requests" && filtered.unpaidRequestCount > 0
      ? ` · ${filtered.unpaidRequestCount} without payment`
      : ""
  }`;

  // Unified underlying list items (reconciles directly with chart & keeps unpaid requests visible)
  const unpaidRequests = useMemo(() => {
    if (mode !== "maintenance") return [];
    return filtered.requests.filter((r) => r.allTimePaidCents <= 0);
  }, [mode, filtered.requests]);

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
  }, [mode, ctx.expenses, ctx.props, ctx.data?.chart, startDate, endDate, allRecordsDates, query]);

  const totalScopedExpenses = useMemo(() => {
    if (mode !== "expenses") return 0;
    const propIds = new Set((ctx.props || []).map((p) => p.property_id));
    return (ctx.expenses || []).filter((e) => propIds.has(e.property_id)).length;
  }, [mode, ctx.expenses, ctx.props]);

  const allExpenseTotalCents = useMemo(
    () => allExpenseRecords.reduce((acc, r) => acc + r.cents, 0),
    [allExpenseRecords],
  );

  const showingAllRecords = mode === "expenses" && expenseView === "all";

  const listCount =
    mode === "maintenance"
      ? activeMetric === "spend"
        ? filtered.spend.length + unpaidRequests.length
        : filtered.requests.length
      : showingAllRecords
        ? allExpenseRecords.length
        : filtered.spend.length;

  const hasSeriesData = series.points.some((p) => p.value !== 0);
  const hasOverviewData = overviewSeries.points.some((p) => p.value !== 0);
  const showCompactEmpty = !hasSeriesData && !hasOverviewData;
  const showBreakdownCard =
    !showCompactEmpty ||
    breakdown.slices.length > 0 ||
    breakdown.adjustments.length > 0 ||
    Boolean(reporterSummary) ||
    repeatFilter !== "all";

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
          ...filtered.spend.map((s) =>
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

  return (
    <div className="spExplorer">
      {/* 1. Primary Time-Series & Brush Card */}
      <section className="spCard">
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
              filtered.requestCount > 0 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => setMetric("requests")}
                >
                  View {filtered.requestCount}{" "}
                  {filtered.requestCount === 1 ? "request" : "requests"}
                </button>
              )}
          </div>
        ) : (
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
            onPointClick={series.granularity === "month" ? handleMonthClick : null}
            onReset={handleResetRange}
            emptyLabel={emptyChartText}
          />
        )}
      </section>

      {/* 2. Interactive Donut Breakdown Card */}
      {showBreakdownCard && <section className="spCard">
        <div className="spBreakdownHead">
          <div className="spDimTabs" role="group" aria-label="Group breakdown by">
            {dims.map(([k, title]) => (
              <button
                key={k}
                type="button"
                aria-pressed={dim === k}
                onClick={() => handleDimChange(k)}
              >
                {title}
              </button>
            ))}
          </div>

          <div
            className="spSeg"
            role="group"
            aria-label="Repeat service filter"
            title="Repeat identifies the same unit and service across multiple requests or invoices"
          >
            {[
              ["all", "All"],
              ["repeat", "Repeat"],
              ["single", "Single"],
            ].map(([k, title]) => (
              <button
                key={k}
                type="button"
                aria-pressed={repeatFilter === k}
                onClick={() => setRepeatFilter(k)}
              >
                {title}
              </button>
            ))}
          </div>
        </div>

        <DonutBreakdown
          slices={breakdown.slices}
          selectedKey={selectedKey}
          onSelect={handleSelectSlice}
          totalLabel={
            activeMetric === "requests" ? "Total requests" : "Selected period"
          }
          formatCenter={(sel) => {
            if (activeMetric === "requests") {
              const n = sel ? sel.requestCount : breakdown.positiveTotal;
              return `${n}`;
            }
            const cents = sel ? sel.cents : breakdown.positiveTotal;
            return money(fromCents(cents));
          }}
          formatRowValue={(s) =>
            activeMetric === "requests"
              ? `${s.requestCount} ${s.requestCount === 1 ? "req" : "reqs"}`
              : money(s.amount)
          }
          formatRowMeta={(s, pct) =>
            activeMetric === "requests"
              ? s.cents !== 0
                ? `${money(s.amount)} · ${pct}%`
                : s.allTimePaidCents > 0
                  ? `Paid outside range · ${pct}%`
                  : `No payment · ${pct}%`
              : s.requestCount > 0
                ? `${s.requestCount} ${s.requestCount === 1 ? "req" : "reqs"} · ${pct}%`
                : `${s.itemCount} ${s.itemCount === 1 ? "item" : "items"} · ${pct}%`
          }
          emptyLabel={
            activeMetric === "requests"
              ? "No requests match the current filters."
              : "No positive posted spend matches the current filters."
          }
        />

        {breakdown.adjustments.length > 0 && (
          <p className="spAdjustNote">
            Net credits/reversals excluded from ring:{" "}
            {breakdown.adjustments
              .map((a) => `${a.label} (${money(a.amount)})`)
              .join(", ")}
          </p>
        )}

        {reporterSummary && (
          <div className="spReporterCard" role="region" aria-label="Reporter summary">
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
      </section>}

      {/* 3. Unified Underlying Operations List */}
      <section className="spListCard">
        <div className="spListBar">
          <div className="spListBarLeft">
            <h3>{mode === "maintenance" ? "Maintenance records" : "Expense records"}</h3>
            <span className="spListCount">
              {listCount}
              {showingAllRecords && allExpenseRecords.length > 0
                ? ` · ${money(fromCents(allExpenseTotalCents))}`
                : ""}
            </span>
            {mode === "expenses" && (
              <div className="spSeg" role="group" aria-label="Expense list scope">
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
                  All records{totalScopedExpenses > 0 ? ` (${totalScopedExpenses})` : ""}
                </button>
              </div>
            )}
            {!showingAllRecords && sliceFilter && (
              <button
                type="button"
                className="spFilterChip"
                onClick={() => setSliceFilter(null)}
              >
                {sliceFilter.label}
                <X size={13} />
              </button>
            )}
            {!showingAllRecords && repeatFilter !== "all" && (
              <button
                type="button"
                className="spFilterChip"
                onClick={() => setRepeatFilter("all")}
              >
                {repeatFilter === "repeat" ? "Repeat" : "Single"}
                <X size={13} />
              </button>
            )}
          </div>

          <div className="spListTools">
            <input
              type="search"
              placeholder={
                mode === "maintenance" ? "Search maintenance" : "Search expenses"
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
        ) : mode === "maintenance" ? (
          activeMetric === "requests" ? (
            filtered.requests.map((r) => {
              const Icon = requestIcon(r.title);
              return (
                <Row
                  key={`req-${r.id}`}
                  title={r.title}
                  sub={`${r.unitName} · ${date(r.createdDate)} · ${r.reporterName}${
                    r.isRepeat ? " · Repeat" : ""
                  }`}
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
                        <span className="spPaidOutsideBadge">Paid outside range</span>
                      ) : (
                        <span className="spUnpaidBadge">No payment</span>
                      )}
                      <Tag>{r.status === "Open" ? r.priority : r.status}</Tag>
                    </span>
                  }
                  onClick={() => ctx.open("Request details", r.raw)}
                />
              );
            })
          ) : (
            <>
              {filtered.spend.map((s) => {
                const Icon = s.repair ? requestIcon(s.repair.title) : Hammer;
                return (
                  <Row
                    key={`spend-${s.id}`}
                    title={s.expense?.title || s.repair?.title || s.bill?.title || s.memo || s.service}
                    sub={`${s.unitName} · ${date(s.posted)} · ${
                      s.repair ? s.reporterName : "No linked request"
                    }${s.isRepeat ? " · Repeat" : ""}`}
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
              })}
              {unpaidRequests.map((r) => {
                const Icon = requestIcon(r.title);
                return (
                  <Row
                    key={`unpaid-${r.id}`}
                    title={r.title}
                    sub={`${r.unitName} · ${date(r.createdDate)} · ${r.reporterName}${
                      r.isRepeat ? " · Repeat" : ""
                    }`}
                    left={
                      <span className={"tile " + r.priority}>
                        <Icon />
                      </span>
                    }
                    right={
                      <span className="spRecordMeta">
                        <span className="spUnpaidBadge">No payment</span>
                        <Tag>{r.status === "Open" ? r.priority : r.status}</Tag>
                      </span>
                    }
                    onClick={() => ctx.open("Request details", r.raw)}
                  />
                );
              })}
            </>
          )
        ) : showingAllRecords ? (
          allExpenseRecords.map((r) => (
            <Row
              key={`all-exp-${r.id}`}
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
          ))
        ) : (
          filtered.spend.map((s) => (
            <Row
              key={`exp-${s.id}`}
              title={s.expense?.title || s.bill?.title || s.memo || s.service}
              sub={`${s.unitName} · ${date(s.posted)} · ${s.categoryName}${
                s.reporterId ? ` · ${s.reporterName}` : ""
              }${s.isRepeat ? " · Repeat" : ""}`}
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
          ))
        )}
      </section>
    </div>
  );
}
