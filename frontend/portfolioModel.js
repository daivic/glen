const money = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 1 ? 2 : 0,
  }).format(n || 0);
const sum = (a) =>
  a.reduce((n, i) => n + Math.round((i.amount || 0) * 100), 0) / 100;
const status = (p) =>
  p.occupied
    ? "Occupied"
    : p.booked
      ? "Reserved"
      : p.is_available
        ? "Vacant"
        : "Off market";

export const STATUSES = ["All", "Occupied", "Reserved", "Vacant", "Off market"];
export const SORT_OPTIONS = [
  ["attention", "Needs attention"],
  ["name", "Name A–Z"],
  ["occupancy", "Lowest occupancy"],
  ["due", "Highest balance"],
  ["units", "Most units"],
];

export const MAX_COMPACT_PROPERTIES = 6;

export const balance = (rows) =>
  sum(
    rows.map((c) => ({
      amount: (c.resident_due || 0) + (c.assistance || 0) - (c.agency_paid || 0),
    })),
  );

export const monthly = ({ charges = [], selected = "" }) =>
  charges.filter(
    (c) =>
      c.payment_type === "Rent" &&
      String(c.payment_date || "").startsWith(selected),
  );

export function fallbackTone(seed) {
  const str = String(seed || "");
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h % 5;
}


export function pickDistinctPhotos(units, usedHeroUrls) {
  const seen = new Set();
  const photos = [];
  for (const p of units) {
    for (const img of p.images || []) {
      const url = typeof img === "string" ? img : img?.url;
      if (url && !seen.has(url)) {
        seen.add(url);
        photos.push(url);
      }
    }
  }
  if (!photos.length) return { heroPhoto: null, photos: [] };
  const fresh = photos.find((url) => !usedHeroUrls.has(url));
  const heroPhoto = fresh || photos[0];
  usedHeroUrls.add(heroPhoto);
  return { heroPhoto, photos };
}

export function buildPortfolioEntries(ctx) {
  const { data = {}, props = [], repairs = [] } = ctx;
  const groups = new Map((data.groups || []).map((g) => [g.property_id, g]));
  const complexes = new Map(
    (data.complexes || []).map((c) => [c.id, { ...c, units: [] }]),
  );
  const rawEntries = [...complexes.values()];
  for (const p of props) {
    const c = complexes.get(groups.get(p.property_id)?.complex_id);
    if (c) c.units.push(p);
    else
      rawEntries.push({
        building: p.name,
        address: p.address_line1,
        city: p.city,
        state: p.state,
        zip: p.zip_code,
        units: [p],
      });
  }

  const charges = monthly(ctx);
  const usedHeroUrls = new Set();

  return rawEntries
    .filter((c) => c.units.length > 0)
    .map((c) => {
      const units = [...c.units].sort((a, b) => {
        const na = groups.get(a.property_id)?.unit || a.name || "";
        const nb = groups.get(b.property_id)?.unit || b.name || "";
        return na.localeCompare(nb, undefined, { numeric: true });
      });
      const ids = new Set(units.map((p) => p.property_id));
      const inBuilding = (r) => ids.has(r.property_id);

      const counts = {
        total: units.length,
        occupied: 0,
        reserved: 0,
        vacant: 0,
        offMarket: 0,
      };
      for (const p of units) {
        const s = status(p);
        if (s === "Occupied") counts.occupied++;
        else if (s === "Reserved") counts.reserved++;
        else if (s === "Vacant") counts.vacant++;
        else counts.offMarket++;
      }

      const occupancyPct = counts.total
        ? Math.round((counts.occupied / counts.total) * 100)
        : 0;
      const bCharges = charges.filter(inBuilding);
      const outstanding = balance(bCharges);
      const bRepairs = repairs.filter(
        (r) => inBuilding(r) && r.status !== "Resolved",
      );
      const openRepairs = bRepairs.length;
      const urgentRepairs = bRepairs.filter(
        (r) => r.priority === "Urgent",
      ).length;

      const { heroPhoto, photos } = pickDistinctPhotos(units, usedHeroUrls);

      const exceptions = [];
      if (urgentRepairs > 0) {
        exceptions.push({
          kind: "urgent",
          label: `${urgentRepairs} urgent ${urgentRepairs === 1 ? "repair" : "repairs"}`,
        });
      }
      if (outstanding > 0) {
        exceptions.push({
          kind: "rent",
          label: `${money(outstanding)} due`,
        });
      }
      if (counts.vacant > 0) {
        exceptions.push({
          kind: "vacant",
          label: `${counts.vacant} vacant`,
        });
      }
      if (openRepairs > 0 && urgentRepairs === 0) {
        exceptions.push({
          kind: "repair",
          label: `${openRepairs} open ${openRepairs === 1 ? "repair" : "repairs"}`,
        });
      }

      const attentionScore =
        urgentRepairs * 10000 +
        (outstanding > 0 ? 1000 + Math.min(outstanding, 50000) / 10 : 0) +
        counts.vacant * 400 +
        openRepairs * 120 +
        (100 - occupancyPct);

      return {
        ...c,
        key: c.id || units[0].property_id,
        units,
        counts,
        occupancyPct,
        outstanding,
        openRepairs,
        urgentRepairs,
        heroPhoto,
        photos,
        tone: fallbackTone(c.id || c.building),
        exceptions,
        attentionScore,
      };
    });
}

