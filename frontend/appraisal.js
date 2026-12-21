// Interpolate between weighted observation midpoints, so equally weighted
// pairs have the ordinary median and an isolated sale cannot set the range.
function percentile(rows, key, p) {
  const sorted = [...rows].sort((a, b) => a[key] - b[key]);
  const target = p * rows.reduce((n, r) => n + r.weight, 0);
  let sum = 0,
    previous = sorted[0][key],
    mid = 0;
  for (const row of sorted) {
    const next = sum + row.weight / 2;
    if (next >= target)
      return previous + ((row[key] - previous) * (target - mid)) / (next - mid);
    previous = row[key];
    mid = next;
    sum += row.weight;
  }
  return previous;
}
export function rentRoll(ctx, building, asOf) {
  const groups = new Map(ctx.data.groups.map((g) => [g.property_id, g]));
  const active = new Map(
    ctx.leases
      .filter((l) => l.start_date <= asOf && l.end_date >= asOf)
      .map((l) => [l.property_id, l]),
  );
  return ctx.props
    .filter((p) => groups.get(p.property_id)?.building === building)
    .map((p) => {
      const lease = active.get(p.property_id);
      return {
        p,
        unit: groups.get(p.property_id).unit,
        lease,
        rent: lease?.rent_amount ?? p.rent_amount,
      };
    })
    .sort((a, b) => a.unit.localeCompare(b.unit, undefined, { numeric: true }));
}

export function appraise(roll, model, asOf) {
  const units = roll.length;
  const gross = 12 * roll.reduce((sum, r) => sum + r.rent, 0);
  const loss = (gross * model.loss) / 100;
  const noi = gross - loss + model.other - model.cost;
  const rows = model.sales.map((s) => {
    const age = (Date.parse(asOf) - Date.parse(s.sold)) / 86400000;
    const rate = s.cap || (100 * s.noi) / s.price;
    const similarity = Math.min(units, s.units) / Math.max(units, s.units);
    const weight =
      age >= 0 &&
      age <= 730 &&
      s.miles >= 0 &&
      s.miles <= 15 &&
      similarity >= 0.25 &&
      rate > 0 &&
      rate <= 100 &&
      s.price > 0
        ? (Math.pow(0.5, age / 365) * similarity) / (1 + s.miles / 3)
        : 0;
    return { ...s, rate, weight, perDoor: s.price / s.units };
  });
  const used = rows.filter((s) => s.weight > 0);
  const cap = used.length ? percentile(used, "rate", 0.5) : model.fallback;
  const base = { gross, loss, noi, cap, rows, count: used.length };
  if (!(units && noi > 0 && cap > 0 && cap <= 100 && model.cost > 0))
    return base;
  const value = (noi * 100) / cap;
  const width = used.length < 3 ? 1 : 0.5;
  const lowRate = Math.max(
    cap * 0.5,
    Math.min(cap - width, used.length ? percentile(used, "rate", 0.25) : cap),
  );
  const highRate = Math.max(
    cap + width,
    used.length ? percentile(used, "rate", 0.75) : cap,
  );
  return {
    ...base,
    value,
    lowRate,
    highRate,
    low: (noi * 100) / highRate,
    high: (noi * 100) / lowRate,
    salesValue: used.length ? percentile(used, "perDoor", 0.5) * units : null,
  };
}
