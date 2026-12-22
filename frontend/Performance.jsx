import { csv } from "./Payments";
import React, { useEffect, useState } from "react";
import { MetricTabs } from "./Analytics";
import {
  CollectionsStackedBar,
  PerformanceTrendChart,
} from "./CollectionsCharts";
import {
  buildMonthSegments,
  buildPerformanceSeries,
  filterPerformanceGaps,
  formatAgencyDueText,
  formatAgencyLabel,
  formatPropertyLabel,
  performanceGapDisplay,
} from "./collectionsChart";
import { Disclosure, api, date, money, today } from "./common";
import { label } from "./finance";
import { Choice } from "./Choice.jsx";
import "./performance.css";

export function usePerformance(selected, data, complex = "") {
  const [result, set] = useState(null);
  useEffect(() => {
    let active = true;
    api(
      "performance?month=" +
        selected +
        "&complex=" +
        encodeURIComponent(complex),
    )
      .then((value) => {
        if (active) set({ ...value, selected, complex });
      })
      .catch(() => {
        if (active) set({ error: true, selected, complex });
      });
    return () => {
      active = false;
    };
  }, [selected, data, complex]);
  return result?.selected === selected && result.complex === complex
    ? result
    : null;
}

const percent = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";

export default function Performance({ report, ctx, extraAction }) {
  const [view, setView] = useState("Vacancy");
  const [focus, setFocus] = useState("");
  const [segment, setSegment] = useState(null);

  if (!report || report.error)
    return (
      <p>
        {report?.error
          ? "Rent history is unavailable. Refresh to retry."
          : "Loading rent history…"}
      </p>
    );

  const { months, t12 } = report;
  if (!months.length) return null;

  const selected = months.at(-1);
  const current = months.find((x) => x.m === focus) || selected;
  const vacancy = view === "Vacancy";
  const plotted = buildPerformanceSeries(months);
  const trackedMonths = months.filter((x) => x.unit_days > 0).length;
  const breakdown = buildMonthSegments(current);
  const segmentsWithCounts = breakdown.segments.map((seg) =>
    seg.filterable
      ? {
          ...seg,
          count: filterPerformanceGaps(report.gaps, current.m, seg.key).length,
        }
      : seg,
  );
  const activeSegment =
    segment &&
    breakdown.segments.some(
      (s) => s.key === segment && s.filterable && s.amount > 0,
    )
      ? segment
      : null;
  const visibleGaps = filterPerformanceGaps(
    report.gaps,
    current.m,
    activeSegment,
  );

  const selectMonth = (m) => {
    setFocus(m);
    setSegment(null);
  };

  return (
    <section className="performance">
      <div className="perfHeader">
        <div className="between">
          <h2>Trailing 12 months</h2>
          <div className="perfActions">
            {trackedMonths < months.length && (
              <span className="perfTracked">
                {trackedMonths} of {months.length} months tracked
              </span>
            )}
            {extraAction}
            <button
              type="button"
              className="link"
              onClick={() =>
                csv("rental-performance-" + report.selected, [
                  [
                    "Month",
                    "Tracked unit-days",
                    "Vacant days",
                    "Vacancy (%)",
                    "Estimated vacancy loss",
                    "Potential",
                    "Billed",
                    "Collected",
                    "Prepaid",
                    "Resident due",
                    "Agency due",
                    "Pending checks included in agency due",
                    "Missing rent schedules",
                  ],
                  ...[...months, t12].map((x) => [
                    x.m?.slice(0, 7) || "T12",
                    x.unit_days,
                    x.vacant_days,
                    x.vacancy,
                    x.vacancy_loss,
                    x.potential,
                    x.billed,
                    x.collected,
                    x.prepaid,
                    x.resident_due,
                    x.agency_due,
                    x.pending,
                    x.missing_schedules,
                  ]),
                ])
              }
            >
              Export T12
            </button>
          </div>
        </div>
        <MetricTabs
          tabs={[
            ["Vacancy", "Vacancy"],
            ["Rent", "Rent"],
          ]}
          value={view}
          onChange={setView}
          ariaLabel="Trailing 12 months metric"
        />
        <div className="perfHeadline">
          <strong>
            {vacancy ? percent(t12.vacancy) : money(t12.collected)}
          </strong>
          {vacancy ? (
            <div className="perfMeta">
              {t12.vacancy == null ? (
                <span>No tracked history yet</span>
              ) : (
                <>
                  <span>
                    {t12.vacant_days} vacant{" "}
                    {t12.vacant_days === 1 ? "unit-day" : "unit-days"}
                  </span>
                  <span>{money(t12.vacancy_loss)} estimated loss</span>
                </>
              )}
            </div>
          ) : (
            <div className="perfMeta">
              <span className="perfKey">
                <i className="stackDot" style={{ background: "#627251" }} />
                <span>Collected</span>
              </span>
              <span className="perfKey">
                <i className="perfLineMark" />
                <span>Potential</span>
                <b>{money(t12.potential)}</b>
              </span>
              {t12.prepaid > 0 && (
                <>
                  <span>{money(t12.prepaid)} prepaid</span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <PerformanceTrendChart
        data={plotted}
        mode={view}
        selectedMonth={current.m}
        onSelectMonth={selectMonth}
        ariaLabel={
          vacancy
            ? "Trailing 12 months vacancy trend. Select a month to inspect vacancy and rent gaps."
            : "Trailing 12 months collected versus potential rent. Select a month to inspect rent gaps."
        }
      />

      <div className="perfDrill">
        <div className="between perfDrillHead">
          <div className="perfMonthPick">
            <Choice
              label="Rent breakdown month"
              mode="dialog"
              className="perfMonthChoice"
              value={current.m}
              onChange={selectMonth}
              options={months
                .slice()
                .reverse()
                .map((x) => [x.m, label(x.m.slice(0, 7), true)])}
            />
            {current.m !== selected.m && (
              <button
                type="button"
                className="link"
                onClick={() => selectMonth(selected.m)}
              >
                Latest
              </button>
            )}
          </div>
          {current.unit_days > 0 && (
            <span className="perfDrillStat">
              {vacancy ? (
                <>
                  <b className="perfDrillPrimary">{percent(current.vacancy)}</b>
                  <span>vacancy</span>
                  <span className="perfDrillSecondary">
                    {current.vacant_days} vacant{" "}
                    {current.vacant_days === 1 ? "day" : "days"}
                  </span>
                </>
              ) : (
                <>
                  <b className="perfDrillPrimary">{money(current.potential)}</b>
                  <span>potential</span>
                </>
              )}
            </span>
          )}
        </div>

        {breakdown.tracked && (
          <CollectionsStackedBar
            segments={segmentsWithCounts}
            total={breakdown.denominator}
            activeKey={activeSegment}
            onSelect={setSegment}
            countLabel="unit"
            ariaLabel={`Rent composition for ${label(current.m.slice(0, 7), true)}. Select a gap segment to filter units.`}
          />
        )}

        {current.missing_schedules > 0 && (
          <p className="perfMissing">
            {current.missing_schedules} occupied{" "}
            {current.missing_schedules === 1 ? "unit has" : "units have"} no
            rent schedule.
          </p>
        )}

        {visibleGaps.length > 0 ? (
          <div className="gapRows">
            {visibleGaps.map((x) => {
              const charge = ctx.charges.find(
                (c) => c.payment_id === x.payment_id,
              );
              const unit = ctx.props.find(
                (p) => p.property_id === x.property_id,
              );
              const display = performanceGapDisplay(x, activeSegment);
              return (
                <button
                  type="button"
                  key={x.payment_id || x.property_id}
                  onClick={() =>
                    ctx.open(
                      charge ? "Payment details" : "Property details",
                      charge || unit,
                    )
                  }
                  disabled={!unit || (!!x.payment_id && !charge)}
                >
                  <span>
                    <b className="gapRowTitle">
                      <span>{formatPropertyLabel(x.name)}</span>
                      <span className="gapRowParty">
                        {charge ? x.tenant : "Vacant"}
                      </span>
                    </b>
                    {!x.payment_id ? (
                      <small className="gapRowMeta">
                        <span>
                          {x.vacant} vacant {x.vacant === 1 ? "day" : "days"}
                        </span>
                        <span>Estimated loss</span>
                      </small>
                    ) : (
                      <>
                        {display.showResident && (
                          <small className="gapRowMeta">
                            <span>
                              Resident{" "}
                              {x.payment_date < today
                                ? "past due"
                                : "due " + date(x.payment_date)}
                            </span>
                            {display.showSplitAmounts && (
                              <span className="gapRowAmt">
                                {money(x.resident_due)}
                              </span>
                            )}
                          </small>
                        )}
                        {display.showAgency && (
                          <small className="gapRowMeta">
                            <span>{formatAgencyLabel(x.authority)}</span>
                            {display.showSplitAmounts ? (
                              <span className="gapRowAmt">
                                {formatAgencyDueText(
                                  x.agency_due,
                                  x.pending_check,
                                  money,
                                )}
                              </span>
                            ) : x.pending_check > 0 ? (
                              <span>
                                {x.pending_check >= x.agency_due
                                  ? "Check pending"
                                  : `includes ${money(x.pending_check)} pending`}
                              </span>
                            ) : null}
                          </small>
                        )}
                      </>
                    )}
                  </span>
                  <b>{money(display.amount)} ›</b>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="perfEmpty">
            {!current.unit_days
              ? "No history for this month."
              : activeSegment
                ? "No units match this segment."
                : current.missing_schedules
                  ? "Some occupied units have no rent schedule."
                  : "No outstanding installments or vacancy recorded."}
          </p>
        )}
      </div>

      <Disclosure summary="Calculation basis" className="perfDisclosure">
        <p>
          Collections apply to the rent month (unlike Overview cash flow, which
          uses receipt dates). Potential rent adds prorated vacancy loss at
          current asking rent. Pending checks remain in agency balances.
          {t12.missing_schedules > 0
            ? ` ${t12.missing_schedules} occupied unit-months have no scheduled rent.`
            : ""}
        </p>
      </Disclosure>
    </section>
  );
}
