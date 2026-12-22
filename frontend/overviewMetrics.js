export function getPeriodKeys(periodRows) {
  if (!Array.isArray(periodRows)) return [];
  return periodRows
    .map((row) => (typeof row === "string" ? row : row?.key))
    .filter((key) => typeof key === "string" && /^\d{4}-\d{2}$/.test(key));
}

export function overdueRentFilter(periodKeys, fallbackSelected = "") {
  const keys = getPeriodKeys(periodKeys);
  if (keys.length) {
    return `Overdue rent:${keys[0]}..${keys[keys.length - 1]}`;
  }
  if (fallbackSelected && /^\d{4}-\d{2}$/.test(fallbackSelected)) {
    return `Overdue rent:${fallbackSelected}..${fallbackSelected}`;
  }
  return "Overdue";
}

export function formatPercent(rate) {
  if (rate == null || !Number.isFinite(rate)) return "—";
  return (
    rate.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }) + "%"
  );
}

function roundBoundedRate(exactRate, { hasShortfall = false, hasPositive = false } = {}) {
  let rounded = Math.round(exactRate * 100) / 100;
  if (hasShortfall && rounded >= 100) rounded = 99.99;
  if (hasPositive && rounded <= 0) rounded = 0.01;
  return Math.min(100, Math.max(0, rounded));
}

function toCents(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/**
 * Compute weighted net occupancy across the active Overview period from the
 * server /api/performance monthly series:
 *   100 * (sum(unit_days) - sum(vacant_days)) / sum(unit_days)
 */
export function computeNetOccupancy(report, periodKeys, selected = "") {
  const empty = (status) => ({
    status,
    rate: null,
    unitDays: 0,
    vacantDays: 0,
    occupiedDays: 0,
    matchedMonths: 0,
  });

  if (!report) return empty("loading");
  if (report.error) return empty("error");
  if (selected && report.selected && report.selected !== selected) {
    return empty("loading");
  }
  if (!Array.isArray(report.months)) return empty("empty");

  const keySet = new Set(getPeriodKeys(periodKeys));
  if (!keySet.size) return empty("empty");

  let unitDays = 0;
  let vacantDays = 0;
  let matchedMonths = 0;

  for (const row of report.months) {
    const key = String(row?.m || "").slice(0, 7);
    if (!keySet.has(key)) continue;
    matchedMonths += 1;
    const u = Math.max(0, Number(row?.unit_days) || 0);
    const v = Math.min(u, Math.max(0, Number(row?.vacant_days) || 0));
    unitDays += u;
    vacantDays += v;
  }

  if (unitDays <= 0) {
    return {
      status: "empty",
      rate: null,
      unitDays: 0,
      vacantDays: 0,
      occupiedDays: 0,
      matchedMonths,
    };
  }

  const occupiedDays = unitDays - vacantDays;
  const rate = roundBoundedRate((100 * occupiedDays) / unitDays, {
    hasShortfall: vacantDays > 0,
    hasPositive: occupiedDays > 0,
  });

  return {
    status: "ready",
    rate,
    unitDays,
    vacantDays,
    occupiedDays,
    matchedMonths,
  };
}

/**
 * Compute past-due rent collection rate across the active Overview period in
 * exact cents:
 *   (rent billed past due dates - remaining overdue balances) / rent billed
 *
 * Includes resident payments, cleared agency payments, and prepayments.
 * Pending agency checks remain part of agency_due and are not counted as collected.
 * Excludes non-rent charges, cancelled charges, and charges due today or later.
 */
export function computeRentCollected(charges, periodKeys, asOfToday) {
  const keySet = new Set(getPeriodKeys(periodKeys));
  const cutoff = String(asOfToday || "").slice(0, 10);

  if (!Array.isArray(charges) || !keySet.size || cutoff.length !== 10) {
    return {
      rate: null,
      billedCents: 0,
      collectedCents: 0,
      overdueCents: 0,
      billed: 0,
      collected: 0,
      overdue: 0,
      chargeCount: 0,
      overdueCount: 0,
    };
  }

  let billedCents = 0;
  let overdueCents = 0;
  let chargeCount = 0;
  let overdueCount = 0;

  for (const charge of charges) {
    if (!charge || charge.payment_type !== "Rent") continue;
    if (String(charge.payment_status || "").toUpperCase() === "CANCELLED") {
      continue;
    }

    const dueDate = String(charge.payment_date || "").slice(0, 10);
    if (dueDate.length !== 10) continue;
    if (!keySet.has(dueDate.slice(0, 7))) continue;
    if (!(dueDate < cutoff)) continue;

    const amountCents = toCents(charge.amount);
    if (amountCents <= 0) continue;

    const assistanceCents = Math.max(0, toCents(charge.assistance));
    const agencyPaidCents = Math.max(0, toCents(charge.agency_paid));
    const agencyDueCents = Math.max(0, assistanceCents - agencyPaidCents);

    const residentDueCents =
      charge.resident_due != null
        ? Math.max(0, toCents(charge.resident_due))
        : Math.max(
            0,
            amountCents -
              assistanceCents -
              Math.max(0, toCents(charge.resident_paid)) -
              Math.max(0, toCents(charge.prepaid)),
          );

    const chargeOverdueCents = Math.min(
      amountCents,
      residentDueCents + agencyDueCents,
    );

    billedCents += amountCents;
    overdueCents += chargeOverdueCents;
    chargeCount += 1;
    if (chargeOverdueCents > 0) overdueCount += 1;
  }

  if (billedCents <= 0) {
    return {
      rate: null,
      billedCents: 0,
      collectedCents: 0,
      overdueCents: 0,
      billed: 0,
      collected: 0,
      overdue: 0,
      chargeCount,
      overdueCount: 0,
    };
  }

  const collectedCents = Math.max(0, billedCents - overdueCents);
  const rate = roundBoundedRate((100 * collectedCents) / billedCents, {
    hasShortfall: overdueCents > 0,
    hasPositive: collectedCents > 0,
  });

  return {
    rate,
    billedCents,
    collectedCents,
    overdueCents,
    billed: billedCents / 100,
    collected: collectedCents / 100,
    overdue: overdueCents / 100,
    chargeCount,
    overdueCount,
  };
}
