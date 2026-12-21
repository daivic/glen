// Signed cents are debit-positive. Present credit-normal accounts in their natural sign.
export function balances(chart, entries) {
  const balances = new Map(chart.map((a) => [a.code, 0]));
  for (const e of entries) {
    const cents = Math.round(e.amount * 100);
    if (
      !balances.has(e.debit) ||
      !balances.has(e.credit) ||
      !Number.isSafeInteger(cents) ||
      cents <= 0
    )
      throw Error("Invalid journal posting");
    balances.set(e.debit, balances.get(e.debit) + cents);
    balances.set(e.credit, balances.get(e.credit) - cents);
  }
  const rows = chart.map((a) => {
    const amt = balances.get(a.code);
    return {
      ...a,
      amount: (["Asset", "Expense"].includes(a.class) ? amt : -amt) / 100,
      debit: Math.max(0, amt) / 100,
      credit: Math.max(0, -amt) / 100,
    };
  });
  const total = (key, items = rows) =>
    items.reduce((n, r) => n + Math.round(r[key] * 100), 0);
  const net = (type) =>
    total(
      "amount",
      rows.filter((r) => r.class === type),
    );
  const profit = net("Income") - net("Expense");
  const right = net("Liability") + net("Equity") + profit;
  return {
    rows,
    debits: total("debit") / 100,
    credits: total("credit") / 100,
    assets: net("Asset") / 100,
    liabilities: net("Liability") / 100,
    equity: net("Equity") / 100,
    profit: profit / 100,
    income: net("Income") / 100,
    expenses: net("Expense") / 100,
    right: right / 100,
  };
}
export function periodEnd(period) {
  return new Date(
    Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5)), 0),
  )
    .toISOString()
    .slice(0, 10);
}
