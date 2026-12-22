// Scoped interaction helpers for Command Palette and Account/Settings trays.

const TRAY_ORDER = {
  Account: 0,
  Settings: 1,
  "Change password": 2,
  "Recovery code": 2,
};

const SHIFT_WINDOW_MS = 600;

let lastTray = { title: null, height: 0, at: 0 };

/**
 * Determine the directional shift between sibling single-focus trays
 * (Account <-> Settings <-> Security sub-trays).
 */
export function resolveTrayTransition(prev, nextTitle, now = Date.now()) {
  if (!prev || !prev.title || prev.title === nextTitle) {
    return { dir: "enter", fromHeight: 0 };
  }
  const age = now - (prev.at || 0);
  if (age < 0 || age > SHIFT_WINDOW_MS) {
    return { dir: "enter", fromHeight: 0 };
  }
  const fromRank = TRAY_ORDER[prev.title];
  const toRank = TRAY_ORDER[nextTitle];
  if (fromRank === undefined || toRank === undefined || fromRank === toRank) {
    return { dir: "enter", fromHeight: 0 };
  }
  return {
    dir: toRank > fromRank ? "forward" : "back",
    fromHeight: prev.height > 0 ? prev.height : 0,
  };
}

export function recordTrayState(title, height, now = Date.now()) {
  if (!title || TRAY_ORDER[title] === undefined) return;
  lastTray = {
    title,
    height: Number.isFinite(height) && height > 0 ? Math.round(height) : 0,
    at: now,
  };
}

export function consumeTrayTransition(nextTitle, now = Date.now()) {
  const transition = resolveTrayTransition(lastTray, nextTitle, now);
  if (lastTray.title !== nextTitle) {
    lastTray = { title: null, height: 0, at: 0 };
  }
  return transition;
}

export function resetTrayState() {
  lastTray = { title: null, height: 0, at: 0 };
}

/**
 * Compute the highlight pill geometry for an active item inside a scrollable list.
 */
export function computeHighlightRect(listEl, itemEl) {
  if (!listEl || !itemEl) return null;
  const listRect = listEl.getBoundingClientRect();
  const itemRect = itemEl.getBoundingClientRect();
  if (!itemRect.width || !itemRect.height) return null;
  return {
    top: Math.round((itemRect.top - listRect.top + listEl.scrollTop) * 10) / 10,
    left: Math.round((itemRect.left - listRect.left + listEl.scrollLeft) * 10) / 10,
    width: Math.round(itemRect.width * 10) / 10,
    height: Math.round(itemRect.height * 10) / 10,
  };
}
