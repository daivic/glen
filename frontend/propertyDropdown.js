export const SEARCH_THRESHOLD = 7;

export function filterProperties(names, query) {
  if (!Array.isArray(names)) return [];
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return names;
  return names.filter((name) => String(name).toLowerCase().includes(q));
}

export function findTypeaheadMatch(names, buffer, startIndex = -1) {
  if (!Array.isArray(names) || !names.length) return -1;
  const q = String(buffer ?? "").trim().toLowerCase();
  if (!q) return -1;

  const total = names.length;
  const start = ((startIndex + 1) % total + total) % total;

  // Prefer prefix match from current position forward, wrapping around
  for (let offset = 0; offset < total; offset += 1) {
    const idx = (start + offset) % total;
    if (String(names[idx]).toLowerCase().startsWith(q)) return idx;
  }

  // Fall back to substring match
  for (let offset = 0; offset < total; offset += 1) {
    const idx = (start + offset) % total;
    if (String(names[idx]).toLowerCase().includes(q)) return idx;
  }

  return -1;
}

export function resolveHighlightedIndex(filtered, currentValue, query = "") {
  if (!Array.isArray(filtered) || !filtered.length) return -1;
  if (String(query ?? "").trim()) return 0;
  const idx = filtered.indexOf(currentValue);
  return idx >= 0 ? idx : 0;
}

export function stepHighlightedIndex(current, key, count) {
  if (count <= 0) return null;
  if (key === "ArrowDown") {
    return current < 0 ? 0 : Math.min(count - 1, current + 1);
  }
  if (key === "ArrowUp") {
    return current < 0 ? count - 1 : Math.max(0, current - 1);
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return count - 1;
  }
  return null;
}

export function isPrintableKey(e) {
  if (!e || e.ctrlKey || e.metaKey || e.altKey) return false;
  return typeof e.key === "string" && e.key.length === 1 && e.key !== " ";
}
