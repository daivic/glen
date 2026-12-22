import React, { useEffect, useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CHART_PALETTE,
  chartAnimationProps,
  chartAxisTick,
  chartGridProps,
  chartTooltipProps,
  resolveTooltipIndex,
  useChartInput,
} from "./chartTheme";
import ChartTooltip from "./ChartTooltip.jsx";
import { getBarOpacity } from "./collectionsChart";
import { Empty, Row, Tag, date, initial, money, today } from "./common";
import { Choice } from "./Choice.jsx";
import {
  avatarTone,
  buildApplicationGroups,
  buildRenewalCalendar,
  buildTenantGroups,
  filterLeasesForView,
  matchedContactDetail,
  shouldShowLeaseTag,
} from "./peopleViews.js";
import "./peopleViews.css";
import "./charts.css";

const TENANT_FILTERS = [
  { value: "All", label: "All statuses" },
  { value: "Active", label: "Active" },
  { value: "Upcoming", label: "Upcoming" },
  { value: "Expired", label: "Expired" },
];

const APPLICATION_FILTERS = [
  { value: "All", label: "All statuses" },
  { value: "Pending", label: "Pending" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
  { value: "Withdrawn", label: "Withdrawn" },
];

function Avatar({ name }) {
  return (
    <span className={`pvAvatar ${avatarTone(name)}`} aria-hidden="true">
      {initial(name) || "?"}
    </span>
  );
}

function SubLine({ parts }) {
  if (!parts.length) return null;
  return (
    <span className="pvSub">
      {parts.map((part, idx) => (
        <React.Fragment key={part.key}>
          {idx > 0 && (
            <span className="pvDot" aria-hidden="true">
              ·
            </span>
          )}
          <span className={part.urgent ? "pvUrgent" : undefined}>
            {part.text}
          </span>
        </React.Fragment>
      ))}
    </span>
  );
}

function ExpiryBadge({ endDate, urgent, muted, expired }) {
  if (endDate === "9999-12-31") {
    return (
      <span className="pvDateBadge muted" aria-hidden="true">
        <span className="pvDateMon">M2M</span>
        <strong className="pvDateDay">—</strong>
      </span>
    );
  }
  const d = endDate ? new Date(endDate.slice(0, 10) + "T12:00:00Z") : null;
  const valid = Boolean(d && !Number.isNaN(d.getTime()));
  const mon = valid
    ? d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })
    : "—";
  const day = valid ? d.getUTCDate() : "—";
  const year = valid ? String(d.getUTCFullYear()) : "";
  const fullDate = valid ? date(endDate) : "";
  return (
    <span
      className={`pvDateBadge${urgent ? " urgent" : muted ? " muted" : ""}`}
    >
      {fullDate && (
        <span className="pvSrOnly">
          {expired ? `Ended ${fullDate}` : `Ends ${fullDate}`}
        </span>
      )}
      <span className="pvDateMon" aria-hidden="true">
        {mon}
      </span>
      <strong className="pvDateDay" aria-hidden="true">
        {day}
      </strong>
      {year && (
        <span className="pvDateYear" aria-hidden="true">
          {year}
        </span>
      )}
    </span>
  );
}

function RenewalTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <ChartTooltip
      title={row.fullLabel}
      badge={row.urgent ? "Soonest" : undefined}
      hero={`${row.count} ${row.count === 1 ? "lease ending" : "leases ending"}`}
    />
  );
}

