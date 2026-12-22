import PropertyStart from "./PropertyStart";
import Owner from "./Owner.jsx";
import { Directory } from "./Complexes";
import React from "react";
import {
  ArrowRight,
  ChevronRight,
  KeyRound,
  Wrench,
  Clock3,
  Files,
  DoorOpen,
} from "lucide-react";
import { money, sum, today } from "./common";
import { label } from "./finance";
export default function Overview(ctx) {
  const { props, leases, repairs, payments, applications, selected, go, open } =
    ctx;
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
  const vacant = props.filter((p) => !p.occupied);
  const liveVacant = vacant.filter((p) => p.is_available && !p.booked).length;
  const bookedVacant = vacant.filter((p) => p.booked).length;
  const vacantParts = [];
  if (liveVacant) vacantParts.push(`${liveVacant} live`);
  if (bookedVacant) vacantParts.push(`${bookedVacant} booked`);
  const vacantLabel = vacantParts.length
    ? `Vacant today (${vacantParts.join(", ")})`
    : "Vacant today";
  const openRepairs = repairs.filter((r) => r.status !== "Resolved");
  const urgentRepairs = openRepairs.filter((r) => r.priority === "Urgent").length;
  const pendingApps = applications.filter((a) => a.status === "PENDING").length;
  const todo = [
    [DoorOpen, vacantLabel, vacant.length, vacant.length, "Listings", "Vacant"],
    ...(bills.length
      ? [
          [
            Files,
            `${bills.length} ${bills.length === 1 ? "bill" : "bills"} due within 7 days`,
            bills.length,
            money(sum(bills.map((b) => ({ amount: b.balance })))),
            "Books",
            "Bills",
          ],
        ]
      : []),
    [
      Clock3,
      `${late.length} overdue resident ${late.length === 1 ? "payment" : "payments"}`,
      late.length,
      money(sum(late)),
      "Payments",
      "Overdue",
    ],
    [
      Wrench,
      urgentRepairs ? `Open maintenance (${urgentRepairs} urgent)` : "Open maintenance",
      openRepairs.length,
      openRepairs.length,
      "Maintenance",
      "Open",
    ],
    [Files, "Pending applications", pendingApps, pendingApps, "Applications", "Pending"],
    [KeyRound, "Leases expiring in 30 days", expiring.length, expiring.length, "Leases", "Expiring"],
  ];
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
        <Owner ctx={ctx} />
        <div>
          <section className="todo">
            <h2>Today</h2>
            <button onClick={() => go("Properties", "Occupied")}>
              <DoorOpen />
              <span className="grow">
                <b>
                  {occupied} of {props.length} occupied
                </b>
              </span>
              <ChevronRight />
            </button>
            {todo
              .filter((t) => t[2] > 0)
              .map(([Icon, name, , value, page, filter]) => (
                <button key={name} onClick={() => go(page, filter)}>
                  <Icon />
                  <span className="grow">
                    <b>{name}</b>
                  </span>
                  <b>{value}</b>
                  <ChevronRight />
                </button>
              ))}
          </section>
          <button
            className="settleRow"
            onClick={() => go("Payments", "Unpaid")}
          >
            <span className="grow">
              <b>Unpaid rent · {label(selected, true)}</b>
            </span>
            <b>{money(sum(rent))}</b>
            <ChevronRight />
          </button>
        </div>
      </div>
      <Directory {...ctx} compact />
    </>
  );
}
