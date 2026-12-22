import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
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
import { useCompactChart } from "./Analytics";
import { getBarOpacity } from "./collectionsChart";
import { Empty, Row, Tag, date, initial, money, today } from "./common";
import {
  avatarTone,
  buildApplicationGroups,
  buildRenewalCalendar,
  buildTenantGroups,
  filterLeasesForView,
} from "./peopleViews.js";
import "./peopleViews.css";

const FILTERS = {
  Tenants: ["All", "Active", "Upcoming", "Expired"],
  Applications: ["All", "Pending", "Approved", "Rejected", "Withdrawn"],
  Leases: ["All", "Expiring", "Active", "Upcoming", "Expired"],
};

function Avatar({ name }) {
  return (
    <span className={`pvAvatar ${avatarTone(name)}`} aria-hidden="true">
      {initial(name) || "?"}
    </span>
  );
}

function ExpiryBadge({ endDate, urgent, muted }) {
  if (endDate === "9999-12-31") {
    return (
      <span className="pvDateBadge muted" aria-hidden="true">
        <span>M2M</span>
        <strong>—</strong>
      </span>
    );
  }
  const d = endDate ? new Date(endDate.slice(0, 10) + "T12:00:00Z") : null;
  const mon = d
    ? d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })
    : "—";
  const day = d ? d.getUTCDate() : "—";
  return (
    <span
      className={`pvDateBadge${urgent ? " urgent" : muted ? " muted" : ""}`}
      aria-hidden="true"
    >
      <span>{mon}</span>
      <strong>{day}</strong>
    </span>
  );
}

function RenewalTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="chartTip">
      <div className="chartTipHead">
        <span>{row.fullLabel}</span>
      </div>
      <b>
        {row.count} {row.count === 1 ? "lease ending" : "leases ending"}
      </b>
    </div>
  );
}

