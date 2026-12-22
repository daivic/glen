import Papa from "papaparse";
export const rollFields = {
  unit: ["Unit", "Unit Number", "Unit #", "Unit Name"],
  resident: ["Resident", "Tenant", "Tenant Name", "Tenants", "Resident Name"],
  email: ["Email", "Tenant Email", "Email Address"],
  status: ["Status", "Unit Status", "Occupancy"],
  rent: ["Rent", "Monthly Rent", "Rent Amount", "Contract Rent"],
  start: [
    "Lease Start",
    "Lease From",
    "Move-in",
    "Move In Date",
    "Lease Start Date",
  ],
  end: ["Lease End", "Lease To", "Lease Expiration", "Lease End Date"],
  firstDue: [
    "First Full Rent Date",
    "First Unpaid Rent Date",
    "First Due",
    "Next Due Date",
  ],
  held: [
    "Deposit Held",
    "Security Deposit Held",
    "Deposit",
    "Security Deposit",
  ],
  assistance: ["Assistance", "Housing Assistance", "Subsidy", "HAP"],
  authority: ["Authority", "Housing Authority"],
  beds: ["Beds", "Bedrooms"],
  baths: ["Baths", "Bathrooms"],
  prepaid: ["Prepaid Rent", "Resident Rent Prepayment"],
};
export function readRoll(text) {
  const { data, errors } = Papa.parse(text, {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  if (errors.length) throw Error("Malformed CSV. Check quotes and commas.");
  const clean = (s) => s.trim().toLowerCase();
  const headers = data.findIndex((row) =>
    row.some((c) => rollFields.unit.map(clean).includes(clean(c))),
  );
  if (headers < 0)
    throw Error(
      "Use a flat CSV with a Unit column and one line per apartment.",
    );
  const labels = data[headers].map((s) => s.trim());
  const rows = data.slice(headers + 1);
  if (rows.length < 1 || rows.length > 150)
    throw Error("Use 1–150 units per import.");
  const map = {};
  for (const [field, aliases] of Object.entries(rollFields)) {
    const hits = aliases
      .map((alias) => labels.findIndex((c) => clean(c) === clean(alias)))
      .filter((i) => i >= 0);
    map[field] = hits[0] ?? -1;
  }
  return { labels, rows, map };
}
function iso(s) {
  const d = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return d
    ? d[3] + "-" + d[1].padStart(2, "0") + "-" + d[2].padStart(2, "0")
    : s;
}
function valid(s) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
const usd = (s) =>
  /^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)
    ? s.replace(/[$,]/g, "")
    : s;
export function reviewRoll({ labels, rows, map, edits = {} }, first, today) {
  const seen = new Set();
  const mapped = Object.values(map).filter((i) => i >= 0);
  return rows.map((cells, i) => {
    const get = (key) => (edits[i]?.[key] ?? cells[map[key]] ?? "").trim();
    const unit = get("unit").replace(/\s+/g, " "),
      resident = get("resident"),
      status = get("status");
    const vacant =
      /^(vacant|unoccupied|vacant-unrented)$/i.test(status) ||
      (!status && /^vacant$/i.test(resident));
    const problems = [];
    if (cells.length !== labels.length)
      problems.push("Column count differs from header");
    if (new Set(mapped).size !== mapped.length)
      problems.push("Each column can be used once");
    if (!unit || seen.has(unit.toLowerCase()))
      problems.push("Missing or duplicate unit");
    seen.add(unit.toLowerCase());
    if (
      status &&
      !vacant &&
      !/^(occupied|current|leased|active|notice|notice-unrented)$/i.test(status)
    )
      problems.push("Check occupancy status");
    const row = {
      unit,
      resident: vacant && /^vacant$/i.test(resident) ? "" : resident,
      email: get("email"),
      vacant,
      rent: usd(get("rent")),
      prepaid: usd(get("prepaid") || "0"),
      held: usd(get("held") || "0"),
      assistance: usd(get("assistance") || "0"),
      authority: get("authority"),
      start: iso(get("start")),
      monthly: /^(mtm|m2m|month[ -]to[ -]month)$/i.test(get("end")),
      end: iso(get("end")),
      firstDue: iso(get("firstDue") || (vacant ? "" : first)),
      beds: get("beds"),
      baths: get("baths"),
    };
    if (
      [row.rent, row.held, row.assistance, row.prepaid].some(
        (v) => !/^\d{1,8}(?:\.\d{1,2})?$/.test(v),
      ) ||
      +row.rent <= 0
    )
      problems.push("Check rent, prepayment, deposit and assistance");
    if (+row.assistance > +row.rent || (+row.assistance && !row.authority))
      problems.push("Check authority and share");
    if (vacant) {
      if (
        row.resident ||
        row.email ||
        row.start ||
        row.end ||
        row.firstDue ||
        +row.held ||
        +row.prepaid ||
        +row.assistance ||
        row.authority
      )
        problems.push("Remove resident fields from vacant unit");
    } else {
      if (!row.resident) problems.push("Add a resident or mark Vacant");
      if (
        !valid(row.start) ||
        (!row.monthly && !valid(row.end)) ||
        row.start > today ||
        (!row.monthly && (row.end < today || row.start >= row.end))
      )
        problems.push("Active lease dates required");
      if (
        !valid(row.firstDue) ||
        row.firstDue < row.start ||
        (!row.monthly && row.firstDue > row.end)
      )
        problems.push("Check first full rent date");
    }
    let allocation;
    if (+row.prepaid && !problems.length) {
      allocation = prepaidPlan(row, today);
      if (!allocation)
        problems.push("Prepaid rent exceeds scheduled resident shares");
    }
    return { row, problems, index: i + 1, allocation };
  });
}

export const balanceHeaders = [
  "Unit",
  "Resident",
  "Due date",
  "Resident due",
  "Agency due",
  "Authority",
];
export function attachBalances(fresh, text, today) {
  if (text === null) return [];
  const { data, errors } = Papa.parse(text, {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const [header, ...rows] = data;
  if (
    errors.length ||
    header?.length !== balanceHeaders.length ||
    balanceHeaders.some((s, i) => norm(header[i]) !== norm(s)) ||
    !rows.length ||
    rows.length > 1000
  )
    throw Error(
      "Use the balances template with 1–1,000 entries and the original column order.",
    );
  const units = new Map(fresh.map(({ row }) => [norm(row.unit), row]));
  const seen = new Set();
  const entries = rows.map((cells, i) => {
    function fail(message) {
      throw Error("Balance " + (i + 1) + " · " + message);
    }
    if (cells.length !== 6) fail("Check the column count.");
    const [unit, resident, raw, r, a, authority] = cells.map((x) => x.trim());
    const row = units.get(norm(unit));
    if (
      !row ||
      row.vacant ||
      !resident ||
      norm(resident) !== norm(row.resident)
    )
      fail("Match the unit and resident to a new occupied apartment.");
    const due = iso(raw),
      key = norm(unit) + "|" + due.slice(0, 7);
    if (
      !valid(due) ||
      due > today ||
      due < row.start ||
      !valid(row.firstDue) ||
      due.slice(0, 7) >= row.firstDue.slice(0, 7)
    )
      fail(
        "Use an original due date within the lease, through today and before the first full rent month.",
      );
    if (seen.has(key)) fail("Duplicate month for unit " + unit);
    seen.add(key);
    const residentDue = usd(r),
      agencyDue = usd(a);
    const cents = (x) => Math.round(+x * 100);
    const total = cents(residentDue) + cents(agencyDue);
    if (
      [residentDue, agencyDue].some(
        (x) => !/^\d{1,8}(?:\.\d{1,2})?$/.test(x),
      ) ||
      total <= 0 ||
      total > cents(row.rent)
    )
      fail(
        "Enter both shares, using 0 where needed. Total must be positive and within monthly rent.",
      );
    if (+agencyDue && !authority) fail("Enter the housing authority.");
    return { unit, resident, due, residentDue, agencyDue, authority };
  });
  for (const row of units.values())
    row.arrears = entries.filter((e) => norm(e.unit) === norm(row.unit));
  return entries;
}

// Calendar months are anchored to the original day, just like rent_dates.
function prepaidPlan(row, today) {
  const share = Math.round(+row.rent * 100) - Math.round(+row.assistance * 100);
  if (share <= 0) return null;
  const cents = Math.round(+row.prepaid * 100);
  const count = Math.ceil(cents / share);
  if (count > 145) return null;
  const [year, month, day] = row.firstDue.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month + count - 1, 0));
  lastDay.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  const last = lastDay.toISOString().slice(0, 10);
  const base = (row.firstDue > today ? row.firstDue : today)
    .split("-")
    .map(Number);
  const end = row.monthly
    ? new Date(Date.UTC(base[0], base[1] + 24, 0)).toISOString().slice(0, 10)
    : row.end;
  if (last > end) return null;
  return { last, count, due: (share * count - cents) / 100 };
}
