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
import { label } from "./finance";
import { cashHistory } from "./owner";
import { Choice } from "./Choice.jsx";
import {
  buildCashflowRows,
  prepareChartRows,
  sliceCashflowPeriod,
  summarizeCashflowPeriod,
} from "./cashflowStack";
const DEFAULT_VISIBLE_EXCEPTIONS = 4;

export default function Overview(ctx) {
  const { props, leases, repairs, payments, applications, selected, go, open } =
    ctx;
  const [showAll, setShowAll] = useState(false);
  const [period, setPeriod] = useState("Year to date");
  const [highlightedSeries, setHighlightedSeries] = useState(null);

  const history = useMemo(
    () => buildCashflowRows(cashHistory(ctx.data.journal, selected)),
    [ctx.data.journal, selected],
  );
  const periodRows = useMemo(
    () => sliceCashflowPeriod(history, period, selected),
    [history, period, selected],
  );
  const summary = useMemo(
    () => summarizeCashflowPeriod(periodRows),
    [periodRows],
  );
  const chartRows = useMemo(
    () => prepareChartRows(periodRows),
    [periodRows],
  );
  const range = formatPeriodRange(periodRows, selected);
  const cashflowText = summary.hasActivity
    ? money(summary.totals.cashflow)
    : "—";
  const showEmptyCash = !summary.hasActivity;

  const monthRent = payments.filter(
    (x) =>
      x.payment_type === "Rent" && x.payment_date.startsWith(selected),
  );
  const unpaidRent = monthRent.filter((x) => !x.paid_on);
  const paidRent = monthRent.filter((x) => Boolean(x.paid_on));
  const billedTotal = sum(monthRent);
  const collectedTotal = sum(paidRent);
  const unpaidTotal = sum(unpaidRent);
  const rawCollectPct =
    billedTotal > 0
      ? Math.min(100, Math.max(0, Math.round((collectedTotal / billedTotal) * 100)))
      : null;
  const collectPct =
    rawCollectPct === 100 && (unpaidTotal > 0 || unpaidRent.length > 0)
      ? 99
      : rawCollectPct;

  const occupied = props.filter((p) => p.occupied).length;
  const occPct = props.length
    ? Math.round((occupied / props.length) * 100)
    : 0;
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
          <div
            className={`dashKpiCard dashKpiCardSplit${highlightedSeries === "cashflow" ? " isHighlighted" : ""}`}
            data-kpi="cashflow"
            onMouseEnter={() => setHighlightedSeries("cashflow")}
            onMouseLeave={() =>
              setHighlightedSeries((prev) => (prev === "cashflow" ? null : prev))
            }
          >
            <button
              type="button"
              className="dashKpiLink"
              aria-label={`Cash flow: ${cashflowText} for ${range}${summary.hasDebt ? ", net after recorded debt" : ""}. Open Books`}
              onClick={() => go("Books")}
              onFocus={() => setHighlightedSeries("cashflow")}
              onBlur={() =>
                setHighlightedSeries((prev) =>
                  prev === "cashflow" ? null : prev,
                )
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
            <div className="dashKpiFooter dashKpiCashFooter">
              <Choice
                className="dashPeriodChoice"
                label="Cash flow period"
                value={period}
                onChange={setPeriod}
                options={[
                  ["Month", "Month"],
                  ["Year to date", "YTD"],
                  ["Last 12 months", "12M"],
                ]}
              />
              {showEmptyCash && (
                <span className="dashKpiSub">No cash activity</span>
              )}
            </div>
          </div>

          <button
            type="button"
            className="dashKpiCard"
            data-kpi="occupancy"
            aria-label={`Occupancy: ${occPct}%, ${occupied} of ${props.length} units occupied`}
            onClick={() => go("Properties", "Occupied")}
          >
            <span className="dashKpiTop">
              <span className="dashKpiLabel">Occupancy</span>
              <ChevronRight className="dashKpiChevron" aria-hidden="true" />
            </span>
            <strong className="dashKpiVal">{occPct}%</strong>
            <span className="dashKpiFooter">
              <span className="cmdBar" aria-hidden="true">
                <span
                  className="cmdBarFill"
                  style={{ width: `${occPct}%` }}
                />
              </span>
              <span className="dashKpiSub">
                <b>
                  {occupied} of {props.length}
                </b>{" "}
                units
              </span>
            </span>
          </button>

          <button
            type="button"
            className="dashKpiCard"
            data-kpi="rent"
            aria-label={
              collectPct !== null
                ? unpaidTotal > 0
                  ? `Rent collected: ${collectPct}%, ${money(unpaidTotal)} unpaid for ${label(selected, true)}`
                  : `Rent collected: ${collectPct}%, ${money(collectedTotal)} collected for ${label(selected, true)}`
                : `Rent collected: no rent billed for ${label(selected, true)}`
            }
            onClick={() => go("Payments", "Unpaid")}
          >
            <span className="dashKpiTop">
              <span className="dashKpiLabel">Rent collected</span>
              <ChevronRight className="dashKpiChevron" aria-hidden="true" />
            </span>
            <strong className="dashKpiVal">
              {collectPct !== null ? `${collectPct}%` : "—"}
            </strong>
            <span className="dashKpiFooter">
              <span className="cmdBar" aria-hidden="true">
                <span
                  className="cmdBarFill"
                  style={{ width: `${collectPct ?? 0}%` }}
                />
              </span>
              <span className="dashKpiSub">
                {unpaidTotal > 0 ? (
                  <>
                    <b className="isAlert">{money(unpaidTotal)}</b> unpaid
                  </>
                ) : billedTotal > 0 ? (
                  <>
                    <b>{money(collectedTotal)}</b> collected
                  </>
                ) : (
                  "No rent billed"
                )}
              </span>
            </span>
          </button>
        </div>

        <div className="dashMainRow">
          <Owner
            ctx={ctx}
            period={period}
            onPeriodChange={setPeriod}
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