function RenewalChart({ series, selectedMonth, onSelectMonth }) {
  const compact = useCompactChart();
  const [hovered, setHovered] = useState(null);
  const ticks = compact
    ? series.filter((_, i) => i % 2 === 0).map((d) => d.key)
    : series.map((d) => d.key);
  const selectedIndex = series.findIndex((d) => d.key === selectedMonth);
  const maxCount = Math.max(2, ...series.map((d) => d.count));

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
    <div className="pvChartWrap" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer>
        <BarChart
          data={series}
          margin={{ top: 8, right: 12, bottom: 0, left: -12 }}
          onMouseMove={(state) => {
            if (state && typeof state.activeTooltipIndex === "number") {
              setHovered(state.activeTooltipIndex);
            }
          }}
          onMouseLeave={() => setHovered(null)}
          onClick={(state) => {
            if (state && typeof state.activeTooltipIndex === "number") {
              toggleByIndex(state.activeTooltipIndex);
            }
          }}
          style={{ cursor: "pointer" }}
        >
          <CartesianGrid
            vertical={false}
            stroke="#ece6dd"
            strokeDasharray="2 4"
          />
          <XAxis
            dataKey="key"
            ticks={ticks}
            interval={0}
            tickFormatter={(k) => series.find((d) => d.key === k)?.label || k}
            tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
            tickLine={false}
            axisLine={false}
            dy={4}
          />
          <YAxis
            width={compact ? 34 : 40}
            allowDecimals={false}
            domain={[0, maxCount]}
            tick={{ fontSize: compact ? 11 : 12, fill: "#7d7266" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "#f4efe7", radius: 6 }}
            content={<RenewalTooltip />}
            isAnimationActive={false}
          />
          <Bar
            name="Expiring leases"
            dataKey="count"
            maxBarSize={34}
            isAnimationActive={false}
            shape={(props) => {
              const { x, y, width, height, index, payload, background } = props;
              if (width <= 0) return null;
              const isSelected = index === selectedIndex;
              const opacity = getBarOpacity({
                hoveredIndex: hovered,
                index,
                selectedIndex,
              });
              const bgY = background?.y ?? 0;
              const bgH = background?.height ?? Math.max(height, 0);
              const fill = payload?.urgent ? "#ab4826" : "#627251";
              const stroke = payload?.urgent ? "#782f15" : "#3d4931";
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
                      className="chartBarCell"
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
      <div className="pvControls">
        <input
          type="search"
          placeholder="Search tenants"
          aria-label="Filter results"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {FILTERS.Tenants.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      {directory.allPropertyOptions.length > 1 && (
        <div className="pvPills" role="group" aria-label="Filter by property">
          <button
            type="button"
            className={`pvPill${!propertyKey ? " active" : ""}`}
            aria-pressed={!propertyKey}
            onClick={() => setPropertyKey("")}
          >
            All properties
            <span>
              {directory.allPropertyOptions.reduce((a, b) => a + b.count, 0)}
            </span>
          </button>
          {directory.allPropertyOptions.map((opt) => (
            <button
              type="button"
              key={opt.key}
              className={`pvPill${propertyKey === opt.key ? " active" : ""}`}
              aria-pressed={propertyKey === opt.key}
              onClick={() =>
                setPropertyKey((cur) => (cur === opt.key ? "" : opt.key))
              }
            >
              {opt.name}
              <span>{opt.count}</span>
            </button>
          ))}
        </div>
      )}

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
                    {group.items.map(({ lease, state, ctx, phone }) => {
                      const details = [lease.email, phone].filter(Boolean);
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
                          sub={
                            <span className="pvSub">
                              {details.length > 0 ? (
                                details.map((d, i) => (
                                  <React.Fragment key={d}>
                                    {i > 0 && <span className="pvDot">·</span>}
                                    <span>{d}</span>
                                  </React.Fragment>
                                ))
                              ) : (
                                <span>
                                  {date(lease.start_date)} – {date(lease.end_date)}
                                </span>
                              )}
                            </span>
                          }
                          right={
                            <span className="pvRight">
                              <Tag>{state}</Tag>
                            </span>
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
        <select
          aria-label="Status"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setSelectedMonth("");
          }}
        >
          {FILTERS.Leases.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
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
            <span className="pvGroupMeta">
              {items.length} {items.length === 1 ? "lease" : "leases"}
            </span>
          </div>
          <div className="pvDrillActions">
            {monthsWithExpiries.length > 0 && (
              <select
                className="pvMonthSelect"
                aria-label="Filter by expiry month"
                value={selectedMonth}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMonth(val);
                  if (val && filter !== "All") setFilter("All");
                }}
              >
                <option value="">All upcoming months</option>
                {monthsWithExpiries.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.fullLabel} ({b.count})
                  </option>
                ))}
              </select>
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
              return (
                <Row
                  key={lease.lease_id}
                  left={
                    <ExpiryBadge
                      endDate={lease.end_date}
                      urgent={expiringSoon}
                      muted={state === "Expired"}
                    />
                  }
                  title={
                    <>
                      <span>{lease.tenant}</span>
                      <span className="pvUnitTag">{place}</span>
                    </>
                  }
                  sub={
                    <span className="pvSub">
                      <span>
                        {date(lease.start_date)} – {date(lease.end_date)}
                      </span>
                      {urgencyText && (
                        <>
                          <span className="pvDot">·</span>
                          <span className="pvUrgent">{urgencyText}</span>
                        </>
                      )}
                    </span>
                  }
                  right={
                    <span className="pvRight">
                      <span className="pvRent">
                        {money(lease.rent_amount)}/mo
                      </span>
                      <Tag>{state}</Tag>
                    </span>
                  }
                  onClick={() => open("Lease details", lease)}
                />
              );
            })}
          </div>
        )}

        {filter === "All" &&
          !selectedMonth &&
          !search.trim() &&
          calendar.expiredCount > 0 && (
            <div className="pvHistoryRow">
              <button
                type="button"
                className="pvHistoryBtn"
                onClick={() => setFilter("Expired")}
              >
                View {calendar.expiredCount} expired{" "}
                {calendar.expiredCount === 1 ? "lease" : "leases"}
                <ChevronRight size={15} aria-hidden="true" />
              </button>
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
        <select
          aria-label="Status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {FILTERS.Applications.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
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
                    const facts = [
                      app.personal_info?.move
                        ? `Move-in ${date(app.personal_info.move)}`
                        : "",
                      app.employment_details || "",
                      app.submitted_at
                        ? `Applied ${date(app.submitted_at)}`
                        : "",
                    ].filter(Boolean);
                    return (
                      <Row
                        key={app.application_id}
                        left={<Avatar name={app.name} />}
                        title={app.name}
                        sub={
                          <span className="pvSub">
                            {facts.map((fact, idx) => (
                              <React.Fragment key={fact}>
                                {idx > 0 && <span className="pvDot">·</span>}
                                <span>{fact}</span>
                              </React.Fragment>
                            ))}
                          </span>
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

export function ImportMenu({ open }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const items = [
    { label: "Import rent roll", action: () => open("Import rent roll") },
    { label: "Migrate from AppFolio", action: () => open("Migrate from AppFolio") },
  ];

  const onMenuKeyDown = (e, idx) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      itemRefs.current[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      itemRefs.current[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      itemRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      itemRefs.current[items.length - 1]?.focus();
    }
  };

  return (
    <div className="pvMenuWrap" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="secondary pvMenuTrigger"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuId}
        onClick={() => setMenuOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setMenuOpen(true);
            requestAnimationFrame(() => itemRefs.current[0]?.focus());
          }
        }}
      >
        Import
        <ChevronDown aria-hidden="true" />
      </button>
      {menuOpen && (
        <div id={menuId} className="pvMenu" role="menu" aria-label="Import options">
          {items.map((item, idx) => (
            <button
              key={item.label}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role="menuitem"
              className="pvMenuItem"
              onKeyDown={(e) => onMenuKeyDown(e, idx)}
              onClick={() => {
                setMenuOpen(false);
                item.action();
              }}
            >
              {item.label}
            </button>
          ))}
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
