import { appraise, rentRoll } from "./appraisal";
import { position } from "./investment";
import React, { useState, useEffect, useRef } from "react";
import { X, Feather, ArrowUp, ArrowRight } from "lucide-react";
import { money, date, month, today, sum } from "./common";
import { monthAt, forecast, statement, label } from "./finance";
import { cashFlowAnswer } from "./owner";
import { applyProjectionDebt, formatProjectionAnswer } from "./projectionDebt";
import "./operations.css";

async function answer(question, ctx) {
  const q = question.toLowerCase();
  const names = [...new Set(ctx.data.groups.map((g) => g.building))].sort(
    (a, b) => b.length - a.length,
  );
  const match = ctx.host && names.find((n) => q.includes(n.toLowerCase()));
  const groupIds = new Set(
    ctx.data.groups
      .filter((g) => g.building === match)
      .map((g) => g.property_id),
  );
  const property = ctx.data.properties
    .filter((p) => (ctx.host ? p.host_id === ctx.user : p.host_id !== ctx.user))
    .find(
      (p) =>
        q.includes(p.name.toLowerCase()) ||
        q.includes(p.address_line1.toLowerCase()),
    );
  const select = (xs) =>
    property
      ? xs.filter((x) => x.property_id === property.property_id)
      : match
        ? xs.filter((x) => groupIds.has(x.property_id))
        : xs;
  const cashReply = cashFlowAnswer(question, {
    host: ctx.host,
    journal: select(ctx.data.journal || []),
    end: ctx.selected || month,
    scope: property?.name || match || "",
  });
  if (cashReply) return cashReply;
  if (
    ctx.host &&
    ((match && /worth|valu(e|ation)/.test(q)) ||
      /cap rate|capitalization|complex value|building value|apartment value|\bnoi\b|operating income|appraisal|value of (my|the) (complex|building)|complex worth/.test(
        q,
      ))
  ) {
    const answers = (match ? [match] : names).map((b) => {
      const m = ctx.data.models.find((x) => x.building === b)?.model;
      if (!m)
        return b + ": Add operating costs and comparable sales in Valuation.";
      const a = appraise(rentRoll(ctx, b, today), m, today);
      return (
        b +
        ": " +
        (a.value
          ? money(Math.round(a.value)) +
            " estimated value from " +
            money(Math.round(a.noi)) +
            " annual NOI at " +
            a.cap.toFixed(2) +
            "% (" +
            (a.count ? a.count + " eligible sales" : "manual rate") +
            ")."
          : "Check NOI and cap rate assumptions.")
      );
    });
    return {
      body: answers.length
        ? answers.join("\n\n")
        : "Assign a complex and unit number in Edit property to build a rent roll.",
      page: "Valuation",
      building: match || undefined,
    };
  }
  const scoped = {
    ...ctx,
    props: select(ctx.props),
    leases: select(ctx.leases),
    payments: select(ctx.payments),
    expenses: select(ctx.expenses),
  };
  const { host, props, leases, payments, prop, byLease } = scoped;
  if (host && /\b(bills?|payables?|vendor invoices?)\b/.test(q)) {
    const late = /overdue|past due|late/.test(q);
    const soon = /coming|week|next 7 days|due soon/.test(q);
    const list = select(ctx.data.bills).filter(
      (b) =>
        b.balance > 0 &&
        (!late || b.due < today) &&
        (!soon || Date.parse(b.due) - Date.parse(today) <= 7 * 86400000),
    );
    const description = late
      ? "overdue"
      : soon
        ? "due through the next seven days, including overdue bills"
        : "outstanding";
    const total = (xs) => money(sum(xs.map((b) => ({ amount: b.balance }))));
    return {
      body: [
        (property?.name || match || "All properties") +
          ": " +
          total(list) +
          " " +
          description +
          ".",
        total(list.filter((b) => !b.approved)) + " awaiting approval.",
        ...list
          .slice(0, 6)
          .map(
            (b) =>
              b.vendor +
              " (" +
              b.invoice +
              "), " +
              prop(b).name +
              " — " +
              money(b.balance) +
              " due " +
              date(b.due),
          ),
        ...(list.length > 6 ? ["+" + (list.length - 6) + " more"] : []),
      ].join("\n"),
      page: "Books",
      building: "Bills",
    };
  }
  if (
    host &&
    /\b(equity|mortgages?|loans?|principal|appreciation|appreciated|growth|valuation|worth|purchase[ds]?|bought|paydown|ltv|property values?|home values?|down payment|debt|market value|grown|gained|owe the bank|owe on|appreciate)\b/.test(
      q,
    )
  ) {
    const records = select(ctx.data.investments);
    if (!records.length)
      return {
        body: "Add a purchase price and date in Edit property → Purchase & loan. Record a current value to measure appreciation.",
        page: "Overview",
      };
    const rows = records.map((i) => ({ i, a: position(i, today) }));
    const total = (f) =>
      money(Math.round(rows.reduce((n, x) => n + f(x), 0) * 100) / 100);
    const known = rows.every(({ a }) => a.balance !== null);
    const lines = rows.map(({ i, a }) => {
      const value = a.asOf
        ? money(a.value) +
          " on " +
          date(a.asOf) +
          " (" +
          money(a.change) +
          " change, " +
          a.percent +
          "%)"
        : "Using purchase price. Add a valuation to measure growth.";
      const financing =
        i.financing === "fixed"
          ? money(i.principal) +
            " original loan at " +
            i.rate +
            "%, " +
            i.months +
            " months starting " +
            date(i.first_due) +
            ". " +
            money(a.monthly) +
            "/mo principal and interest. " +
            money(a.paid) +
            " principal repaid. " +
            money(a.balance) +
            " estimated debt."
          : i.financing === "cash"
            ? "No outstanding loan."
            : "Add financing to estimate equity.";
      return (
        prop(i).name +
        ": Bought " +
        date(i.purchased) +
        " for " +
        money(i.price) +
        ". " +
        value +
        " " +
        financing +
        (a.equity === null
          ? ""
          : " Estimated equity " +
            money(a.equity) +
            " (" +
            ((100 * a.balance) / a.value).toFixed(1) +
            "% loan to value).")
      );
    });
    const answers = [];
    if (!property)
      answers.push(
        "Purchase records cover " +
          records.length +
          " of " +
          props.length +
          " properties.",
      );
    if (records.length === 1) answers.push(lines[0]);
    else {
      const missing = rows.filter(({ a }) => !a.asOf).length;
      answers.push(
        "Recorded cost " +
          total((x) => x.i.price) +
          ". Latest value " +
          total((x) => x.a.value) +
          ".",
      );
      if (missing)
        answers.push(
          missing +
            " still use their purchase price. Add a valuation to measure growth.",
        );
      if (missing < rows.length)
        answers.push(
          "Value change on revalued properties " +
            total((x) => x.a.change ?? 0) +
            ".",
        );
      if (known)
        answers.push(
          "Estimated equity " +
            total((x) => x.a.equity) +
            ", after " +
            total((x) => x.a.balance) +
            " in debt. Principal repaid " +
            total((x) => x.a.paid) +
            ". Monthly principal and interest " +
            total((x) => x.a.monthly) +
            ".",
        );
      else
        answers.push(
          "Add financing for " +
            rows
              .filter((x) => x.a.balance === null)
              .map((x) => prop(x.i).name)
              .join(", ") +
            " to complete the equity estimate.",
        );
      const highest = rows
        .filter((x) => x.a.balance > 0)
        .sort((x, y) => y.i.rate - x.i.rate)[0];
      if (highest)
        answers.push(
          prop(highest.i).name +
            " has a top active rate of " +
            highest.i.rate +
            "%. Check prepayment terms before making extra payments.",
        );
    }
    answers.push(
      "Estimates assume scheduled payments through " + date(today) + ".",
    );
    return { body: answers.join("\n\n"), page: "Projections" };
  }
  const target = q.includes("last month") ? monthAt(month, -1) : month;
  const detail = statement(scoped, target);
  const { classify } = await import("./semantic");
  const { key, score } = await classify(
    property ? q.replace(property.name.toLowerCase(), "the property") : q,
  );
  const result = (body, page) => ({
    body: (property ? property.name + "\n" : "") + body,
    page,
    score,
  });
  const list = (xs, fn) =>
    xs.slice(0, 8).map(fn).join("\n") +
    (xs.length > 8 ? "\n+ " + (xs.length - 8) + " more" : "");
  if (score > 0.34)
    switch (key) {
      case "overdue": {
        const late = payments.filter(
          (p) =>
            p.payer === "Resident" &&
            !p.paid_on &&
            p.payment_date < today &&
            p.payment_type === "Rent",
        );
        return result(
          late.length
            ? money(sum(late)) +
                " in overdue rent as of " +
                date(today) +
                ".\n" +
                list(
                  late,
                  (p) =>
                    byLease(p)?.tenant +
                    ", " +
                    prop(p).name +
                    " — " +
                    money(p.amount) +
                    " due " +
                    date(p.payment_date),
                )
            : "No overdue rent as of " + date(today) + ".",
          "Payments",
        );
      }
      case "next": {
        const p = payments
          .filter(
            (x) =>
              x.payer === "Resident" && !x.paid_on && x.payment_date >= today,
          )
          .sort((a, b) => a.payment_date.localeCompare(b.payment_date))[0];
        return result(
          p
            ? prop(p).name +
                ": " +
                p.payment_type +
                " of " +
                money(p.amount) +
                " is due " +
                date(p.payment_date) +
                "."
            : "No upcoming unpaid installments.",
          "Payments",
        );
      }
      case "collected":
        return result(
          label(target, true) +
            ": " +
            money(detail.income) +
            " in rent " +
            (host ? "collected" : "paid") +
            ", excluding deposits.",
          "Payments",
        );
      case "leases": {
        const l = leases.filter(
          (l) => l.end_date >= today && l.end_date !== "9999-12-31",
        );
        return result(
          l.length
            ? "Upcoming lease end dates\n" +
                list(
                  l,
                  (x) =>
                    date(x.end_date) + " — " + prop(x).name + ", " + x.tenant,
                )
            : "No upcoming lease expirations.",
          "Leases",
        );
      }
      case "repairs": {
        let r = select(ctx.repairs).filter((x) => x.status !== "Resolved");
        if (q.includes("urgent")) r = r.filter((x) => x.priority === "Urgent");
        return result(
          r.length
            ? "Unresolved requests\n" +
                list(
                  r,
                  (x) => x.title + " — " + prop(x).name + " (" + x.priority + ")",
                )
            : "No matching open repairs.",
          "Maintenance",
        );
      }
      case "apps": {
        const a = select(ctx.applications).filter(
          (x) => x.status === "PENDING",
        );
        return result(
          a.length +
            " pending applications.\n" +
            list(a, (x) => x.name + " — " + prop(x).name),
          "Applications",
        );
      }
      case "docs": {
        const files = select(ctx.data.files);
        return result(
          files.length +
            " private files.\n" +
            list(files, (f) => f.name + " (" + f.category + ")"),
          "Documents",
        );
      }
    }
  if (host && score > 0.34)
    switch (key) {
      case "summary":
      case "occupancy": {
        const n = props.filter((p) => p.occupied).length;
        return result(
          n +
            " of " +
            props.length +
            " occupied (" +
            Math.round((n * 100) / (props.length || 1)) +
            "%).\n" +
            (key === "summary"
              ? money(detail.net) +
                " net cash flow for " +
                label(target, true) +
                "."
              : list(
                  props.filter((p) => !p.booked && p.is_available),
                  (x) => x.name + " (vacant)",
                )),
          "Overview",
        );
      }
      case "renters":
        return result(
          list(
            leases.filter((l) => l.start_date <= today && l.end_date >= today),
            (x) => x.tenant + " — " + prop(x).name,
          ) || "No current tenants.",
          "Tenants",
        );
      case "costs":
      case "profit":
        return result(
          label(target, true) +
            ": " +
            money(detail.income) +
            " collected less " +
            money(detail.spent) +
            " in expenses gives " +
            money(detail.net) +
            " net cash flow.",
          "Expenses",
        );
      case "forecast": {
        const n = q.includes("next month") ? 1 : 12;
        const rows = forecast(scoped, month, { horizon: n });
        const { hasScheduledDebt, totals } = applyProjectionDebt(rows, {
          props: scoped.props,
          investments: ctx.data.investments,
          groups: ctx.data.groups,
        });
        const span = n === 1 ? "next month" : "12 months";
        return result(
          formatProjectionAnswer({ hasScheduledDebt, totals, span, money }),
          "Projections",
        );
      }
    }
  return result(
    "I can check payments, leases, applications, documents and maintenance" +
      (host ? ", plus occupancy and forecasts" : "") +
      ". Try a question below.",
  );
}
export function Assistant({
  dialogue,
  setDialogue,
  dismiss,
  initialPrompt,
  clearInitialPrompt,
  ...ctx
}) {
  const [question, set] = useState(""),
    [busy, wait] = useState(false),
    handled = useRef(null),
    inputRef = useRef(null),
    initialCountRef = useRef(dialogue.length),
    end = useRef();
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [dialogue, busy]);
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  useEffect(() => {
    if (!initialPrompt || handled.current === initialPrompt.id) return;
    handled.current = initialPrompt.id;
    clearInitialPrompt?.();
    if (initialPrompt.submit && initialPrompt.text.trim()) {
      send(initialPrompt.text.trim());
    } else if (initialPrompt.text) {
      set(initialPrompt.text);
    }
  }, [initialPrompt]);
  async function send(q) {
    if (!q.trim() || busy) return;
    wait(true);
    set("");
    setDialogue((d) => [...d, { question: q }]);
    try {
      const reply = await answer(q, ctx);
      setDialogue((d) => [...d, reply]);
    } catch (e) {
      console.error(e);
      setDialogue((d) => [
        ...d,
        {
          body: "The local language model could not load. Refresh and try again.",
        },
      ]);
    } finally {
      wait(false);
      inputRef.current?.focus({ preventScroll: true });
    }
  }
  const suggestions = [
    ctx.host ? "Who is behind on rent?" : "When is my next payment due?",
    ctx.host
      ? "Forecast next month’s cash flow"
      : "Which leases are ending soon?",
    ...(ctx.host
      ? [
          "How much equity do I have?",
          ...(ctx.data.bills.length ? ["Which bills are due soon?"] : []),
          ...(ctx.data.groups.length ? ["What is my complex worth?"] : []),
        ]
      : []),
    "Any urgent repairs?",
  ];
  const ideaButtons = (inline) => (
    <div className={inline ? "ideas ideasInline" : "ideas"}>
      {suggestions.map((q) => (
        <button key={q} disabled={busy} onClick={() => send(q)}>
          <span>{q}</span>
          {inline && <ArrowRight size={14} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
  return (
    <div
      className="shade ai"
      onMouseDown={(e) => e.target === e.currentTarget && dismiss()}
    >
      <section role="dialog" aria-label="Ask Glen">
        <div className="between aiHead">
          <h2>
            <Feather /> Ask Glen
          </h2>
          <button aria-label="Close assistant" onClick={dismiss}>
            <X />
          </button>
        </div>
        <div className="talk">
          {!dialogue.length && (
            <div className="askIntro">
              <h1>What would you like to know?</h1>
              {ideaButtons(true)}
            </div>
          )}
          {dialogue.map((m, i) => (
            <div
              key={i}
              className={
                (m.question ? "question" : "reply") +
                (i >= initialCountRef.current ? " isFresh" : "")
              }
            >
              {m.question || m.body}
              {m.page && (
                <button
                  className="link"
                  onClick={() => ctx.go(m.page, m.building)}
                >
                  View{" "}
                  {m.page === "Books" && m.building === "Bills"
                    ? "bills"
                    : m.page.toLowerCase()}{" "}
                  <ArrowRight />
                </button>
              )}
            </div>
          ))}
          {busy && (
            <div className="askThinking" role="status" aria-live="polite">
              <span className="askPulse" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>Checking your records…</span>
            </div>
          )}
          <div ref={end} />
        </div>
        {dialogue.length > 0 && ideaButtons(false)}
        <form
          className="flex askComposer"
          onSubmit={(e) => {
            e.preventDefault();
            send(question);
          }}
        >
          <input
            ref={inputRef}
            autoFocus
            placeholder="Ask a question…"
            maxLength={400}
            value={question}
            onChange={(e) => set(e.target.value)}
          />
          <button
            aria-label="Send question"
            disabled={busy}
            className="primary"
            data-ready={question.trim() ? "true" : "false"}
          >
            <ArrowUp />
          </button>
        </form>
      </section>
    </div>
  );
}