export function filterAndSortEntries(
  entries,
  {
    query = "",
    filter = "All",
    sort = "attention",
    compact = false,
    maxCompact = MAX_COMPACT_PROPERTIES,
    groups = new Map(),
  } = {},
) {
  const q = query.trim().toLowerCase();
  const matched = entries.filter((c) =>
    c.units.some(
      (p) =>
        (filter === "All" || status(p) === filter) &&
        (!q ||
          [
            c.building,
            c.address,
            c.city,
            p.name,
            p.address_line1,
            p.city,
            groups.get(p.property_id)?.unit,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q)),
    ),
  );

  const effectiveSort = compact ? "attention" : sort;
  const sorted = [...matched].sort((a, b) => {
    if (effectiveSort === "name")
      return String(a.building || "").localeCompare(String(b.building || ""));
    if (effectiveSort === "occupancy")
      return (
        a.occupancyPct - b.occupancyPct ||
        b.counts.total - a.counts.total ||
        String(a.building || "").localeCompare(String(b.building || ""))
      );
    if (effectiveSort === "due")
      return (
        b.outstanding - a.outstanding ||
        b.attentionScore - a.attentionScore ||
        String(a.building || "").localeCompare(String(b.building || ""))
      );
    if (effectiveSort === "units")
      return (
        b.counts.total - a.counts.total ||
        String(a.building || "").localeCompare(String(b.building || ""))
      );
    return (
      b.attentionScore - a.attentionScore ||
      String(a.building || "").localeCompare(String(b.building || ""))
    );
  });

  if (compact && sorted.length > maxCompact) {
    return {
      items: sorted.slice(0, maxCompact),
      totalCount: sorted.length,
      hiddenCount: sorted.length - maxCompact,
    };
  }
  return {
    items: sorted,
    totalCount: sorted.length,
    hiddenCount: 0,
  };
}

export function buildComplexUnits(scoped, asOf) {
  const today = asOf || new Date().toLocaleDateString("sv-SE");
  const { props = [], leases = [], repairs = [], data = {} } = scoped;
  const groups = new Map((data.groups || []).map((g) => [g.property_id, g.unit]));
  const rents = monthly(scoped);

  const units = props
    .map((p) => {
      const unitLabel = groups.get(p.property_id) || p.name;
      const unitStatus = status(p);
      const lease = leases.find(
        (l) =>
          l.property_id === p.property_id &&
          l.start_date <= today &&
          l.end_date >= today,
      );
      const charges = rents.filter((c) => c.property_id === p.property_id);
      const due = balance(charges);
      const residentDue = sum(
        charges.map((c) => ({ amount: c.resident_due || 0 })),
      );
      const agencyDue = Math.round((due - residentDue) * 100) / 100;
      const pendingCheck = sum(
        charges.map((c) => ({ amount: c.pending_check || 0 })),
      );
      const openRepairs = repairs.filter(
        (r) => r.property_id === p.property_id && r.status !== "Resolved",
      );
      const urgentRepairs = openRepairs.filter(
        (r) => r.priority === "Urgent",
      ).length;
      const hasAttention =
        due > 0 ||
        openRepairs.length > 0 ||
        unitStatus === "Vacant";

      return {
        p,
        unitLabel,
        status: unitStatus,
        lease,
        charges,
        due,
        residentDue,
        agencyDue,
        pendingCheck,
        openRepairs,
        urgentRepairs,
        hasAttention,
      };
    })
    .sort((a, b) =>
      String(a.unitLabel || "").localeCompare(String(b.unitLabel || ""), undefined, {
        numeric: true,
      }),
    );

  const total = units.length;
  const counts = {
    Occupied: 0,
    Vacant: 0,
    Reserved: 0,
    "Off market": 0,
  };
  for (const u of units) {
    if (counts[u.status] != null) counts[u.status]++;
  }

  const occupancyPct = total ? Math.round((counts.Occupied / total) * 100) : 0;
  const totalDue = balance(rents);
  const scheduledRent = sum(rents);
  const scheduledCount = rents.length;
  const chargedUnitIds = new Set(rents.map((c) => c.property_id));
  const unscheduledOccupiedCount = units.filter(
    (u) => u.status === "Occupied" && !chargedUnitIds.has(u.p.property_id),
  ).length;
  const openRepairsCount = units.reduce(
    (n, u) => n + u.openRepairs.length,
    0,
  );
  const urgentRepairsCount = units.reduce((n, u) => n + u.urgentRepairs, 0);
  const attentionCount = units.filter((u) => u.hasAttention).length;
  const missingRentCount = props.filter((p) => !p.rent_amount).length;

  return {
    units,
    counts,
    total,
    occupancyPct,
    totalDue,
    scheduledRent,
    scheduledCount,
    unscheduledOccupiedCount,
    openRepairsCount,
    urgentRepairsCount,
    attentionCount,
    missingRentCount,
  };
}
