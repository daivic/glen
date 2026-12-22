// Use the ledger's resident amounts, not gross rent or the agency's share.
export function residentStatement(charges, leaseId, today) {
  const rows = charges
    .filter((p) => p.lease_id === leaseId)
    .sort((a, b) => a.payment_date.localeCompare(b.payment_date));
  const outstanding = rows.filter((p) => p.resident_due > 0);
  const next = outstanding.find((p) => p.payment_date > today);
  const current = outstanding.filter((p) => p.payment_date <= today);
  const payable = outstanding.find(
    (p) =>
      p.payment_status === "PENDING" ||
      (p.payment_status === "CHECKOUT" && p.ach_state === "open")
  );
  const receipt = rows.filter((p) => p.resident_paid > 0).at(-1);
  const balance =
    current.reduce((sum, p) => sum + Math.round(p.resident_due * 100), 0) / 100;
  return {
    balance,
    current,
    next,
    payable,
    receipt,
    upcoming: outstanding.filter((p) => p.payment_date === next?.payment_date),
  };
}
