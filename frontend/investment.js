const cents = (n) => Math.round(n * 100) / 100;
export function debt(i, day) {
  if (i.financing === "unknown")
    return { balance: null, monthly: null, paid: null };
  if (i.financing === "cash") return { balance: 0, monthly: 0, paid: 0 };
  const [y, m, d] = day.split("-").map(Number),
    [fy, fm, fd] = i.first_due.split("-").map(Number);
  const count = Math.min(
    i.months,
    Math.max(
      0,
      (y - fy) * 12 +
        m -
        fm +
        Number(d >= Math.min(fd, new Date(Date.UTC(y, m, 0)).getUTCDate())),
    ),
  );
  const rate = i.rate / 1200;
  const factor = (n) => (rate ? -Math.expm1(-n * Math.log1p(rate)) / rate : n);
  const payment = i.principal / factor(i.months);
  const balance = cents(payment * factor(i.months - count));
  return {
    balance,
    monthly: count === i.months ? 0 : cents(payment),
    paid: cents(i.principal - balance),
  };
}
export function position(i, day) {
  const latest = i.history.filter((h) => h.valued <= day).at(-1);
  const value = latest?.amount ?? i.price;
  const loan = debt(i, day);
  return {
    ...loan,
    value,
    asOf: latest?.valued,
    change: latest ? cents(value - i.price) : null,
    percent: latest ? ((value / i.price - 1) * 100).toFixed(1) : null,
    equity: loan.balance === null ? null : cents(value - loan.balance),
  };
}
