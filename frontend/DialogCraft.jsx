import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { consumeTrayTransition, recordTrayState } from "./dialogCraft.js";

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Tactile clipboard button with a quiet Copy -> Check confirmation glyph.
 * Preserves button width and calls existing toast/error callbacks.
 */
export function CopyButton({
  text,
  label,
  className = "secondary",
  iconSize = 15,
  onCopied,
  onError,
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1800);
      onCopied?.();
    } catch {
      onError?.();
    }
  };

  return (
    <button
      type="button"
      className={`${className} opsCopyBtn${copied ? " isCopied" : ""}`}
      data-copied={copied ? "true" : "false"}
      onClick={handleClick}
    >
      <span className="opsCopyGlyph" aria-hidden="true">
        <Copy size={iconSize} className="opsCopyIcon" />
        <Check size={iconSize} className="opsCheckIcon" />
      </span>
      <span>{label}</span>
    </button>
  );
}

/**
 * Single-focus tray wrapper for Account / Settings dialogs.
 * Coordinates a subtle directional shift and smooth height morph when
 * switching in-place between sibling trays without editing global sheets.
 */
export function TraySurface({ title, className = "", children }) {
  const ref = useRef(null);
  const heightRef = useRef(0);
  const [shift] = useState(() => consumeTrayTransition(title));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const targetHeight = el.scrollHeight;
    heightRef.current = targetHeight;

    let rafId = 0;
    let fallbackId = 0;
    let cleanupMorph = null;

    if (
      shift.fromHeight > 0 &&
      Math.abs(shift.fromHeight - targetHeight) > 4 &&
      !prefersReducedMotion()
    ) {
      el.style.height = `${shift.fromHeight}px`;
      el.style.overflow = "hidden";
      el.style.transition = "height 220ms cubic-bezier(0.2, 0.8, 0.2, 1)";
      // Force initial layout commit before transitioning to target height.
      el.getBoundingClientRect();

      const finish = () => {
        el.style.height = "";
        el.style.overflow = "";
        el.style.transition = "";
      };

      const onEnd = (e) => {
        if (e.target === el && e.propertyName === "height") {
          clearTimeout(fallbackId);
          el.removeEventListener("transitionend", onEnd);
          finish();
        }
      };

      el.addEventListener("transitionend", onEnd);
      rafId = requestAnimationFrame(() => {
        el.style.height = `${targetHeight}px`;
      });
      fallbackId = setTimeout(() => {
        el.removeEventListener("transitionend", onEnd);
        finish();
      }, 270);

      cleanupMorph = () => {
        cancelAnimationFrame(rafId);
        clearTimeout(fallbackId);
        el.removeEventListener("transitionend", onEnd);
        finish();
      };
    }

    let ro = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(() => {
        if (el.offsetHeight > 0) heightRef.current = el.offsetHeight;
      });
      ro.observe(el);
    }

    return () => {
      ro?.disconnect();
      cleanupMorph?.();
    };
  }, [title, shift.fromHeight]);

  return (
    <div
      ref={ref}
      className={className}
      data-shift={shift.dir}
      onClickCapture={() => {
        const measured = ref.current?.offsetHeight || heightRef.current;
        if (measured > 0) heightRef.current = measured;
        recordTrayState(title, measured);
      }}
      onKeyDownCapture={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          const measured = ref.current?.offsetHeight || heightRef.current;
          if (measured > 0) heightRef.current = measured;
          recordTrayState(title, measured);
        }
      }}
    >
      {children}
    </div>
  );
}
