import PropertyStart from "./PropertyStart";
import Performance, { usePerformance } from "./Performance";
import RentRoll from "./RentRoll";
import React, { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Wrench,
  Clock3,
  Files,
  Building2,
  Wallet,
  DoorOpen,
  TrendingUp,
} from "lucide-react";
import { statement, monthAt, label } from "./finance";
import { money, sum, today, status, Thumb, Tag, Empty, date } from "./common";
export default function Overview(ctx) {
  const { props, leases, repairs, payments, applications, selected, go, open } =
    ctx;
  const [months, range] = useState(12);
  const data = Array.from({ length: months }, (_, i) =>
    statement(ctx, monthAt(selected, i - months + 1)),
  );
  const current = data.at(-1);
  const report = usePerformance(selected, ctx.data);
  const tracked = report?.months?.at(-1);
  const rent = payments.filter(
    (x) =>
      x.payment_type === "Rent" &&
      x.payment_date.startsWith(selected) &&
      !x.paid_on,
  );
  const occupied = props.filter((p) => p.occupied).length;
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
  const todo = [
    ...(bills.length
      ? [
          [
            Files,
            "Bills due within 7 days",
            bills.length,
            "Books",
            "Bills",
            money(sum(bills.map((b) => ({ amount: b.balance })))) +
              " including overdue",
          ],
        ]
      : []),
    [
      Clock3,
      "Overdue resident payments",
      late.length,
      "Payments",
      "Overdue",
      money(sum(late)) + " outstanding",
    ],
    [
      Wrench,
      "Open maintenance",
      repairs.filter((r) => r.status !== "Resolved").length,
      "Maintenance",
      "Open",
      repairs.filter((r) => r.priority === "Urgent" && r.status !== "Resolved")
        .length + " urgent",
    ],
    [
      Files,
      "New applications",
      applications.filter((a) => a.status === "PENDING").length,
      "Applications",
      "Pending",
      "Awaiting review",
    ],
    [
      KeyRound,
      "Expiring leases",
      expiring.length,
      "Leases",
      "Expiring",
      "Next 30 days",
    ],
  ];
  const buildings = [...new Set(ctx.data.groups.map((g) => g.building))];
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
  const cards = [
    [
      Building2,
      buildings.length ? "Rental units" : "Properties",
      props.length,
      "Properties",
      "All",
      props.filter((p) => p.is_available && !p.booked).length +
        " listed for rent",
    ],
    [
      DoorOpen,
      "Occupancy today",
      Math.round((occupied * 100) / (props.length || 1)) + "%",
      "Properties",
      "Occupied",
      occupied + " of " + props.length + " occupied",
    ],
    [
      Wallet,
      "Rent collected",
      tracked?.unit_days ? money(tracked.collected) : "—",
      "Payments",
      "Due month",
      tracked?.unit_days
        ? "of " + money(tracked.potential) + " potential"
        : tracked
          ? "No recorded history"
          : label(selected, true),
    ],
    [
      Clock3,
      "Outstanding rent",
      money(sum(rent)),
      "Payments",
      "Unpaid",
      new Set(rent.map((p) => p.payment_id)).size + " unpaid installments",
    ],
  ];
  return (
    <>
      <div className="ledger">
        {cards.map(([Icon, name, value, page, filter, extra]) => (
          <button
            key={name}
            className="metric"
            onClick={() => go(page, filter)}
          >
            <span>
              <Icon />
              {name}
            </span>
            <strong>{value}</strong>
            <small>{extra}</small>
          </button>
        ))}
      </div>
      {!!props.length && <Performance key={selected} {...{ ctx, report }} />}
      <div className="overview">
        <section className="cash">
          <div className="between">
            <h2>Cash flow</h2>
            <div className="picker">
              <select
                aria-label="Chart period"
                value={months}
                onChange={(e) => range(+e.target.value)}
              >
                {[12, 6, 3].map((n) => (
                  <option value={n} key={n}>
                    Last {n} months
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </div>
          <div className="between cashinfo">
            <div className="legend">
              <span>
                <i />
                Rent receipts
              </span>
              <span>
                <i className="sage" />
                Expenses
              </span>
            </div>
            <button className="link" onClick={() => go("Projections")}>
              Projections <ArrowUpRight />
            </button>
          </div>
          <div className="chart">
            <ResponsiveContainer>
              <BarChart
                data={data}
                barGap={3}
                barCategoryGap="19%"
                margin={{ left: -8, right: 0, top: 6, bottom: 1 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#eae6e0"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  minTickGap={4}
                />
                <YAxis
                  tickFormatter={(v) =>
                    v >= 1000 ? "$" + v / 1000 + "k" : "$" + v
                  }
                  tickLine={false}
                  axisLine={false}
                  tickCount={6}
                />
                <Tooltip
                  formatter={money}
                  cursor={{ fill: "#f8f5ef" }}
                  contentStyle={{ borderRadius: 8 }}
                />
                <Bar
                  name="Rent receipts"
                  dataKey="income"
                  fill="#bd5c36"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={25}
                  isAnimationActive={false}
                />
                <Bar
                  name="Expenses"
                  dataKey="spent"
                  fill="#a6a989"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={25}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="between net">
            <span>Net rent before debt · {label(selected, true)}</span>
            <b>{money(current.net)}</b>
          </div>
        </section>
        <section className="todo">
          <h2>Needs attention</h2>
          {todo.map(([Icon, name, n, page, filter, extra]) => (
            <button key={name} onClick={() => go(page, filter)}>
              <Icon />
              <span className="grow">
                <b>{name}</b>
                <small>{extra}</small>
              </span>
              <b>{n}</b>
              <ChevronRight />
            </button>
          ))}
        </section>
      </div>
      {buildings.length > 0 && <RentRoll {...ctx} />}
      {buildings.length > 0 && (
        <section className="homes">
          <div className="between">
            <h2>Apartment complexes</h2>
            <button className="link" onClick={() => go("Listings")}>
              Listings <ArrowRight />
            </button>
          </div>
          {buildings.map((b) => {
            const ids = new Set(
              ctx.data.groups
                .filter((g) => g.building === b)
                .map((g) => g.property_id),
            );
            const inPlace = leases.filter(
              (l) =>
                ids.has(l.property_id) &&
                l.start_date <= today &&
                l.end_date >= today,
            );
            return (
              <button
                key={b}
                className="rent-line"
                onClick={() => go("Valuation", b)}
              >
                <b>{b}</b>
                <span>
                  {inPlace.length} of {ids.size} leased
                </span>
                <b>
                  {money(inPlace.reduce((s, l) => s + l.rent_amount, 0))}/mo
                </b>
                <ArrowUpRight />
              </button>
            );
          })}
        </section>
      )}
      <section className="homes">
        <div className="between">
          <h2>{buildings.length ? "Units" : "Properties"}</h2>
          <button className="link" onClick={() => go("Properties")}>
            View all properties <ArrowRight />
          </button>
        </div>
        {props.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Property",
                    "Status",
                    "Tenant",
                    "Lease ends",
                    "Monthly rent",
                    "",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {props.slice(0, 12).map((p) => {
                  const lease = leases.find(
                    (l) =>
                      l.property_id === p.property_id &&
                      l.start_date <= today &&
                      l.end_date >= today,
                  );
                  return (
                    <tr
                      key={p.property_id}
                      onClick={() => open("Property details", p)}
                    >
                      <td>
                        <button>
                          <Thumb p={p} />
                          <span>
                            <b>{p.name}</b>
                            <small>{p.address_line1}</small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <Tag>{status(p)}</Tag>
                      </td>
                      <td>{lease?.tenant || "—"}</td>
                      <td>{date(lease?.end_date)}</td>
                      <td>{money(lease?.rent_amount || p.rent_amount)}</td>
                      <td>
                        <ChevronRight />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Add a property to start your portfolio.</Empty>
        )}
      </section>
    </>
  );
}
