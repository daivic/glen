// Scoped FLIP image-only shared-element transition and moving indicator helpers
// for Overview <-> Complex property drilldown.

export const ORIENTATION_MS = 260;
export const ORIENTATION_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
export const MAX_TRANSITION_AGE_MS = 650;

let pendingTransition = null;
let activeFlightCleanup = null;

export function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isRectValid(rect) {
  if (!rect) return false;
  return (
    Number.isFinite(rect.left) &&
    Number.isFinite(rect.top) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width >= 8 &&
    rect.height >= 8
  );
}

export function isRectInViewport(rect, viewportWidth, viewportHeight) {
  if (!isRectValid(rect)) return false;
  if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight)) {
    return false;
  }
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  return (
    right > 0 &&
    rect.left < viewportWidth &&
    bottom > 0 &&
    rect.top < viewportHeight
  );
}

export function shouldAnimateTransition(
  fromRect,
  toRect,
  viewportWidth,
  viewportHeight,
) {
  if (!isRectInViewport(fromRect, viewportWidth, viewportHeight)) return false;
  if (!isRectInViewport(toRect, viewportWidth, viewportHeight)) return false;
  const dx = Math.abs(toRect.left - fromRect.left);
  const dy = Math.abs(toRect.top - fromRect.top);
  const dw = Math.abs(toRect.width - fromRect.width);
  const dh = Math.abs(toRect.height - fromRect.height);
  return dx > 4 || dy > 4 || dw > 4 || dh > 4;
}

export function isTransitionFresh(
  snapshot,
  expectedComplexId,
  expectedDirection,
  nowMs,
) {
  if (!snapshot) return false;
  if (snapshot.complexId !== expectedComplexId) return false;
  if (snapshot.direction !== expectedDirection) return false;
  const age = nowMs - snapshot.capturedAt;
  return age >= 0 && age <= MAX_TRANSITION_AGE_MS;
}

function now() {
  return typeof performance !== "undefined" && performance.now
    ? performance.now()
    : Date.now();
}

export function cancelActivePropertyFlight() {
  if (activeFlightCleanup) {
    const fn = activeFlightCleanup;
    activeFlightCleanup = null;
    fn();
  }
}

export function clearPropertyTransition() {
  cancelActivePropertyFlight();
  pendingTransition = null;
}

export function readElementRect(element) {
  if (!element || typeof element.getBoundingClientRect !== "function") {
    return null;
  }
  const r = element.getBoundingClientRect();
  const rect = {
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
  };
  return isRectValid(rect) ? rect : null;
}

export function capturePropertyMedia({
  complexId,
  direction,
  element,
  fallbackRect = null,
  borderRadius = null,
}) {
  if (!complexId || !direction || prefersReducedMotion()) {
    pendingTransition = null;
    return null;
  }
  const rect = readElementRect(element) || (isRectValid(fallbackRect) ? fallbackRect : null);
  if (!rect) {
    pendingTransition = null;
    return null;
  }
  let radius = borderRadius;
  if (!radius && element && typeof window !== "undefined" && window.getComputedStyle) {
    radius = window.getComputedStyle(element).borderRadius || null;
  }
  pendingTransition = {
    complexId,
    direction,
    rect,
    borderRadius: radius || (direction === "to-hero" ? "16px" : "10px"),
    capturedAt: now(),
  };
  return pendingTransition;
}

export function consumePropertyMedia(complexId, direction) {
  if (!pendingTransition) return null;
  const snap = pendingTransition;
  if (!isTransitionFresh(snap, complexId, direction, now())) {
    if (now() - snap.capturedAt > MAX_TRANSITION_AGE_MS) {
      pendingTransition = null;
    }
    return null;
  }
  pendingTransition = null;
  return snap;
}

export function peekPendingPropertyMedia(direction) {
  if (!pendingTransition) return null;
  if (now() - pendingTransition.capturedAt > MAX_TRANSITION_AGE_MS) {
    pendingTransition = null;
    return null;
  }
  if (direction && pendingTransition.direction !== direction) return null;
  return pendingTransition;
}

export function playPropertyMediaFlight({ snapshot, targetElement }) {
  cancelActivePropertyFlight();
  if (
    !snapshot ||
    !targetElement ||
    typeof document === "undefined" ||
    prefersReducedMotion()
  ) {
    return false;
  }
  const toRect = readElementRect(targetElement);
  if (
    !shouldAnimateTransition(
      snapshot.rect,
      toRect,
      window.innerWidth,
      window.innerHeight,
    )
  ) {
    return false;
  }

  const mediaChild = targetElement.querySelector("img, svg");
  if (!mediaChild) return false;

  const ghost = document.createElement("div");
  ghost.className = "cxMediaGhost";
  ghost.setAttribute("aria-hidden", "true");
  const clone = mediaChild.cloneNode(true);
  if (clone.tagName === "IMG") {
    clone.removeAttribute("loading");
  }
  ghost.appendChild(clone);

  const toRadius =
    (typeof window !== "undefined" &&
      window.getComputedStyle &&
      window.getComputedStyle(targetElement).borderRadius) ||
    (snapshot.direction === "to-hero" ? "10px" : "16px");

  const from = snapshot.rect;
  ghost.style.left = `${from.left}px`;
  ghost.style.top = `${from.top}px`;
  ghost.style.width = `${from.width}px`;
  ghost.style.height = `${from.height}px`;
  ghost.style.borderRadius = snapshot.borderRadius || "16px";

  if (typeof ghost.animate !== "function") {
    return false;
  }

  document.body.appendChild(ghost);
  const prevVisibility = targetElement.style.visibility;
  targetElement.style.visibility = "hidden";

  let cleaned = false;
  let timerId = null;
  let anim = null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (timerId != null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (anim) {
      try {
        anim.cancel();
      } catch {
        // ignore cancel errors on already finished animations
      }
      anim = null;
    }
    targetElement.style.visibility = prevVisibility;
    if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
    if (activeFlightCleanup === cleanup) activeFlightCleanup = null;
  };

  activeFlightCleanup = cleanup;

  anim = ghost.animate(
    [
      {
        left: `${from.left}px`,
        top: `${from.top}px`,
        width: `${from.width}px`,
        height: `${from.height}px`,
        borderRadius: snapshot.borderRadius || "16px",
        boxShadow: "0 10px 26px rgba(44, 35, 28, 0.14)",
      },
      {
        left: `${toRect.left}px`,
        top: `${toRect.top}px`,
        width: `${toRect.width}px`,
        height: `${toRect.height}px`,
        borderRadius: toRadius,
        boxShadow: "0 1px 2px rgba(44, 35, 28, 0.04)",
      },
    ],
    {
      duration: ORIENTATION_MS,
      easing: ORIENTATION_EASING,
      fill: "forwards",
    },
  );

  anim.onfinish = cleanup;
  anim.oncancel = cleanup;
  timerId = setTimeout(cleanup, ORIENTATION_MS + 90);
  return true;
}

export function measureIndicator(container, activeEl) {
  if (!container || !activeEl) return null;
  const width = activeEl.offsetWidth;
  const height = activeEl.offsetHeight;
  if (!width || !height) return null;
  return {
    x: activeEl.offsetLeft,
    y: activeEl.offsetTop,
    width,
    height,
  };
}
