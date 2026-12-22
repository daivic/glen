import { debt } from "./investment.js";

export const PROJECTION_DEBT_COLOR = "#c57d56";

const round = (n) => Math.round(n * 100) / 100;

function normalizeDateKey(iso) {
  if (typeof iso !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(iso.trim());
  if (!match) return null;
  const key = match[1];
  const [y, m, d] = key.split("-").map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d))
    return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  )
    return null;
  return { key, parts: [y, m, d] };
}

function parseMonthParts(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}$/.test(key)) return null;
  const [y, m] = key.split("-").map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12)
    return null;
  return [y, m];
}

function isoDateUTC(date) {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function scheduledLoanPaymentForMonth(record, monthKey) {
  if (!record || record.financing !== "fixed") return 0;
  const months = Number(record.months);
  const principal = Number(record.principal);
  const rate = Number(record.rate);
  if (
    !Number.isInteger(months) ||
    months <= 0 ||
    !Number.isFinite(principal) ||
    principal <= 0 ||
    !Number.isFinite(rate) ||
    rate < 0
  ) {
    return 0;
  }

  const first = normalizeDateKey(record.first_due);
  const monthParts = parseMonthParts(monthKey);
  if (!first || !monthParts) return 0;

  const [fy, fm, fd] = first.parts;
  const [y, m] = monthParts;
  const offset = (y - fy) * 12 + (m - fm);
  if (offset < 0 || offset >= months) return 0;

  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dueDay = Math.min(fd, lastDay);
  const dayBeforeDue = isoDateUTC(new Date(Date.UTC(y, m - 1, dueDay - 1)));
  const normalized =
    record.first_due === first.key
      ? record
      : { ...record, first_due: first.key };
  const scheduled = debt(normalized, dayBeforeDue).monthly;
  return Number.isFinite(scheduled) && scheduled > 0 ? round(scheduled) : 0;
}

export function applyProjectionDebt(
  baseRows,
  { props = [], investments = [], groups = [] } = {},
) {
  const scopedIds = new Set(
    (props || []).map((p) => p?.property_id).filter((id) => id != null),
  );
  const groupedIds = new Set(
    (groups || []).map((g) => g?.property_id).filter((id) => id != null),
  );

  const eligibleLoans = (investments || []).filter(
    (inv) =>
      inv &&
      inv.financing === "fixed" &&
      scopedIds.has(inv.property_id) &&
      !groupedIds.has(inv.property_id),
  );

  const totals = {
    signed: 0,
    renewal: 0,
    spent: 0,
    net: 0,
    debt: 0,
    afterDebt: 0,
  };

  const rows = (baseRows || []).map((row) => {
    const scheduledDebt = round(
      eligibleLoans.reduce(
        (sum, loan) => sum + scheduledLoanPaymentForMonth(loan, row.key),
        0,
      ),
    );
    const afterDebt = round(row.net - scheduledDebt);
    totals.signed = round(totals.signed + row.signed);
    totals.renewal = round(totals.renewal + row.renewal);
    totals.spent = round(totals.spent + row.spent);
    totals.net = round(totals.net + row.net);
    totals.debt = round(totals.debt + scheduledDebt);
    totals.afterDebt = round(totals.afterDebt + afterDebt);
    return {
      ...row,
      debt: scheduledDebt,
      afterDebt,
    };
  });

  return {
    rows,
    hasScheduledDebt: totals.debt > 0,
    totals,
  };
}

export function projectionTableSchema(hasScheduledDebt) {
  if (hasScheduledDebt) {
    return {
      columns: ["signed", "renewal", "spent", "net", "debt", "afterDebt"],
      headings: [
        "Period",
        "Scheduled rent",
        "Renewal estimate",
        "Expenses",
        "Operating net",
        "Scheduled debt",
        "Net cash",
      ],
    };
  }
  return {
    columns: ["signed", "renewal", "spent", "net"],
    headings: [
      "Period",
      "Scheduled rent",
      "Renewal estimate",
      "Expenses",
      "Projected net",
    ],
  };
}

export function formatProjectionAnswer({
  hasScheduledDebt,
  totals,
  span,
  money,
}) {
  if (hasScheduledDebt) {
    return (
      "Projected net cash over " +
      span +
      ": " +
      money(totals.afterDebt) +
      " (" +
      money(totals.net) +
      " operating net less " +
      money(totals.debt) +
      " scheduled debt)."
    );
  }
  return "Projected operating net over " + span + ": " + money(totals.net) + ".";
}
