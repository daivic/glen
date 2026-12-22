import { debt, position } from "./investment.js";
import { label, monthAt } from "./finance.js";

const cents = (n) => Math.round(n * 100) / 100;
const round2 = (n) => Math.round(n * 100) / 100;

export function monthEndAfter(todayStr, months) {
  const nextStart = monthAt(todayStr, months + 1) + "-01";
  return new Date(Date.parse(nextStart) - 86400000).toISOString().slice(0, 10);
}

export function buildGrowthTimeline(records, todayStr, horizon, annualRate = 0) {
  const safeHorizon = Math.max(1, Math.round(Number(horizon) || 12));
  const rate = Number(annualRate) || 0;
  const bases = records.map((record) => ({
    record,
    today: position(record, todayStr),
  }));
  const complete = bases.every((b) => b.today.balance !== null);
  const unknownCount = bases.filter((b) => b.today.balance === null).length;

  const points = [];
  for (let step = 0; step <= safeHorizon; step++) {
    const isToday = step === 0;
    const day = isToday ? todayStr : monthEndAfter(todayStr, step);
    const key = isToday ? "today" : day.slice(0, 7);
    const factor = isToday ? 1 : Math.pow(1 + rate / 100, step / 12);

    let valueSum = 0;
    let debtSum = 0;
    let equitySum = 0;

    for (const { record, today: base } of bases) {
      const value = base.value * factor;
      valueSum += value;
      if (complete) {
        const loan = isToday ? base : debt(record, day);
        const bal = loan.balance;
        debtSum += bal;
        equitySum += cents(value - bal);
      }
    }

    points.push({
      index: step,
      key,
      day,
      shortLabel: isToday ? "Today" : label(key, false),
      fullLabel: isToday ? "Today" : label(key, true),
      value: cents(valueSum),
      debt: complete ? cents(debtSum) : null,
      equity: complete ? cents(equitySum) : null,
      isToday,
      isTarget: step === safeHorizon,
    });
  }

  const targetDay = points[points.length - 1].day;
  const rows = bases.map(({ record, today: base }) => {
    const futureLoan = debt(record, targetDay);
    const value = base.value * Math.pow(1 + rate / 100, safeHorizon / 12);
    const roundedValue = cents(value);
    const equity =
      futureLoan.balance === null
        ? null
        : cents(value - futureLoan.balance);
    return {
      i: record,
      a: base,
      value: roundedValue,
      debt: futureLoan.balance,
      equity,
      valueDelta: cents(roundedValue - base.value),
      equityDelta:
        equity === null || base.equity === null
          ? null
          : cents(equity - base.equity),
    };
  });

  const todayPoint = points[0];
  const targetPoint = points[points.length - 1];
  const hasNegativeEquity = points.some(
    (p) => p.equity !== null && p.equity < 0,
  );
  const hasDebt = complete && points.some((p) => p.debt !== null && p.debt > 0);

  let minY = 0;
  let maxY = 0;
  for (const p of points) {
    maxY = Math.max(maxY, p.value, p.debt ?? 0, p.equity ?? 0);
    minY = Math.min(minY, p.value, p.debt ?? 0, p.equity ?? 0);
  }
  const pad = Math.max(1000, (maxY - minY) * 0.08);
  const domain = [
    minY < 0 ? Math.floor((minY - pad) / 1000) * 1000 : 0,
    Math.ceil((maxY + pad) / 1000) * 1000,
  ];

  return {
    points,
    rows,
    today: todayPoint,
    target: targetPoint,
    complete,
    unknownCount,
    hasNegativeEquity,
    hasDebt,
    domain,
    valueDelta: cents(targetPoint.value - todayPoint.value),
    equityDelta: complete ? cents(targetPoint.equity - todayPoint.equity) : null,
    debtDelta: complete ? cents(targetPoint.debt - todayPoint.debt) : null,
  };
}

