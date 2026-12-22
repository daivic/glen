import { useEffect, useState } from "react";

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Manages mount + enter/exit presence for overlays, sheets, and popovers.
 * Unmounts immediately when reduced motion is preferred; otherwise holds
 * mount for `exitMs` so exit transitions complete cleanly without blocking focus.
 */
export function usePresence(open, exitMs = 150) {
  const [prevOpen, setPrevOpen] = useState(open);
  const [exiting, setExiting] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setExiting(false);
    } else if (!prefersReducedMotion()) {
      setExiting(true);
    } else {
      setExiting(false);
    }
  }

  useEffect(() => {
    if (!exiting) return;
    const id = setTimeout(() => setExiting(false), exitMs);
    return () => clearTimeout(id);
  }, [exiting, exitMs]);

  const mounted = open || exiting;
  const state = open ? "open" : exiting ? "closing" : "closed";
  return { mounted, state, isClosing: exiting && !open };
}

/**
 * Measures target's position and size relative to container.
 * Uses offset metrics when container is the offsetParent so ancestor
 * transforms cannot skew the geometry; falls back to bounding rects.
 */
export function measureRelativeBox(container, target) {
  if (!container || !target) return null;
  let x;
  let y;
  let w;
  let h;
  if (target.offsetParent === container) {
    x = target.offsetLeft;
    y = target.offsetTop;
    w = target.offsetWidth;
    h = target.offsetHeight;
  } else {
    const cr = container.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    x = tr.left - cr.left - (container.clientLeft || 0);
    y = tr.top - cr.top - (container.clientTop || 0);
    w = tr.width;
    h = tr.height;
  }
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return null;
  }
  const snap = (n) => Math.round(n * 2) / 2;
  return { x: snap(x), y: snap(y), w: snap(w), h: snap(h) };
}

export function trapFocusKeyDown(e, container) {
  if (e.key !== "Tab" || !container) return;
  const focusables = container.querySelectorAll(
    'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
  );
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
