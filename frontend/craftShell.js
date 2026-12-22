// Scoped helpers for Glen workspace shell navigation, directional arrival, and state feedback toasts.

const ERROR_TOAST_RE =
  /\b(error|fail(?:ed|ure)?|unable|denied|invalid|unavailable|cannot|couldn't|could not|expired|not found|forbidden|unauthorized|rejected by|timed out|timeout|problem)\b/i;

const INFO_TOAST_RE =
  /\b(cancel(?:ed|led)?|checking|pending|loading|waiting|processing)\b|…|\.{3}/i;

const SUCCESS_TOAST_RE =
  /\b(saved|copied|created|updated|deleted|removed|recorded|sent|approved|completed|imported|invited|reset|signed|marked|added|archived|restored|connected|disconnected|synced|logged|applied|submitted|paid|published|unpublished|dismissed|cleared)\b/i;

export function resolveActiveNavKey({ page, activeComplex, modalTitle }) {
  if (modalTitle === "Notifications") return "Notifications";
  if (activeComplex) return "Overview";
  return page || "";
}

export function getRouteKey({ page, activeComplex }) {
  if (activeComplex?.id) return `Properties:${activeComplex.id}`;
  return String(page || "");
}

export function computeNavDirection({
  prevPage,
  prevComplexId,
  nextPage,
  nextComplexId,
  navOrder = [],
}) {
  if (prevPage === nextPage && prevComplexId === nextComplexId) {
    return "none";
  }
  if (!prevComplexId && nextComplexId) {
    return "forward";
  }
  if (prevComplexId && !nextComplexId) {
    return "back";
  }
  if (prevComplexId && nextComplexId && prevComplexId !== nextComplexId) {
    return "forward";
  }
  const prevIdx = navOrder.indexOf(prevPage);
  const nextIdx = navOrder.indexOf(nextPage);
  if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) {
    return nextIdx > prevIdx ? "down" : "up";
  }
  return "fade";
}

export function measureNavGlider(navEl, activeBtnEl) {
  if (!navEl || !activeBtnEl) return null;
  const navRect = navEl.getBoundingClientRect();
  const btnRect = activeBtnEl.getBoundingClientRect();
  if (!btnRect.width || !btnRect.height) return null;
  return {
    x:
      Math.round(
        (btnRect.left - navRect.left + navEl.scrollLeft - navEl.clientLeft) *
          100,
      ) / 100,
    y:
      Math.round(
        (btnRect.top - navRect.top + navEl.scrollTop - navEl.clientTop) * 100,
      ) / 100,
    width: Math.round(btnRect.width * 100) / 100,
    height: Math.round(btnRect.height * 100) / 100,
  };
}

export function getNextNavFocusIndex(currentIndex, total, key) {
  if (!Number.isInteger(total) || total <= 0) return -1;
  const safeCurrent =
    Number.isInteger(currentIndex) && currentIndex >= 0 && currentIndex < total
      ? currentIndex
      : 0;
  if (key === "ArrowDown") return (safeCurrent + 1) % total;
  if (key === "ArrowUp") return (safeCurrent - 1 + total) % total;
  if (key === "Home") return 0;
  if (key === "End") return total - 1;
  return -1;
}

export function inferToastTone(message, explicitTone) {
  if (
    explicitTone === "success" ||
    explicitTone === "error" ||
    explicitTone === "info"
  ) {
    return explicitTone;
  }
  const text = String(message || "").trim();
  if (!text) return "info";
  if (ERROR_TOAST_RE.test(text)) return "error";
  if (INFO_TOAST_RE.test(text)) return "info";
  if (SUCCESS_TOAST_RE.test(text)) return "success";
  return "info";
}

export function createToastPayload(input, explicitTone, nextId = 1) {
  if (!input) return null;
  const rawMessage = typeof input === "string" ? input : input.message;
  const rawTone =
    explicitTone ?? (typeof input === "object" ? input.tone : undefined);
  const message = String(rawMessage || "").trim();
  if (!message) return null;
  return {
    id: nextId,
    message,
    tone: inferToastTone(message, rawTone),
    closing: false,
  };
}

export function getToastDuration(tone) {
  return tone === "error" ? 6000 : 4200;
}
