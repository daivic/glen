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
  firstDue: ["First Unpaid Rent Date", "First Due", "Next Due Date"],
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
export function reviewRoll({ labels, rows, map }, first, today) {
  const seen = new Set();
  const mapped = Object.values(map).filter((i) => i >= 0);
  return rows.map((cells, i) => {
    const get = (key) => cells[map[key]]?.trim() || "";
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
      [row.rent, row.held, row.assistance].some(
        (v) => !/^\d{1,8}(?:\.\d{1,2})?$/.test(v),
      ) ||
      +row.rent <= 0
    )
      problems.push("Check rent, deposit and assistance");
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
        problems.push("Check first unpaid date");
    }
    return { row, problems, index: i + 1 };
  });
}
