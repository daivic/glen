import { monthAt, label } from "./finance.js";

// Only cash legs count. A principal withdrawal is debt service; loan proceeds
// aren't revenue. Reversed postings offset the original in the posting month.
export function cashHistory(journal, end) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = monthAt(end, i - 11);
    return {
      key,
      label: label(key),
      income: 0,
      operations: 0,
      interest: 0,
      principal: 0,
      repairs: [],
      entries: 0,
    };
  });
  const index = new Map(months.map((m) => [m.key, m]));
  const byId = new Map(journal.map((e) => [e.id, e]));
  for (const e of journal) {
    const m = index.get(e.posted.slice(0, 7));
    if (!m || e.kind === "Opening" || ![e.credit, e.debit].includes("1000"))
      continue;
    const out = e.credit === "1000",
      code = out ? e.debit : e.credit;
    const cents = Math.round(e.amount * 100) * (out ? 1 : -1);
    if (code.startsWith("4")) m.income -= cents;
    else if (code.startsWith("5")) {
      m.operations += cents;
      if (code === "5000") m.repairs.push({ ...e, amount: cents / 100 });
    } else if (code === "6000") m.interest += cents;
    else if (
      code === "2300" &&
      (out || byId.get(e.reversal_of)?.debit === "2300")
    )
      m.principal += cents;
    else continue;
    m.entries++;
  }
  return months.map((m) => ({
    ...m,
    income: m.income / 100,
    operations: m.operations / 100,
    interest: m.interest / 100,
    principal: m.principal / 100,
    net: (m.income - m.operations) / 100,
    cash: (m.income - m.operations - m.interest - m.principal) / 100,
  }));
}

// Compare gross receipts over the same 365-day window, starting today.
export function leaseTradeoff(asking, offer, days) {
  return (
    Math.round((offer * 12 - (asking * 12 * (365 - days)) / 365) * 100) / 100
  );
}

// Evenly spaced X-axis ticks ending on the latest month so mobile never skips unevenly.
export function chartTicks(history, compact = false) {
  if (!compact || history.length <= 6) return history.map((m) => m.key);
  const step = 2;
  const start = (history.length - 1) % step;
  return history.filter((_, i) => i >= start && (i - start) % step === 0).map((m) => m.key);
}

export function listingAlert(p, c) {
  return c.status === "Live" ? (p.booked ? "Withdraw" : c.stale ? "Update" : "") : "";
}

// Default Listings queue: vacant/unbooked units plus any unit with a live-ad exception.
export function inListingsQueue(p, channels = []) {
  return !p.occupied || !p.booked || channels.some((c) => Boolean(listingAlert(p, c)));
}

// Return the shared checked date only when every channel in the set has the same non-empty date.
export function uniformCheckedDate(channels = []) {
  if (!channels.length) return null;
  const first = channels[0]?.checked;
  if (!first) return null;
  return channels.every((c) => c?.checked === first) ? first : null;
}

export function externalLiveLabel(count) {
  return `${count} ${count === 1 ? "external ad" : "external ads"} live`;
}

// Neat compact currency ticks for analytics axes ($0, not $0k; -$4.5k, $18k, $1.2M).
export function formatAxisCurrency(value) {
  const n = Number(value) || 0;
  if (n === 0) return "$0";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const fmt = (num, suffix) => {
    const rounded = Math.round(num * 10) / 10;
    return sign + "$" + (rounded % 1 ? rounded.toFixed(1) : String(rounded)) + suffix;
  };
  if (abs >= 1_000_000) return fmt(abs / 1_000_000, "M");
  if (abs >= 1_000) return fmt(abs / 1_000, "k");
  return sign + "$" + Math.round(abs);
}

const formatUsd = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 1 ? 2 : 0,
  }).format(n || 0);

// Deterministic host answers for recorded Books cash flow (NOI, revenue, after-debt cash).
// Excludes forecasts, valuation/appraisal, bills, and renter sessions.
export function cashFlowAnswer(question, { host, journal = [], end, scope = "" }) {
  if (!host || !end) return null;
  const q = String(question || "").toLowerCase();
  if (
    /\b(forecast|project(ed|ion|ions)?|next\s+\d+|next month|next year|future|upcoming|scheduled|outlook)\b/.test(q) ||
    /\b(valu(e|ation)|worth|cap rate|capitalization|appraisal|comps?|comparable)\b/.test(q) ||
    /\b(bills?|payables?|vendor invoices?)\b/.test(q)
  ) {
    return null;
  }
  const isAfterDebt = /\b(after[- ]debt|debt service|free cash|cash\s*flow(?:\s+after\s+debt)?)\b/.test(q);
  const isNoi = /\b(noi|net operating income|operating income)\b/.test(q);
  const isRevenue = /\b(revenue|gross income|total income|recorded income|cash income|cash revenue)\b/.test(q);
  if (!isAfterDebt && !isNoi && !isRevenue) return null;

  const history = cashHistory(journal, end);
  let rows;
  let periodLabel;
  if (/\b(last month|previous month|prior month)\b/.test(q)) {
    rows = history.slice(-2, -1);
    periodLabel = "last month";
  } else if (/\b(this month|current month)\b/.test(q)) {
    rows = history.slice(-1);
    periodLabel = "this month";
  } else if (/\b(last 12 months|trailing 12|t12|past 12 months|12 months|trailing year|past year)\b/.test(q)) {
    rows = history.slice(-12);
    periodLabel = "the last 12 months";
  } else {
    const ytdCount = Math.max(1, Math.min(12, Number(end.slice(5)) || 12));
    rows = history.slice(-ytdCount);
    periodLabel = "year to date";
  }

  const total = (k) => rows.reduce((s, r) => s + Math.round(r[k] * 100), 0) / 100;
  const range =
    (rows.length > 1 ? label(rows[0].key, true) + " – " : "") +
    label(rows.at(-1).key, true);
  const prefix = scope ? scope + " · " : "";
  const records = total("entries") > 0;
  if (!records) {
    return {
      body: `${prefix}No cash activity recorded in Books for ${periodLabel} (${range}).`,
      page: "Overview",
    };
  }

  const hasDebt = rows.some((m) => m.principal || m.interest);
  const debt = total("principal") + total("interest");
  if (isAfterDebt) {
    if (hasDebt) {
      return {
        body: `${prefix}Cash flow after debt service for ${periodLabel} (${range}) is ${formatUsd(total("cash"))} (${formatUsd(total("net"))} NOI less ${formatUsd(debt)} in recorded loan payments).`,
        page: "Overview",
      };
    }
    return {
      body: `${prefix}Net operating income for ${periodLabel} (${range}) is ${formatUsd(total("net"))}. No loan payments are recorded for this period.`,
      page: "Overview",
    };
  }
  if (isNoi) {
    return {
      body: `${prefix}Net operating income for ${periodLabel} (${range}) is ${formatUsd(total("net"))} (${formatUsd(total("income"))} revenue less ${formatUsd(total("operations"))} operating expenses).`,
      page: "Overview",
    };
  }
  return {
    body: `${prefix}Recorded revenue for ${periodLabel} (${range}) is ${formatUsd(total("income"))}.`,
    page: "Overview",
  };
}
