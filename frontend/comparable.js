import Papa from "papaparse";
export const template = "label,sold,units,miles,price,noi,cap\r\n";
const numeric = (value, kind) => {
  let text = String(value ?? "").trim();
  if (kind === "cap") text = text.replace(/%$/, "");
  if (kind === "price" || kind === "noi") text = text.replace(/^\$/, "");
  if (!text && (kind === "cap" || kind === "noi")) return 0;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return NaN;
  return Number(text.replaceAll(",", ""));
};
export function validatedSales(entries, previous, today) {
  if (entries.length + previous.length > 100)
    throw Error("Use up to 100 sales per building.");
  const keys = new Set(
    previous.map((x) => x.label.trim().toLowerCase() + "|" + x.sold),
  );
  return entries.map((entry, index) => {
    const label = entry.label?.trim(),
      sold = entry.sold?.trim();
    const key = label?.toLowerCase() + "|" + sold;
    const [units, miles, price, noi, cap] = [
      "units",
      "miles",
      "price",
      "noi",
      "cap",
    ].map((k) => numeric(entry[k], k));
    const date = new Date(sold + "T00:00:00Z");
    const prefix = entries.length === 1 ? "" : "Sale " + (index + 1) + " · ";
    if (
      !label ||
      label.length > 150 ||
      !Number.isFinite(date.valueOf()) ||
      date.toISOString().slice(0, 10) !== sold ||
      sold > today
    )
      throw Error(
        prefix +
          "Check the source and use a past or current sale date (YYYY-MM-DD).",
      );
    if (keys.has(key))
      throw Error(
        prefix + "This address or source and date are already included.",
      );
    keys.add(key);
    if (
      ![units, miles, price, noi, cap].every(Number.isFinite) ||
      units < 1 ||
      !Number.isSafeInteger(units) ||
      miles < 0 ||
      price <= 0
    )
      throw Error(
        prefix + "Check the unit count, distance and dollar amounts.",
      );
    if (noi > 0 === cap > 0 || cap > 100 || noi > price)
      throw Error(
        prefix +
          "Enter either a reported cap (%) or positive annual NOI up to the sale price.",
      );
    return { label, sold, units, miles, price, noi, cap };
  });
}
export function parseSales(csv, previous, today) {
  const { data, errors, meta } = Papa.parse(csv, {
    header: true,
    delimiter: ",",
    transformHeader: (h) => h.trim().toLowerCase(),
    skipEmptyLines: "greedy",
  });
  if (
    !data.length ||
    errors.length ||
    meta.fields.length !== 7 ||
    !template
      .trim()
      .split(",")
      .every((k) => meta.fields.includes(k))
  )
    throw Error(
      "Use the seven columns from the CSV template, with one sale per row.",
    );
  return validatedSales(data, previous, today);
}
