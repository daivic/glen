export const SUGGEST_DEBOUNCE_MS = 450;
export const MIN_SUGGEST_CHARS = 3;
export const MIN_LOCAL_CHARS = 2;
export const MAX_ADDRESS_CHARS = 220;
export const MAX_MEMO_BYTES = 8 * 1024 * 1024;
export const OSM_ATTRIBUTION_URL = "https://www.openstreetmap.org/copyright";
export const OSM_ATTRIBUTION_LABEL = "© OpenStreetMap contributors";

function cleanText(v) {
  return String(v ?? "").trim();
}

function cleanState(v) {
  const s = cleanText(v);
  return s.length === 2 ? s.toUpperCase() : s;
}

export function isMeaningfulAddressQuery(value) {
  const trimmed = cleanText(value);
  return (
    trimmed.length >= MIN_SUGGEST_CHARS &&
    trimmed.length <= MAX_ADDRESS_CHARS &&
    /[a-z0-9]/i.test(trimmed)
  );
}

export function normalizeSuggestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const address = cleanText(raw.address ?? raw.address_line1);
  const city = cleanText(raw.city);
  const state = cleanState(raw.state);
  const zip = cleanText(raw.zip ?? raw.zip_code);
  const title = cleanText(raw.title);
  const source = cleanText(raw.source);
  const units = cleanText(raw.units);
  const rent = cleanText(raw.rent);
  const asking = cleanText(raw.asking);
  const noi = cleanText(raw.noi);
  const beds = cleanText(raw.beds);
  const baths = cleanText(raw.baths);
  const area = cleanText(raw.area);
  const hasAny = Boolean(address || title || units || rent || asking || noi);
  if (!hasAny) return null;
  return {
    address,
    city,
    state,
    zip,
    source,
    local: Boolean(raw.local),
    ...(title ? { title } : {}),
    ...(units ? { units } : {}),
    ...(rent ? { rent } : {}),
    ...(asking ? { asking } : {}),
    ...(noi ? { noi } : {}),
    ...(beds ? { beds } : {}),
    ...(baths ? { baths } : {}),
    ...(area ? { area } : {}),
  };
}

export function suggestionKey(s) {
  return [s?.address, s?.city, s?.state, s?.zip]
    .map((v) => cleanText(v).toLowerCase().replace(/\s+/g, " "))
    .join("|");
}

function baseAddressKey(s) {
  return [s?.address, s?.city, s?.state]
    .map((v) => cleanText(v).toLowerCase().replace(/\s+/g, " "))
    .join("|");
}

export function stripUnitSuffix(address) {
  return cleanText(address).replace(/,\s*unit\s+[^,]+$/i, "").trim();
}

export function buildLocalAddressSuggestions(
  properties,
  query,
  { stripUnit = false, limit = 3 } = {},
) {
  if (!Array.isArray(properties) || !properties.length) return [];
  const q = cleanText(query).toLowerCase();
  if (q.length < MIN_LOCAL_CHARS || !/[a-z0-9]/i.test(q)) return [];
  const tokens = q.split(/[\s,]+/).filter(Boolean);
  if (!tokens.length) return [];

  const seen = new Set();
  const prefixMatches = [];
  const otherMatches = [];

  for (const p of properties) {
    if (!p || typeof p !== "object") continue;
    const rawAddr = cleanText(p.address_line1 ?? p.address);
    if (!rawAddr) continue;
    const address = stripUnit ? stripUnitSuffix(rawAddr) : rawAddr;
    if (!address) continue;
    const item = {
      address,
      city: cleanText(p.city),
      state: cleanState(p.state),
      zip: cleanText(p.zip_code ?? p.zip),
      source: "Saved property",
      local: true,
    };
    const key = suggestionKey(item);
    if (seen.has(key)) continue;

    const haystack = [item.address, item.city, item.state, item.zip]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!tokens.every((t) => haystack.includes(t))) continue;

    seen.add(key);
    if (item.address.toLowerCase().startsWith(q)) {
      prefixMatches.push(item);
    } else {
      otherMatches.push(item);
    }
  }

  return [...prefixMatches, ...otherMatches].slice(0, limit);
}

export function mergeAddressSuggestions(
  localList,
  remoteList,
  { limit = 6 } = {},
) {
  const out = [];
  const byExact = new Map();
  const byBase = new Map();

  for (const raw of [...(localList || []), ...(remoteList || [])]) {
    const item = normalizeSuggestion(raw);
    if (!item || !item.address) continue;
    const exact = suggestionKey(item);
    if (byExact.has(exact)) continue;

    const base = baseAddressKey(item);
    const existingIdx = byBase.get(base);
    if (existingIdx !== undefined) {
      const existing = out[existingIdx];
      if (!existing.zip && item.zip) {
        out[existingIdx] = { ...existing, zip: item.zip };
        byExact.set(suggestionKey(out[existingIdx]), existingIdx);
      }
      continue;
    }

    const idx = out.length;
    out.push(item);
    byExact.set(exact, idx);
    byBase.set(base, idx);
    if (out.length >= limit) break;
  }

  return out;
}