export function timelineTicks(points, compact = false) {
  if (!points?.length) return [];
  const last = points.length - 1;
  if (last === 0) return [points[0].key];
  const maxTicks = compact ? 4 : 6;
  if (points.length <= maxTicks) return points.map((p) => p.key);
  const step = Math.ceil(last / (maxTicks - 1));
  const indices = new Set([0, last]);
  for (let i = step; i < last; i += step) {
    if (last - i >= Math.ceil(step / 2)) indices.add(i);
  }
  return [...indices]
    .sort((a, b) => a - b)
    .map((idx) => points[idx].key);
}

export function formatCapRate(cap) {
  if (!Number.isFinite(cap)) return "—";
  const abs = Math.abs(cap);
  if (abs > 0 && abs < 0.01) {
    return `${Number(cap.toPrecision(3))}%`;
  }
  return `${cap.toFixed(2)}%`;
}

export function visibleGrowthSeries(hiddenSeries, complete, hasDebt = true) {
  const available = complete
    ? hasDebt
      ? ["value", "equity", "debt"]
      : ["value", "equity"]
    : ["value"];
  const hidden = Array.isArray(hiddenSeries) ? hiddenSeries : [];
  const visible = available.filter((key) => !hidden.includes(key));
  return visible.length > 0 ? visible : available;
}

export function toggleGrowthSeries(hiddenSeries, key, complete, hasDebt = true) {
  const available = complete
    ? hasDebt
      ? ["value", "equity", "debt"]
      : ["value", "equity"]
    : ["value"];
  if (!available.includes(key)) {
    return Array.isArray(hiddenSeries) ? hiddenSeries : [];
  }
  const hidden = Array.isArray(hiddenSeries) ? hiddenSeries : [];
  const visible = visibleGrowthSeries(hidden, complete, hasDebt);
  if (visible.includes(key)) {
    if (visible.length <= 1) return hidden;
    return [...new Set([...hidden, key])];
  }
  return hidden.filter((k) => k !== key);
}

