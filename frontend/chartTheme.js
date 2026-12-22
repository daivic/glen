import { useEffect, useState } from "react";

export const CHART_PALETTE = {
  sage: "#627251",
  sageDeep: "#3f4d34",
  clay: "#b6552d",
  clayDeep: "#84381a",
  clayAlert: "#ab4826",
  clayAlertDeep: "#782f15",
  stone: "#7c6d5f",
  ink: "#322921",
  ivory: "#fffdf9",
  axisTick: "#51453b",
  gridStroke: "rgba(122, 108, 93, 0.14)",
  gridDash: "2 5",
  zeroLine: "rgba(122, 108, 93, 0.28)",
  zeroLineAlert: "rgba(171, 72, 38, 0.36)",
  cursorFill: "rgba(182, 85, 45, 0.055)",
  cursorStroke: "rgba(145, 128, 112, 0.42)",
  activeGuide: "rgba(182, 85, 45, 0.46)",
  sageGuide: "rgba(98, 114, 81, 0.65)",
};

const QUERIES = {
  compact: "(max-width: 640px)",
  hover: "(hover: hover) and (pointer: fine)",
  reducedMotion: "(prefers-reduced-motion: reduce)",
};

function readMedia(query) {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia(query).matches;
}

function subscribeMedia(query, onChange) {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => {};
  }
  const mq = window.matchMedia(query);
  const handler = () => onChange(mq.matches);
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }
  if (typeof mq.addListener === "function") {
    mq.addListener(handler);
    return () => mq.removeListener(handler);
  }
  return () => {};
}

export function useChartInput(compactOverride) {
  const [detectedCompact, setDetectedCompact] = useState(() =>
    readMedia(QUERIES.compact),
  );
  const [hoverCapable, setHoverCapable] = useState(() =>
    readMedia(QUERIES.hover),
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    readMedia(QUERIES.reducedMotion),
  );

  useEffect(() => {
    const unsubs = [
      subscribeMedia(QUERIES.compact, setDetectedCompact),
      subscribeMedia(QUERIES.hover, setHoverCapable),
      subscribeMedia(QUERIES.reducedMotion, setReducedMotion),
    ];
    return () => unsubs.forEach((fn) => fn());
  }, []);

  const compact = compactOverride ?? detectedCompact;
  return {
    compact,
    hoverCapable,
    allowHover: hoverCapable && !compact,
    reducedMotion,
  };
}

export function useCompactChart() {
  return useChartInput().compact;
}

export function useHoverCapable() {
  return useChartInput().hoverCapable;
}

export function chartGridProps() {
  return {
    vertical: false,
    stroke: CHART_PALETTE.gridStroke,
    strokeDasharray: CHART_PALETTE.gridDash,
  };
}

export function chartAxisTick(compact) {
  return {
    fontSize: compact ? 11 : 11.5,
    fill: CHART_PALETTE.axisTick,
  };
}

export function chartAnimationProps(reducedMotion, duration = 320) {
  return {
    isAnimationActive: !reducedMotion,
    animationDuration: reducedMotion ? 0 : duration,
    animationEasing: "ease-out",
  };
}

/**
 * Shared Recharts <Tooltip> props:
 * - Suppresses floating tooltips on touch/compact or when a detail panel is pinned
 * - Keeps pointerEvents: "none" so tooltips never intercept clicks or block pinning
 * - Disables Recharts' own position-interpolation animation so tooltips never jump
 *   from (0,0) on first open; crisp fade-in is handled via CSS in charts.css
 */
export function chartTooltipProps({
  allowHover,
  disabled = false,
  cursor = { fill: CHART_PALETTE.cursorFill, stroke: "none", radius: 7 },
  offset = 14,
  allowEscapeViewBox = { x: false, y: true },
}) {
  const enabled = Boolean(allowHover) && !disabled;
  return {
    active: enabled ? undefined : false,
    cursor: enabled ? cursor : false,
    offset,
    allowEscapeViewBox,
    isAnimationActive: false,
    wrapperStyle: enabled
      ? { pointerEvents: "none", zIndex: 20, outline: "none" }
      : { pointerEvents: "none", display: "none" },
  };
}

export function resolveTooltipIndex(state) {
  const raw = state?.activeTooltipIndex;
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

export function barFocusOpacity({
  index,
  hoveredIndex = null,
  selectedIndex = -1,
  inPeriod = true,
  dimmedInPeriod = 0.42,
  dimmedOutPeriod = 0.18,
  restInPeriod = 0.94,
  restOutPeriod = 0.28,
}) {
  const focusIndex =
    hoveredIndex !== null && hoveredIndex !== undefined
      ? hoveredIndex
      : selectedIndex >= 0
        ? selectedIndex
        : null;

  if (focusIndex !== null) {
    if (index === focusIndex) return 1;
    if (selectedIndex >= 0 && index === selectedIndex) return 0.92;
    return inPeriod ? dimmedInPeriod : dimmedOutPeriod;
  }
  return inPeriod ? restInPeriod : restOutPeriod;
}
