// Recognize labelled US amounts and dates. All values are reviewed before use.
export function parseFields(text) {
  const amount = (key) =>
    text
      .match(
        new RegExp(
          "\\b(?:" +
            key +
            ")\\b\\s*(?:is|of|:|,|=)?\\s*\\$?\\s*" +
            "((?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?)(?![\\d%]|[.,]\\d)",
          "i",
        ),
      )?.[1]
      .replaceAll(",", "");
  const date = (key) => {
    const value = text.match(
      new RegExp(
        "\\b(?:" +
          key +
          ")\\b\\s*(?:date)?[ :,=]*" +
          "(\\d{1,4}[-/]\\d{1,2}[-/]\\d{1,4})\\b",
        "i",
      ),
    )?.[1];
    if (!value) return;
    const [a, m, b] = value.split(/[-/]/);
    const [year, month, day] = a.length === 4 ? [a, m, b] : [b, a, m];
    const iso = [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-");
    const parsed = new Date(iso + "T00:00:00Z");
    if (
      Number.isFinite(parsed.valueOf()) &&
      parsed.toISOString().startsWith(iso)
    )
      return iso;
  };
  return {
    rent: amount("monthly rent|rent amount|rent"),
    deposit: amount("security deposit|deposit"),
    start: date("lease start|start|from"),
    end: date("lease end|end|through"),
    amount:
      amount("total due|amount due|grand total|balance due") ??
      amount("(?<!sub[ -])total") ??
      amount("(?<!rent )amount"),
    due: date("due date|payment due"),
    invoice: text.match(
      /\binvoice\s*(?:number|no\.?|#)\s*[:#]?\s*([a-z0-9][a-z0-9_/-]*)/i,
    )?.[1],
    date: date("invoice date") ?? date("date"),
  };
}