export function buildValuationSensitivity(appraisal, savedAppraisal = null) {
  if (
    !appraisal?.value ||
    !Number.isFinite(appraisal.value) ||
    !(appraisal.noi > 0) ||
    !Number.isFinite(appraisal.noi) ||
    !(appraisal.cap > 0) ||
    !Number.isFinite(appraisal.cap)
  ) {
    return { ready: false, points: [] };
  }

  const baseCap = appraisal.cap;
  const lowRate =
    appraisal.lowRate > 0 && Number.isFinite(appraisal.lowRate)
      ? appraisal.lowRate
      : baseCap;
  const highRate =
    appraisal.highRate > 0 && Number.isFinite(appraisal.highRate)
      ? appraisal.highRate
      : baseCap;
  const savedCap =
    savedAppraisal?.value &&
    savedAppraisal.cap > 0 &&
    Number.isFinite(savedAppraisal.cap)
      ? savedAppraisal.cap
      : null;

  const minKey = Math.min(lowRate, baseCap, highRate);
  const maxKey = Math.max(lowRate, baseCap, highRate);
  const naturalBand = maxKey - minKey;
  const pad =
    maxKey < 0.5
      ? Math.max(naturalBand * 0.5, maxKey * 0.25)
      : Math.max(0.75, round2(Math.max(0.5, naturalBand) * 0.5));
  const floorCap = Math.min(0.5, minKey * 0.5);
  const rawMin = minKey - pad;
  const minCap =
    rawMin > floorCap
      ? maxKey < 0.5
        ? rawMin
        : round2(rawMin)
      : floorCap > 0
        ? floorCap
        : minKey;
  const rawMax = Math.max(maxKey, minCap) + pad;
  const maxCap = Math.max(
    maxKey,
    maxKey < 0.5 ? rawMax : Math.min(100, round2(rawMax)),
  );

  const span = Math.max(1e-12, maxCap - minCap);
  const step =
    span <= 0.1
      ? span / 10
      : span > 10
        ? 0.5
        : span < 1.5
          ? 0.1
          : 0.25;

  const exactAnchors = [lowRate, baseCap, highRate];
  if (savedCap !== null && savedCap >= minCap && savedCap <= maxCap) {
    exactAnchors.push(savedCap);
  }

  const caps = [];
  const addUnique = (c, eps) => {
    if (!(c > 0) || !Number.isFinite(c)) return;
    if (caps.some((existing) => Math.abs(existing - c) <= eps)) return;
    caps.push(c);
  };

  for (const c of exactAnchors) addUnique(c, 1e-12);

  const gridEps = Math.min(0.01, step * 0.15);
  addUnique(minCap, gridEps);
  addUnique(maxCap, gridEps);
  if (step > 0 && Number.isFinite(step)) {
    const startGrid =
      span <= 0.1 ? minCap + step : Math.ceil(minCap / step) * step;
    for (let i = 0; i < 400; i++) {
      const r = startGrid + i * step;
      if (r > maxCap + 1e-12) break;
      const candidate = span <= 0.1 ? r : round2(r);
      if (candidate >= minCap && candidate <= maxCap) {
        addUnique(candidate, gridEps);
      }
    }
  }

  caps.sort((a, b) => a - b);
  const baseValue = Math.round((appraisal.noi * 100) / baseCap);

  const points = caps.map((cap, index) => {
    const isBase = Math.abs(cap - baseCap) <= 1e-12;
    const isLowRate = Math.abs(cap - lowRate) <= 1e-12;
    const isHighRate = Math.abs(cap - highRate) <= 1e-12;
    const isSaved = savedCap !== null && Math.abs(cap - savedCap) <= 1e-12;
    const value = Math.round((appraisal.noi * 100) / cap);
    const deltaFromBase = value - baseValue;
    const deltaPct = baseValue ? round2((deltaFromBase / baseValue) * 100) : 0;

    return {
      index,
      cap,
      capLabel: formatCapRate(cap),
      value,
      inRange: cap >= lowRate - 1e-12 && cap <= highRate + 1e-12,
      isBase,
      isLowRate,
      isHighRate,
      isSaved,
      deltaFromBase,
      deltaPct,
    };
  });

  const baseIndex = points.findIndex((p) => p.isBase);
  const lowIndex = points.findIndex((p) => p.isLowRate);
  const highIndex = points.findIndex((p) => p.isHighRate);
  const savedIndex = points.findIndex((p) => p.isSaved);
  const values = points.map((p) => p.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);

  return {
    ready: true,
    points,
    baseIndex: baseIndex === -1 ? 0 : baseIndex,
    lowIndex: lowIndex === -1 ? 0 : lowIndex,
    highIndex: highIndex === -1 ? points.length - 1 : highIndex,
    savedIndex,
    minCap: points[0].cap,
    maxCap: points[points.length - 1].cap,
    baseCap,
    lowRate,
    highRate,
    savedCap,
    minValue,
    maxValue,
    baseValue,
    lowValue: Math.round(appraisal.low ?? (appraisal.noi * 100) / highRate),
    highValue: Math.round(appraisal.high ?? (appraisal.noi * 100) / lowRate),
  };
}

export function nearestCapIndex(points, targetCap) {
  if (!points?.length) return 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < points.length; i++) {
    const dist = Math.abs(points[i].cap - targetCap);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function capIndexFromPointer(
  points,
  clientX,
  rect,
  leftInset = 0,
  rightInset = 0,
) {
  if (!points?.length) return 0;
  const minCap = points[0].cap;
  const maxCap = points[points.length - 1].cap;
  if (!(maxCap > minCap)) return 0;
  const usable = Math.max(1, rect.width - leftInset - rightInset);
  const ratio = Math.max(
    0,
    Math.min(1, (clientX - rect.left - leftInset) / usable),
  );
  const targetCap = minCap + ratio * (maxCap - minCap);
  return nearestCapIndex(points, targetCap);
}

// Adapted from kuratlielia/uiarc registry/components/line-chart/line-chart.tsx
export function stepIndex(current, key, last, fallback = last) {
  if (last < 0) return null;
  if (key === "Escape") return null;
  const from = current === null ? fallback : current;
  const page = Math.max(1, Math.round(last / 4));
  const map = {
    ArrowLeft: from - 1,
    ArrowDown: from - 1,
    ArrowRight: from + 1,
    ArrowUp: from + 1,
    PageDown: from - page,
    PageUp: from + page,
    Home: 0,
    End: last,
  };
  if (!(key in map)) return undefined;
  return Math.max(0, Math.min(last, map[key]));
}