function RenewalChart({ series, selectedMonth, onSelectMonth }) {
  const { compact, allowHover, reducedMotion } = useChartInput();
  const [hovered, setHovered] = useState(null);
  const uid = useId().replace(/:/g, "");
  const sageGradId = `${uid}-ren-sage`;
  const urgentGradId = `${uid}-ren-urg`;
  const ticks = compact
    ? series.filter((_, i) => i % 2 === 0).map((d) => d.key)
    : series.map((d) => d.key);
  const selectedIndex = series.findIndex((d) => d.key === selectedMonth);
  const maxCount = Math.max(2, ...series.map((d) => d.count));

  useEffect(() => {
    setHovered(null);
  }, [allowHover]);

  const toggleByIndex = (idx) => {
    if (typeof idx !== "number" || !series[idx]) return;
    const key = series[idx].key;
    onSelectMonth(key === selectedMonth ? "" : key);
  };

  const totalExpiring = series.reduce((acc, d) => acc + d.count, 0);
  const ariaLabel = `Lease renewal calendar for the next 12 months, ${totalExpiring} ${
    totalExpiring === 1 ? "lease" : "leases"
  } ending`;

  return (
    <div
      className="pvChartWrap glenChartFrame"
      role="img"
      aria-label={ariaLabel}
    >
      <ResponsiveContainer>
        <BarChart
          data={series}
          margin={{ top: 10, right: 12, bottom: 0, left: -12 }}
          onMouseMove={
            allowHover
              ? (state) => {
                  const idx = resolveTooltipIndex(state);
                  if (idx !== null) {
                    setHovered((prev) => (prev === idx ? prev : idx));
                  }
                }
              : undefined
          }
          onMouseLeave={allowHover ? () => setHovered(null) : undefined}
          onClick={(state) => {
            const idx = resolveTooltipIndex(state);
            if (idx !== null) {
              toggleByIndex(idx);
            }
          }}
          style={{ cursor: "pointer" }}
        >
          <defs>
            <linearGradient id={sageGradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={CHART_PALETTE.sage}
                stopOpacity={1}
              />
              <stop
                offset="100%"
                stopColor={CHART_PALETTE.sage}
                stopOpacity={0.82}
              />
            </linearGradient>
            <linearGradient id={urgentGradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={CHART_PALETTE.clayAlert}
                stopOpacity={1}
              />
              <stop
                offset="100%"
                stopColor={CHART_PALETTE.clayAlert}
                stopOpacity={0.82}
              />
            </linearGradient>
          </defs>
          <CartesianGrid {...chartGridProps()} />
          <XAxis
            dataKey="key"
            ticks={ticks}
            interval={0}
            tickFormatter={(k) => series.find((d) => d.key === k)?.label || k}
            tick={chartAxisTick(compact)}
            tickLine={false}
            axisLine={false}
            dy={5}
          />
          <YAxis
            width={compact ? 34 : 40}
            allowDecimals={false}
            domain={[0, maxCount]}
            tick={chartAxisTick(compact)}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            {...chartTooltipProps({ allowHover })}
            content={<RenewalTooltip />}
          />
          <Bar
            name="Expiring leases"
            dataKey="count"
            maxBarSize={32}
            {...chartAnimationProps(reducedMotion)}
            shape={(props) => {
              const { x, y, width, height, index, payload, background } = props;
              if (width <= 0) return null;
              const isSelected = index === selectedIndex;
              const opacity = getBarOpacity({
                hoveredIndex: allowHover ? hovered : null,
                index,
                selectedIndex,
              });
              const bgY = background?.y ?? 0;
              const bgH = background?.height ?? Math.max(height, 0);
              const fill = payload?.urgent
                ? `url(#${urgentGradId})`
                : `url(#${sageGradId})`;
              const stroke = payload?.urgent
                ? CHART_PALETTE.clayAlertDeep
                : CHART_PALETTE.sageDeep;
              return (
                <g
                  style={{ cursor: "pointer" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleByIndex(index);
                  }}
                >
                  <rect
                    x={x}
                    y={bgY}
                    width={width}
                    height={Math.max(0, bgH)}
                    fill="transparent"
                  />
                  {height > 0 && (
                    <Rectangle
                      x={x}
                      y={y}
                      width={width}
                      height={height}
                      radius={[5, 5, 2, 2]}
                      fill={fill}
                      fillOpacity={opacity}
                      stroke={isSelected ? stroke : "none"}
                      strokeWidth={isSelected ? 1.5 : 0}
                      className="chartBarCell glenBarShape"
                    />
                  )}
                </g>
              );
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function TenantsView({
  data,
  props,
  leases,
  applications,
  open,
  search,
  setSearch,
  filter,
  setFilter,
}) {
  const [propertyKey, setPropertyKey] = useState("");
  const [toggled, setToggled] = useState({});

  const directory = useMemo(
    () =>
      buildTenantGroups({
        leases,
        props,
        groups: data.groups,
        complexes: data.complexes,
        applications,
        businessToday: today,
        search,
        filter,
        propertyKey,
      }),
    [leases, props, data.groups, data.complexes, applications, search, filter, propertyKey],
  );

  useEffect(() => {
    if (
      propertyKey &&
      !directory.allPropertyOptions.some((o) => o.key === propertyKey)
    ) {
      setPropertyKey("");
    }
  }, [propertyKey, directory.allPropertyOptions]);

  const isExpanded = (key) => {
    if (Object.prototype.hasOwnProperty.call(toggled, key)) return toggled[key];
    return !directory.shouldCollapseByDefault;
  };

  return (
    <div className="pvStack">
      <div
        className={`pvControls${
          directory.allPropertyOptions.length > 1 ? " pvControls3" : ""
        }`}
      >
        <input
          type="search"
          placeholder="Search tenants"
          aria-label="Filter results"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {directory.allPropertyOptions.length > 1 && (
          <Choice
            label="Property"
            value={propertyKey}
            onChange={setPropertyKey}
            mode="dialog"
            options={[
              ["", "All properties"],
              ...directory.allPropertyOptions.map((opt) => [
                opt.key,
                `${opt.name} (${opt.count})`,
              ]),
            ]}
          />
        )}
        <Choice
          label="Status"
          value={filter}
          onChange={setFilter}
          options={TENANT_FILTERS.map((f) => [f.value, f.label])}
        />
      </div>

      {!directory.groups.length ? (
        <Empty>
          {search || filter !== "All" ? "No matching residents" : "No tenants yet"}
        </Empty>
      ) : (
        <div className="pvGroups">
          {directory.groups.map((group) => {
            const expanded = isExpanded(group.key);
            const countLabel = `${group.items.length} ${
              group.items.length === 1 ? "resident" : "residents"
            }`;
            return (
              <section className="pvGroup" key={group.key}>
                <div className="pvGroupHead">
                  <button
                    type="button"
                    className="pvGroupToggle"
                    aria-expanded={expanded}
                    onClick={() =>
                      setToggled((prev) => ({
                        ...prev,
                        [group.key]: !expanded,
                      }))
                    }
                  >
                    <ChevronDown
                      size={16}
                      className="pvChevron"
                      aria-hidden="true"
                    />
                    <span className="pvGroupTitle">{group.buildingName}</span>
                  </button>
                  <span className="pvGroupMeta">{countLabel}</span>
                </div>
                {expanded && (
                  <div className="pvList">
                    {group.items.map((item) => {
                      const { lease, state, ctx, expiringSoon, daysLeft } = item;
                      const urgencyText =
                        expiringSoon && daysLeft != null
                          ? daysLeft === 0
                            ? "Ends today"
                            : `${daysLeft}d left`
                          : "";
                      const matchedContact = matchedContactDetail(item, search);
                      const subParts = [];
                      if (state === "Expired") {
                        subParts.push({
                          key: "expired",
                          text: `Ended ${date(lease.end_date)}`,
                        });
                      } else if (state === "Upcoming") {
                        subParts.push({
                          key: "upcoming",
                          text: `Starts ${date(lease.start_date)}`,
                        });
                      } else if (expiringSoon) {
                        if (daysLeft !== 0 && lease.end_date) {
                          subParts.push({
                            key: "ends",
                            text: `Ends ${date(lease.end_date)}`,
                          });
                        }
                        if (urgencyText) {
                          subParts.push({
                            key: "urgency",
                            text: urgencyText,
                            urgent: true,
                          });
                        }
                      }
                      if (matchedContact) {
                        subParts.push({
                          key: "contact",
                          text: matchedContact,
                        });
                      }
                      return (
                        <Row
                          key={lease.lease_id}
                          left={<Avatar name={lease.tenant} />}
                          title={
                            <>
                              <span>{lease.tenant}</span>
                              {ctx.unitLabel && (
                                <span className="pvUnitTag">
                                  Unit {ctx.unitLabel}
                                </span>
                              )}
                            </>
                          }
                          sub={<SubLine parts={subParts} />}
                          right={
                            shouldShowLeaseTag(state) ? (
                              <span className="pvRight">
                                <Tag>{state}</Tag>
                              </span>
                            ) : (
                              <span className="pvSrOnly">{state}</span>
                            )
                          }
                          onClick={() => open("Lease details", lease)}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LeasesView({
  data,
  props,
  leases,
  open,
  search,
  setSearch,
  filter,
  setFilter,
}) {
  const [selectedMonth, setSelectedMonth] = useState("");

  useEffect(() => {
    if (filter === "Expired") setSelectedMonth("");
  }, [filter]);

  const calendar = useMemo(
    () => buildRenewalCalendar({ leases, businessToday: today }),
    [leases],
  );

  const items = useMemo(
    () =>
      filterLeasesForView({
        leases,
        props,
        groups: data.groups,
        complexes: data.complexes,
        businessToday: today,
        search,
        filter,
        selectedMonth,
      }),
    [leases, props, data.groups, data.complexes, search, filter, selectedMonth],
  );

  const activeBucket = calendar.series.find((b) => b.key === selectedMonth);
  const monthsWithExpiries = calendar.series.filter((b) => b.count > 0);

  const drillHeading = activeBucket
    ? activeBucket.fullLabel
    : filter === "Expiring"
      ? "Ending within 30 days"
      : filter === "Expired"
        ? "Expired leases"
        : filter === "Upcoming"
          ? "Upcoming leases"
          : search.trim()
            ? "Matching leases"
            : "Current leases";

  return (
    <div className="pvStack">
      <div className="pvControls">
        <input
          type="search"
          placeholder="Search leases"
          aria-label="Filter results"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Choice
          label="Status"
          value={filter}
          onChange={(val) => {
            setFilter(val);
            setSelectedMonth("");
          }}
          options={[
            ["All", "Current leases"],
            ["Expiring", "Ending in 30 days"],
            ["Active", "Active"],
            ["Upcoming", "Upcoming"],
            [
              "Expired",
              calendar.expiredCount > 0
                ? `Expired (${calendar.expiredCount})`
                : "Expired",
            ],
          ]}
        />
      </div>

      <section className="pvCalendar" aria-label="Renewal calendar">
        <div className="pvCalendarHead">
          <div className="pvMetrics">
            <button
              type="button"
              className={`pvMetric pvMetricBtn${
                calendar.expiringSoonCount > 0 ? " urgent" : ""
              }${filter === "Expiring" ? " active" : ""}`}
              aria-pressed={filter === "Expiring"}
              onClick={() => {
                setSelectedMonth("");
                setFilter(filter === "Expiring" ? "All" : "Expiring");
              }}
            >
              <strong>{calendar.expiringSoonCount}</strong>
              <span>Ending in 30 days</span>
            </button>
            <div className="pvMetric">
              <strong>{calendar.inWindowCount}</strong>
              <span>Ending in 12 months</span>
            </div>
            {calendar.monthToMonthCount > 0 && (
              <div className="pvMetric">
                <strong>{calendar.monthToMonthCount}</strong>
                <span>Month-to-month</span>
              </div>
            )}
          </div>
        </div>

        <RenewalChart
          series={calendar.series}
          selectedMonth={selectedMonth}
          onSelectMonth={(m) => {
            setSelectedMonth(m);
            if (m && filter !== "All") setFilter("All");
          }}
        />
      </section>

      <section className="pvGroup">
        <div className="pvDrillHead">
          <div className="pvDrillTitle">
            <h2>{drillHeading}</h2>
            {(selectedMonth ||
              filter !== "All" ||
              search.trim() ||
              items.length !== calendar.inWindowCount) && (
              <span className="pvGroupMeta">
                {items.length} {items.length === 1 ? "lease" : "leases"}
              </span>
            )}
          </div>
          <div className="pvDrillActions">
            {filter !== "Expired" && monthsWithExpiries.length > 0 && (
              <Choice
                label="Filter by expiry month"
                value={selectedMonth}
                onChange={(val) => {
                  setSelectedMonth(val);
                  if (val && filter !== "All") setFilter("All");
                }}
                mode="dialog"
                options={[
                  ["", "All expiry months"],
                  ...monthsWithExpiries.map((b) => [
                    b.key,
                    `${b.fullLabel} (${b.count})`,
                  ]),
                ]}
              />
            )}
            {filter === "All" &&
              !selectedMonth &&
              !search.trim() &&
              calendar.expiredCount > 0 && (
                <button
                  type="button"
                  className="pvHistoryBtn"
                  onClick={() => setFilter("Expired")}
                >
                  Expired ({calendar.expiredCount})
                </button>
              )}
            {(selectedMonth || filter !== "All") && (
              <button
                type="button"
                className="pvClearBtn"
                onClick={() => {
                  setSelectedMonth("");
                  setFilter("All");
                }}
              >
                Show current
              </button>
            )}
          </div>
        </div>

        {!items.length ? (
          <Empty>
            {selectedMonth
              ? `No leases ending in ${activeBucket?.fullLabel || selectedMonth}`
              : filter === "Expired" && !search.trim()
                ? "No expired leases"
                : search || filter !== "All"
                  ? "No matching leases"
                  : "No active leases"}
          </Empty>
        ) : (
          <div className="pvList">
            {items.map(({ lease, p, state, ctx, expiringSoon, daysLeft }) => {
              const place = ctx.unitLabel
                ? `${ctx.buildingName} · Unit ${ctx.unitLabel}`
                : p.name || ctx.buildingName;
              const urgencyText =
                expiringSoon && daysLeft != null
                  ? daysLeft === 0
                    ? "Ends today"
                    : `${daysLeft}d left`
                  : "";
              const subParts = [];
              if (place) subParts.push({ key: "place", text: place });
              if (lease.end_date === "9999-12-31") {
                subParts.push({ key: "m2m", text: "Month-to-month" });
              }
              if (state === "Upcoming" && lease.start_date) {
                subParts.push({
                  key: "starts",
                  text: `Starts ${date(lease.start_date)}`,
                });
              }
              if (urgencyText) {
                subParts.push({
                  key: "urgency",
                  text: urgencyText,
                  urgent: true,
                });
              }
              return (
                <Row
                  key={lease.lease_id}
                  left={
                    <ExpiryBadge
                      endDate={lease.end_date}
                      urgent={expiringSoon}
                      muted={state === "Expired"}
                      expired={state === "Expired"}
                    />
                  }
                  title={lease.tenant}
                  sub={<SubLine parts={subParts} />}
                  right={
                    <span className="pvRight">
                      <span className="pvRent">
                        {money(lease.rent_amount)}/mo
                      </span>
                      {shouldShowLeaseTag(state) ? (
                        <Tag>{state}</Tag>
                      ) : (
                        <span className="pvSrOnly">{state}</span>
                      )}
                    </span>
                  }
                  onClick={() => open("Lease details", lease)}
                />
              );
            })}
          </div>
        )}

      </section>
    </div>
  );
}

function ApplicationsView({
  data,
  props,
  applications,
  open,
  search,
  setSearch,
  filter,
  setFilter,
}) {
  const queue = useMemo(
    () =>
      buildApplicationGroups({
        applications,
        props,
        groups: data.groups,
        complexes: data.complexes,
        search,
        filter,
      }),
    [applications, props, data.groups, data.complexes, search, filter],
  );

  return (
    <div className="pvStack">
      <div className="pvControls">
        <input
          type="search"
          placeholder="Search applications"
          aria-label="Filter results"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Choice
          label="Status"
          value={filter}
          onChange={setFilter}
          options={APPLICATION_FILTERS.map((f) => [f.value, f.label])}
        />
      </div>

      {!queue.groups.length ? (
        <Empty>
          {search || filter !== "All"
            ? "No matching applications"
            : "No applications yet"}
        </Empty>
      ) : (
        <div className="pvGroups">
          {queue.groups.map((group) => {
            const unitSpecs = [
              group.p.rent_amount ? `${money(group.p.rent_amount)}/mo` : "",
              group.p.bedrooms != null ? `${group.p.bedrooms} bd` : "",
              group.p.bathrooms != null ? `${group.p.bathrooms} ba` : "",
            ].filter(Boolean);
            const countText =
              group.items.length > 1 ? `${group.items.length} applicants` : "";
            const metaText = [...unitSpecs, countText]
              .filter(Boolean)
              .join(" · ");
            return (
              <section className="pvGroup" key={group.propertyId}>
                <div className="pvGroupHead">
                  <span className="pvGroupTitle">{group.title}</span>
                  {metaText && <span className="pvGroupMeta">{metaText}</span>}
                </div>
                <div className="pvList">
                  {group.items.map(({ app }) => {
                    const subText = app.personal_info?.move
                      ? `Move-in ${date(app.personal_info.move)}`
                      : app.submitted_at
                        ? `Applied ${date(app.submitted_at)}`
                        : "";
                    return (
                      <Row
                        key={app.application_id}
                        left={<Avatar name={app.name} />}
                        title={app.name}
                        sub={
                          subText ? (
                            <span className="pvSub">
                              <span>{subText}</span>
                            </span>
                          ) : null
                        }
                        right={
                          <span className="pvRight">
                            <Tag>{app.status}</Tag>
                          </span>
                        }
                        onClick={() => open("Application", app)}
                      />
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PeopleViews(props) {
  if (props.page === "Tenants") return <TenantsView {...props} />;
  if (props.page === "Leases") return <LeasesView {...props} />;
  if (props.page === "Applications") return <ApplicationsView {...props} />;
  return null;
}