export function hasOsmSuggestions(list) {
  return (
    Array.isArray(list) &&
    list.some((s) =>
      String(s?.source || "")
        .toLowerCase()
        .includes("openstreetmap"),
    )
  );
}

export function formatSuggestionSecondary(s) {
  if (!s) return "";
  const city = cleanText(s.city);
  const state = cleanState(s.state);
  const zip = cleanText(s.zip);
  const stateZip = [state, zip].filter(Boolean).join(" ");
  return [city, stateZip].filter(Boolean).join(", ");
}

export function resolvePostSelectFocusField(d) {
  if (!d) return null;
  if (!cleanText(d.zip)) return "zip";
  if (!cleanText(d.state)) return "state";
  if (!cleanText(d.city)) return "city";
  return null;
}

export function buildWelcomeDraft(d) {
  const item = normalizeSuggestion(d) || {};
  return {
    title: item.title,
    units: item.units,
    address_line1: item.address,
    city: item.city,
    state: item.state,
    zip_code: item.zip,
    bedrooms: item.beds,
    bathrooms: item.baths,
    rent_amount: item.rent,
    square_footage: item.area,
    is_available: false,
    source: item.source,
  };
}

export function mapOnboardingError(err, kind) {
  const raw = cleanText(err?.message || "").toLowerCase();
  if (kind === "document") {
    if (raw.includes("8 mb") || raw.includes("size")) {
      return { message: "File over 8 MB", action: null };
    }
    return { message: "Could not read file", action: "manual" };
  }
  if (kind === "address") {
    if (
      raw.includes("no match") ||
      raw.includes("enter a street") ||
      raw.includes("422")
    ) {
      return { message: "No exact match", action: "manual" };
    }
    return { message: "Lookup unavailable", action: "manual" };
  }
  return { message: "Suggestions unavailable", action: "manual" };
}

export function applyAddressToForm(form, d) {
  if (!form?.elements || !d) return null;
  const item = normalizeSuggestion(d);
  if (!item) return null;
  const setField = (name, val) => {
    const el = form.elements[name];
    if (el && "value" in el) el.value = val;
  };
  setField("address", item.address);
  setField("city", item.city);
  setField("state", item.state);
  setField("zip", item.zip);
  const focusField = resolvePostSelectFocusField(item);
  if (focusField && form.elements[focusField]?.focus) {
    form.elements[focusField].focus();
  }
  return focusField;
}

export function applyDocumentDraftToForm(form, d, { complex = false, onCount } = {}) {
  if (!form?.elements || !d) return;
  const item = normalizeSuggestion(d);
  if (!item) return;
  for (const k of [
    "title",
    "address",
    "city",
    "state",
    "zip",
    "beds",
    "baths",
    "rent",
    "area",
  ]) {
    if (!(complex && k === "rent") && item[k] && form.elements[k]) {
      form.elements[k].value = item[k];
    }
  }
  if (complex) {
    if (item.title && form.elements.building) {
      form.elements.building.value = item.title;
    }
    if (item.units && form.elements.count) {
      form.elements.count.value = item.units;
      onCount?.(item.units);
    }
  } else if (form.elements.available) {
    form.elements.available.checked = false;
  }
  const missing = resolvePostSelectFocusField(item);
  const target =
    (missing && form.elements[missing]) || form.elements.address;
  target?.focus?.();
}

export async function fetchOnboarding(
  payload,
  { signal, fetchImpl = globalThis.fetch } = {},
) {
  let body;
  if (payload?.kind === "suggest") {
    body = {
      kind: "suggest",
      address: cleanText(payload.address).slice(0, MAX_ADDRESS_CHARS),
    };
  } else if (payload?.kind === "address") {
    body = {
      kind: "address",
      address: cleanText(payload.address).slice(0, MAX_ADDRESS_CHARS),
    };
  } else if (payload?.kind === "document") {
    body = {
      kind: "document",
      document: payload.document,
    };
  } else {
    throw Error("Invalid onboarding request");
  }

  const r = await fetchImpl("/api/onboarding", {
    method: "POST",
    headers: {
      "X-Glen": "1",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (r.status === 401) {
    if (typeof localStorage !== "undefined") {
      localStorage.session = Date.now();
      localStorage.out = 1;
    }
    if (typeof location !== "undefined" && typeof location.reload === "function") {
      location.reload();
    }
  }

  if (!r.ok) {
    const text = (await r.text().catch(() => "")).slice(0, 180);
    throw Error(text || String(r.status));
  }

  const out = await r.json();
  if (out && typeof out === "object" && out.success === false) {
    throw Error(out.message || "Request failed");
  }
  if (!Array.isArray(out)) return [];
  return out.map(normalizeSuggestion).filter(Boolean);
}
