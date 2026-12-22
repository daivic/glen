import PropertyStart from "./PropertyStart";
import Owner, { formatPeriodRange } from "./Owner.jsx";
import { Directory } from "./Complexes";
import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Wrench,
  Clock3,
  Files,
  DoorOpen,
} from "lucide-react";
import { money, sum, today } from "./common";
import { cashHistory } from "./owner";
import { usePerformance } from "./Performance";
import {
  buildCashflowRows,
  prepareChartRows,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
} from "./cashflowStack";
import { normalizeOverviewPeriod } from "./overviewPeriodModel";
import {
  computeNetOccupancy,
  computeRentCollected,
  formatPercent,
  getPeriodKeys,
  overdueRentFilter,
} from "./overviewMetrics";
const DEFAULT_VISIBLE_EXCEPTIONS = 4;

export default function Overview(ctx) {
  const {
    props,
    leases,
    repairs,
    payments,
    charges,
    applications,
    selected,
    go,
    open,
  } = ctx;
  const [showAll, setShowAll] = useState(false);
  const [highlightedSeries, setHighlightedSeries] = useState(null);

  const period = normalizeOverviewPeriod(ctx.overviewPeriod);
  const businessToday = ctx.me?.today || today;
  const performance = usePerformance(selected, ctx.data);

  const history = useMemo(
    () => buildCashflowRows(cashHistory(ctx.data.journal, selected)),
    [ctx.data.journal, selected],
  );
  const periodRows = useMemo(
    () => sliceCashflowPeriod(history, period, selected),
    [history, period, selected],
  );
  const periodKeys = useMemo(() => getPeriodKeys(periodRows), [periodRows]);
  const summary = useMemo(
    () => summarizeCashflowPeriod(periodRows),
    [periodRows],
  );
  const chartRows = useMemo(
    () =>
      period === "Month"
        ? prepareChartRows(history, periodKeys)
        : prepareChartRows(periodRows),
    [period, history, periodKeys, periodRows],
  );
  const range = formatPeriodRange(periodRows, selected);
  const cashflowText = summary.hasActivity
    ? money(summary.totals.cashflow)
    : "—";

  const occupancy = useMemo(
    () => computeNetOccupancy(performance, periodKeys, selected),
    [performance, periodKeys, selected],
  );
  const occupancyText = formatPercent(occupancy.rate);

  const rent = useMemo(
    () => computeRentCollected(charges, periodKeys, businessToday),
    [charges, periodKeys, businessToday],
  );
  const rentText = formatPercent(rent.rate);
  const rentFilter = useMemo(
    () => overdueRentFilter(periodKeys, selected),
    [periodKeys, selected],
  );
  const expiring = leases.filter(
    (l) =>
      l.end_date >= today &&
      Date.parse(l.end_date) - Date.parse(today) <= 30 * 86400000,
  );
  const late = payments.filter(
    (x) => x.payer === "Resident" && x.payment_date < today && !x.paid_on,
  );
  const bills = ctx.data.bills.filter(
    (b) =>
      b.balance > 0 && Date.parse(b.due) - Date.parse(today) <= 7 * 86400000,
  );
  const vacant = props.filter((p) => !p.occupied);
  const liveVacant = vacant.filter((p) => p.is_available && !p.booked).length;
  const bookedVacant = vacant.filter((p) => p.booked).length;
  const vacantParts = [];
  if (liveVacant) vacantParts.push(`${liveVacant} live`);
  if (bookedVacant) vacantParts.push(`${bookedVacant} booked`);
  const openRepairs = repairs.filter((r) => r.status !== "Resolved");
  const urgentRepairs = openRepairs.filter((r) => r.priority === "Urgent").length;
  const pendingApps = applications.filter((a) => a.status === "PENDING").length;

  const exceptions = [
    late.length
      ? {
          id: "overdue",
          Icon: Clock3,
          title: "Overdue payments",
          detail: `${late.length} resident ${late.length === 1 ? "charge" : "charges"}`,
          value: money(sum(late)),
          tone: "urgent",
          page: "Payments",
          filter: "Overdue",
        }
      : null,
    bills.length
      ? {
          id: "bills",
          Icon: Files,
          title: "Bills due soon",
          detail: `${bills.length} within 7 days`,
          value: money(sum(bills.map((b) => ({ amount: b.balance })))),
          tone: "urgent",
          page: "Books",
          filter: "Bills",
        }
      : null,
    openRepairs.length
      ? {
          id: "maintenance",
          Icon: Wrench,
          title: "Open maintenance",
          detail: urgentRepairs ? `${urgentRepairs} urgent` : "",
          value: openRepairs.length,
          tone: urgentRepairs ? "urgent" : "normal",
          page: "Maintenance",
          filter: "Open",
        }
      : null,
    vacant.length
      ? {
          id: "vacant",
          Icon: DoorOpen,
          title: "Vacant units",
          detail: vacantParts.length ? vacantParts.join(", ") : "",
          value: vacant.length,
          tone: "normal",
          page: "Listings",
          filter: "Vacant",
        }
      : null,
    pendingApps
      ? {
          id: "applications",
          Icon: Files,
          title: "Pending applications",
          value: pendingApps,
          tone: "quiet",
          page: "Applications",
          filter: "Pending",
        }
      : null,
    expiring.length
      ? {
          id: "expiring",
          Icon: KeyRound,
          title: "Expiring leases",
          detail: "Within 30 days",
          value: expiring.length,
          tone: "quiet",
          page: "Leases",
          filter: "Expiring",
        }
      : null,
  ].filter(Boolean);

  const visibleExceptions = showAll
    ? exceptions
    : exceptions.slice(0, DEFAULT_VISIBLE_EXCEPTIONS);
  const hiddenCount = Math.max(
    0,
    exceptions.length - DEFAULT_VISIBLE_EXCEPTIONS,
  );
  if (!props.length)
    return (
      <section className="welcomeProperty">
        <div>
          <h2>Bring your first property into Glen</h2>
          <p>
            Find a U.S. address, upload an offering memorandum or bring over an
            AppFolio rent roll. Review the details before you save.
          </p>
          <PropertyStart open={open} welcome />
          <button className="link" onClick={() => open("Add property")}>
            Enter details manually <ArrowRight size={15} />
          </button>
          {ctx.data.reviews?.some((r) => !r.outgoing) && (
            <p>
              Reviewing someone else’s books? Open{" "}
              <button className="link" onClick={() => go("Books", "Sharing")}>
                Shared reports
              </button>
            </p>
          )}
        </div>
        <img src="/hills.svg" alt="" />
      </section>
    );
  return (
    <>
      <div className="overview ownerLayout">
        <div className="dashKpiRow" role="region" aria-label="Portfolio summary">
          <button
            type="button"
            className={`dashKpiCard${highlightedSeries === "cashflow" ? " isHighlighted" : ""}`}
            data-kpi="cashflow"
            aria-label={`Cash flow: ${cashflowText} for ${range}${summary.hasDebt ? ", net after recorded debt" : ""}. Open Books`}
            onClick={() => go("Books")}
            onMouseEnter={() => setHighlightedSeries("cashflow")}
            onMouseLeave={() =>
              setHighlightedSeries((prev) => (prev === "cashflow" ? null : prev))
            }
            onFocus={() => setHighlightedSeries("cashflow")}
            onBlur={() =>
              setHighlightedSeries((prev) => (prev === "cashflow" ? null : prev))
            }
          >
            <span className="dashKpiTop">
              <span className="dashKpiLabel">Cash flow</span>
              <ChevronRight className="dashKpiChevron" aria-hidden="true" />
            </span>
            <strong
              className={`dashKpiVal${summary.hasActivity && summary.totalsCents.cashflow < 0 ? " isNegative" : ""}`}
            >
              {cashflowText}
            </strong>
          </button>

          <button
            type="button"
            className="dashKpiCard"
            data-kpi="occupancy"
            aria-label={
              occupancy.rate !== null
                ? `Net occupancy: ${occupancyText} for ${range}. Open Properties`
                : `Net occupancy: ${occupancy.status === "loading" ? "loading" : "no tracked history"} for ${range}. Open Properties`
            }
            onClick={() => go("Properties", "Occupied")}
          >
            <span className="dashKpiTop">
              <span className="dashKpiLabel">Net occupancy</span>
              <ChevronRight className="dashKpiChevron" aria-hidden="true" />
            </span>
            <strong className="dashKpiVal">{occupancyText}</strong>
            <span className="dashKpiFooter">
              <span className="cmdBar" aria-hidden="true">
                <span
                  className="cmdBarFill"
                  style={{ width: `${occupancy.rate ?? 0}%` }}
                />
              </span>
            </span>
          </button>

          <button
            type="button"
            className="dashKpiCard"
            data-kpi="rent"
            aria-label={
              rent.rate !== null
                ? rent.overdueCents > 0
                  ? `Rent collected: ${rentText}, ${money(rent.overdue)} overdue for ${range}. Open Payments`
                  : `Rent collected: ${rentText} for ${range}. Open Payments`
                : `Rent collected: no past-due rent billed for ${range}. Open Payments`
            }
            onClick={() => go("Payments", rentFilter)}
          >
            <span className="dashKpiTop">
              <span className="dashKpiLabel">Rent collected</span>
              <ChevronRight className="dashKpiChevron" aria-hidden="true" />
            </span>
            <strong className="dashKpiVal">{rentText}</strong>
            <span className="dashKpiFooter">
              <span className="cmdBar" aria-hidden="true">
                <span
                  className="cmdBarFill"
                  style={{ width: `${rent.rate ?? 0}%` }}
                />
              </span>
              {rent.overdueCents > 0 && (
                <span className="dashKpiSub">
                  <b className="isAlert">{money(rent.overdue)}</b> overdue
                </span>
              )}
            </span>
          </button>
        </div>

        <div className="dashMainRow">
          <Owner
            ctx={ctx}
            periodRows={periodRows}
            chartRows={chartRows}
            summary={summary}
            range={range}
            highlightedSeries={highlightedSeries}
            onHighlightSeries={setHighlightedSeries}
          />

          <section className="cmdQueue dashAttention" aria-label="Needs attention">
            <div className="dashSectionHead cmdQueueHead">
              <h2>Needs attention</h2>
            </div>

            {exceptions.length ? (
              <>
                <div className="cmdList">
                  {visibleExceptions.map(
                    ({ id, Icon, title, detail, value, tone, page, filter }) => (
                      <button
                        key={id}
                        type="button"
                        className="cmdItem"
                        data-tone={tone}
                        onClick={() => go(page, filter)}
                      >
                        <span className="cmdItemIcon" aria-hidden="true">
                          <Icon size={16} strokeWidth={1.7} />
                        </span>
                        <span className="cmdItemBody">
                          <strong>{title}</strong>
                          {detail && <span>{detail}</span>}
                        </span>
                        <b className="cmdItemVal">{value}</b>
                        <ChevronRight className="cmdChevron" aria-hidden="true" />
                      </button>
                    ),
                  )}
                </div>

                {hiddenCount > 0 && (
                  <button
                    type="button"
                    className="cmdMore"
                    aria-expanded={showAll}
                    onClick={() => setShowAll((v) => !v)}
                  >
                    <span>
                      {showAll ? "Show fewer" : `Show ${hiddenCount} more`}
                    </span>
                    <ChevronDown size={14} strokeWidth={1.8} />
                  </button>
                )}
              </>
            ) : (
              <p className="cmdClear">All caught up.</p>
            )}
          </section>
        </div>
      </div>
      <Directory {...ctx} />
    </>
  );
}
