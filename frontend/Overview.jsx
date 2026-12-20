import React, { useState } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Building2,
  Wallet,
  Clock3,
  Wrench,
  ArrowRight,
  ChevronDown,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { money, today, sum, status, Thumb, Empty, Tag } from "./common";
import Repairs from "./Repairs";
export default function Overview({
  props,
  leases,
  repairs,
  payments,
  expenses,
  open,
  go,
  prop,
  selected,
}) {
  const [range, setRange] = useState(12);
  const active = repairs.filter((r) => r.status !== "Resolved");
  const history = Array.from({ length: range }, (_, i) => {
    const d = new Date(selected + "-01T12:00");
    d.setMonth(d.getMonth() + i - range + 1);
    const key = d.toLocaleDateString("sv-SE").slice(0, 7);
    return {
      key,
      label: d.toLocaleDateString("en-US", { month: "short" }),
      Income: sum(
        payments.filter(
          (p) => p.payment_type === "Rent" && p.paid_on?.startsWith(key),
        ),
      ),
      Expenses: sum(expenses.filter((e) => e.incurred.startsWith(key))),
    };
  });
  const income = history.at(-1).Income,
    prev = history.at(-2).Income;
  const outstanding = payments.filter(
    (p) => !p.paid_on && p.payment_date.startsWith(selected),
  );
  const rented = props.filter((p) => p.occupied).length;
  const groups = ["Occupied", "Vacant", "Reserved", "Off market"]
    .map((name, i) => ({
      name,
      value: props.filter((p) => status(p) === name).length,
      color: ["#168568", "#f5b760", "#88bbed", "#dce3e3"][i],
    }))
    .filter((x) => x.value || x.name !== "Reserved");
  const stats = [
    [
      Building2,
      "Total properties",
      props.length,
      rented + " occupied",
      "Properties",
    ],
    [
      Wallet,
      "Rent collected",
      money(income),
      prev ? (
        <>
          <span className={income >= prev ? "up" : "down"}>
            {income >= prev ? <ArrowUpRight /> : <ArrowDownRight />}
            {Math.abs((income / prev - 1) * 100).toFixed(1)}%
          </span>{" "}
          vs last month
        </>
      ) : (
        "Rental income"
      ),
      "Payments",
    ],
    [
      Clock3,
      "Rent outstanding",
      money(sum(outstanding.filter((p) => p.payment_type === "Rent"))),
      outstanding.filter((p) => p.payment_type === "Rent").length +
        " unpaid installments",
      "Payments",
    ],
    [
      Wrench,
      "Open requests",
      active.length,
      active.filter((r) => r.priority === "Urgent").length + " urgent",
      "Maintenance",
    ],
  ];
  const link = (page) => (
    <button className="link" onClick={() => go(page)}>
      View all <ArrowRight />
    </button>
  );
  return (
    <>
      <div className="stats">
        {stats.map(([Icon, label, value, hint, page], i) => (
          <button
            key={label}
            onClick={() =>
              go(
                page,
                i === 2
                  ? "Unpaid"
                  : i === 1
                    ? "Paid"
                    : i === 3
                      ? "Open"
                      : "All",
              )
            }
            className="panel metric"
          >
            <div className="flex">
              <span className={"tile color" + i}>
                <Icon />
              </span>
              {label}
            </div>
            <strong>{value}</strong>
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <div className="split">
        <section className="panel graph">
          <div className="between">
            <h2>Cash flow</h2>
            <div className="picker">
              <select
                aria-label="Chart period"
                value={range}
                onChange={(e) => setRange(+e.target.value)}
              >
                {[12, 6, 3].map((n) => (
                  <option key={n} value={n}>
                    Last {n} months
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </div>
          <div className="legend">
            <span>
              <i />
              Income
            </span>
            <span>
              <i style={{ background: "#ec9d44" }} />
              Expenses
            </span>
          </div>
          <div className="chart">
            <ResponsiveContainer>
              <AreaChart
                data={history}
                margin={{ left: -9, right: 14, top: 8, bottom: 0 }}
              >
                <defs>
                  {["#159873", "#ec9d44"].map((color, i) => (
                    <linearGradient
                      key={i}
                      id={"grad" + i}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                      <stop
                        offset="100%"
                        stopColor={color}
                        stopOpacity={0.015}
                      />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="4 4"
                  stroke="#e3e8e6"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={11}
                  minTickGap={6}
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
                  contentStyle={{ borderRadius: 10 }}
                />
                {["Income", "Expenses"].map((k, i) => (
                  <Area
                    key={k}
                    dataKey={k}
                    type="monotone"
                    stroke={i ? "#e89940" : "#118565"}
                    fill={"url(#grad" + i + ")"}
                    strokeWidth={2.6}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel occupancy">
          <h2>Occupancy</h2>
          <div className="ring">
            <PieChart width={176} height={176}>
              <Pie
                data={props.length ? groups : [{ value: 1, color: "#eee" }]}
                dataKey="value"
                innerRadius={63}
                outerRadius={82}
                startAngle={90}
                endAngle={-270}
                paddingAngle={2}
                cornerRadius={3}
                isAnimationActive={false}
              >
                {groups.map((x) => (
                  <Cell key={x.name} fill={props.length ? x.color : "#eee"} />
                ))}
              </Pie>
            </PieChart>
            <div>
              <strong>
                {Math.round((rented / (props.length || 1)) * 100)}%
              </strong>
              <small>Occupied</small>
            </div>
          </div>
          {groups.map((x) => (
            <button
              className="key"
              key={x.name}
              onClick={() => go("Properties", x.name)}
            >
              <i style={{ background: x.color }} />
              {x.name}
              <b>{x.value}</b>
            </button>
          ))}
        </section>
        <section className="panel flush">
          <div className="between">
            <h2>Properties</h2>
            {link("Properties")}
          </div>
          {props.length ? (
            <>
              <div className="tr th">
                <span>Property</span>
                <span>Status</span>
                <span>Monthly rent</span>
              </div>
              {props.slice(0, 5).map((p) => (
                <button
                  className="tr"
                  key={p.property_id}
                  onClick={() => open("Property details", p)}
                >
                  <span className="flex">
                    <Thumb p={p} />
                    <span>
                      <b>{p.name}</b>
                      <small>{p.address_line1}</small>
                    </span>
                  </span>
                  <Tag>{status(p)}</Tag>
                  <b>
                    {money(
                      leases.find(
                        (l) =>
                          l.property_id === p.property_id &&
                          l.start_date <= today &&
                          l.end_date >= today,
                      )?.rent_amount ?? p.rent_amount,
                    )}
                  </b>
                </button>
              ))}
            </>
          ) : (
            <Empty>Add your first property to start tracking rent.</Empty>
          )}
        </section>
        <section className="panel flush">
          <div className="between">
            <h2>Maintenance</h2>
            {link("Maintenance")}
          </div>
          <Repairs list={active.slice(0, 5)} open={open} prop={prop} />
        </section>
      </div>
    </>
  );
}
