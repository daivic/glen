export const monthAt = (base, n) =>
  new Date(Date.UTC(+base.slice(0, 4), +base.slice(5, 7) - 1 + n, 1))
    .toISOString()
    .slice(0, 7);
export const label = (key, year = false) =>
  new Date(key + "-01T12:00").toLocaleDateString("en-US", {
    month: "short",
    year: year ? "numeric" : undefined,
  });
const round = (n) => Math.round(n * 100) / 100;
const total = (items) => round(items.reduce((n, x) => n + x.amount, 0));
export function statement({ payments, expenses }, key) {
  const income = total(
    payments.filter(
      (p) => p.payment_type === "Rent" && p.paid_on?.startsWith(key),
    ),
  );
  const spent = total(expenses.filter((e) => e.incurred.startsWith(key)));
  return { key, label: label(key), income, spent, net: round(income - spent) };
}
export function forecast(
  ctx,
  base,
  { renew = 80, growth = 0, cost = 0, horizon = 12 } = {},
) {
  const operating = {
    ...ctx,
    expenses: ctx.expenses.filter((e) => e.account !== "6000"),
  };
  const baseline =
    Array.from(
      { length: 6 },
      (_, i) => statement(operating, monthAt(base, -i - 1)).spent,
    ).reduce((a, b) => a + b, 0) / 6;
  return Array.from({ length: horizon }, (_, i) => {
    const key = monthAt(base, i + 1);
    const charges = ctx.payments.filter(
      (p) => p.payment_type === "Rent" && p.payment_date.startsWith(key),
    );
    const signed = total(charges.filter((p) => !p.paid_on));
    let renewal = 0;
    for (const p of ctx.props) {
      const terms = ctx.leases.filter((l) => l.property_id === p.property_id);
      if (
        !terms.some((l) => l.end_date >= base + "-01") ||
        terms.some(
          (l) =>
            l.start_date.slice(0, 7) <= key && l.end_date.slice(0, 7) >= key,
        )
      )
        continue;
      const prior = terms
        .filter((l) => l.end_date.slice(0, 7) < key)
        .sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
      if (prior && !prior.final_day)
        renewal += ((prior.rent_amount * renew) / 100) * (1 + growth / 100);
    }
    const spent = round(baseline * (1 + cost / 100));
    return {
      key,
      label: label(key),
      signed,
      renewal: round(renewal),
      spent,
      net: round(signed + round(renewal) - spent),
    };
  });
}
