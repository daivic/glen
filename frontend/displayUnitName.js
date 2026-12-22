const EXPLICIT_UNIT_PREFIX_RE =
  /^(?:unit|apt|apartment|suite|ste|lot|bldg|building|house|home|studio|floor|fl)\b/i;

const BARE_UNIT_TOKEN_RE =
  /^(?:[A-Za-z]|(?=.*\d)[A-Za-z0-9]+(?:[-/][A-Za-z0-9]+)*)$/;

export function formatUnitName(name) {
  if (name == null) return "";
  const text = String(name).trim();
  if (!text || !text.includes("·")) return text;
  const parts = text
    .split(/\s*·\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return text;
  const [building, unit, ...rest] = parts;
  const unitLabel =
    EXPLICIT_UNIT_PREFIX_RE.test(unit) || /^#/.test(unit)
      ? unit
      : BARE_UNIT_TOKEN_RE.test(unit)
        ? `Unit ${unit}`
        : unit;
  return [building, unitLabel, ...rest].join(", ");
}
