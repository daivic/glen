import Papa from "papaparse";

export function parseBank(text) {
  const { data, errors } = Papa.parse(text, {
    delimiter: ",",
    skipEmptyLines: "greedy",
  });
  if (errors.length) throw Error("Malformed CSV. Check quotes and columns.");
  const names = data.map((r) => r.map((c) => c.trim().toLowerCase()));
  const i = names.findIndex(
    (r) =>
      r.includes("description") &&
      r.includes("amount") &&
      r.some((x) => ["date", "posting date", "posted date"].includes(x)),
  );
  if (i < 0)
    throw Error("Use a CSV with Date, Description and signed Amount columns.");
  const h = names[i],
    idx = h.findIndex((x) =>
      ["date", "posting date", "posted date"].includes(x),
    );
  return data.slice(i + 1).flatMap((r, n) => {
    const description = r[h.indexOf("description")]?.trim();
    if (/^(beginning|ending) balance( as of .*)?$/i.test(description))
      return [];
    const d = r[idx]?.trim() || "",
      m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const date = m
      ? m[3] + "-" + m[1].padStart(2, "0") + "-" + m[2].padStart(2, "0")
      : d;
    const raw =
      r[h.indexOf("amount")]
        ?.trim()
        .replace(/^\((.+)\)$/, "-$1")
        .replace("$", "") || "";
    if (
      !description ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      !/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)
    )
      throw Error("Check transaction row " + (n + 1) + ".");
    const amount = Number(raw.replaceAll(",", "")).toFixed(2);
    if (+amount === 0) throw Error("Remove zero-value transactions.");
    return [
      {
        date,
        description,
        amount,
        external: r[h.indexOf("transaction id")]?.trim() || "",
      },
    ];
  });
}
