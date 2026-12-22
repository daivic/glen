import React, { useState } from "react";
import { ChevronRight, Wallet, Wrench, MapPin } from "lucide-react";
import { date, today, money } from "./common";
import { paymentState } from "./Payments";
import { residentStatement } from "./residentStatement.js";
import { DemoAutopay } from "./DemoAutopay";
import "./residentHome.css";

function Charge({ item, open }) {
  return (
    <button className="rhRow" onClick={() => open("Payment details", item)}>
      <span>
        {item.carried ? "Prior rent" : item.payment_type}
        <small>
          {paymentState(item, false) === "Processing"
            ? "Processing"
            : `Due ${date(item.payment_date)}`}
        </small>
      </span>
      <b>{money(item.resident_due)}</b>
      <ChevronRight size={16} />
    </button>
  );
}

export default function ResidentHome({
  leases,
  charges,
  prop,
  repairs,
  go,
  open,
  config,
  me,
  user,
}) {
  const [selected, select] = useState(null);
  const active = (l) => l.start_date <= today && l.end_date >= today;
  const lease =
    leases.find((l) => l.lease_id === selected) ||
    leases.find(active) ||
    leases
      .filter((l) => l.start_date > today)
      .sort((a, b) => a.start_date.localeCompare(b.start_date))[0] ||
    [...leases].sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
  if (!lease)
    return (
      <section className="panel rhEmpty">
        <h2>No lease yet</h2>
        <p>
          Your balance and maintenance requests will appear here when you have a
          lease.
        </p>
        <button className="primary" onClick={() => go("Find a home")}>
          Find a home
        </button>
        <button className="secondary" onClick={() => go("Applications")}>
          My applications
        </button>
      </section>
    );
  const unit = prop(lease);
  const bills = charges.filter((p) => p.lease_id === lease.lease_id);
  const { balance, current, next, upcoming, payable, receipt } =
    residentStatement(bills, lease.lease_id, today);
  const requests = repairs.filter(
    (r) => r.property_id === lease.property_id && r.status !== "Resolved"
  );
  const demo = config.demo && me.email === "renter@demo.glen.invalid";
  return (
    <div className="residentHome">
      <div className="rhAddress">
        <MapPin size={18} />
        <div>
          {leases.length === 1 ? (
            <b>{unit.name}</b>
          ) : (
            <select
              aria-label="Choose lease"
              value={lease.lease_id}
              onChange={(e) => select(e.target.value)}
            >
              {leases.map((l) => (
                <option key={l.lease_id} value={l.lease_id}>
                  {prop(l).name} · {date(l.start_date)}
                </option>
              ))}
            </select>
          )}
          <small>
            {[
              unit.address_line1,
              unit.city,
              [unit.state, unit.zip_code].filter(Boolean).join(" "),
            ]
              .filter(Boolean)
              .join(", ")}
          </small>
        </div>
        <button className="link" onClick={() => open("Property details", unit)}>
          Property details
        </button>
        <button className="link" onClick={() => open("Lease details", lease)}>
          View lease
        </button>
      </div>
      <div className="rhGrid">
        <section className="panel rhCard">
          <h2>
            <Wallet />
            Current balance
          </h2>
          <strong className="rhAmount">{money(balance)}</strong>
          <p>
            {next
              ? `Next bill due ${date(next.payment_date)}`
              : balance
              ? "No further bills posted"
              : "Nothing due right now"}
          </p>
          <div className="rhActions">
            {payable ? (
              <button
                className="primary"
                onClick={() => open("Payment details", payable)}
              >
                {payable.payment_date > today ? "Pay early" : "Make a payment"}{" "}
                · {money(payable.resident_due)}
              </button>
            ) : receipt ? (
              <button
                className="primary"
                onClick={() => open("Payment details", receipt)}
              >
                View receipt
              </button>
            ) : null}
            {demo && active(lease) && (
              <DemoAutopay
                key={lease.lease_id}
                userId={user}
                lease={lease}
                charges={bills}
                today={today}
              />
            )}
          </div>
          {current.length > 0 && (
            <>
              <h3>Due now</h3>
              {current.map((item) => (
                <Charge key={item.payment_id} {...{ item, open }} />
              ))}
              <div className="rhTotal">
                Total due today <b>{money(balance)}</b>
              </div>
            </>
          )}
          {next && (
            <>
              <h3>Next bill</h3>
              {upcoming.map((item) => (
                <Charge key={item.payment_id} {...{ item, open }} />
              ))}
            </>
          )}
          {!current.length && payable && receipt && (
            <button
              className="rhRow"
              onClick={() => open("Payment details", receipt)}
            >
              <span>
                {receipt.payment_type} · {date(receipt.payment_date)}
                <small>View receipt</small>
              </span>
              <b>{money(receipt.resident_paid)} paid</b>
              <ChevronRight size={16} />
            </button>
          )}
          <button className="link" onClick={() => go("Payments")}>
            View all payments
          </button>
        </section>
        <section className="panel rhCard">
          <h2>
            <Wrench />
            Maintenance requests
          </h2>
          {active(lease) && (
            <button
              className="primary"
              onClick={() =>
                open("New request", { property_id: lease.property_id })
              }
            >
              Request maintenance
            </button>
          )}
          {!requests.length && <p>No open maintenance requests.</p>}
          {requests.map((r) => (
            <button
              className="rhRow"
              key={r.id}
              onClick={() => open("Request details", r)}
            >
              <span>
                {r.title}
                <small>
                  {r.status} · {r.priority} priority
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          <button className="link" onClick={() => go("Maintenance")}>
            View all requests
          </button>
        </section>
      </div>
    </div>
  );
}
