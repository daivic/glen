// Business dates are ISO calendar days. UTC differences avoid DST rounding.
export const daysLate = (p, asOf) =>
  Math.max(0, (Date.parse(asOf) - Date.parse(p.payment_date)) / 86400000);
export const rentAging = (charges, asOf) => {
  const buckets = ["1–30 days", "31–60 days", "61–90 days", "91+ days"].map(
    (label) => ({ label, resident: 0, agency: 0, pending: 0 }),
  );
  const cents = (n) => Math.round(100 * n);
  for (const p of charges) {
    const days = daysLate(p, asOf);
    if (p.payment_type !== "Rent" || !days) continue;
    const b = buckets[Math.min(3, Math.floor((days - 1) / 30))];
    b.resident += cents(p.resident_due);
    b.agency += cents(p.assistance) - cents(p.agency_paid);
    b.pending += cents(p.pending_check);
  }
  return buckets.map(({ label, resident, agency, pending }) => ({
    label,
    resident: resident / 100,
    agency: agency / 100,
    pending: pending / 100,
  }));
};
