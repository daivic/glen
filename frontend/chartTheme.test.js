import test from "node:test";
import assert from "node:assert/strict";
import {
  CHART_PALETTE,
  barFocusOpacity,
  chartAnimationProps,
  chartAxisTick,
  chartGridProps,
  chartTooltipProps,
  resolveTooltipIndex,
} from "./chartTheme.js";

test("chartTooltipProps suppresses floating tooltip on touch or when disabled", () => {
  const touchProps = chartTooltipProps({ allowHover: false });
  assert.equal(touchProps.active, false);
  assert.equal(touchProps.cursor, false);
  assert.equal(touchProps.wrapperStyle.display, "none");
  assert.equal(touchProps.wrapperStyle.pointerEvents, "none");

  const pinnedProps = chartTooltipProps({ allowHover: true, disabled: true });
  assert.equal(pinnedProps.active, false);
  assert.equal(pinnedProps.cursor, false);
  assert.equal(pinnedProps.wrapperStyle.display, "none");

  const desktopProps = chartTooltipProps({ allowHover: true, disabled: false });
  assert.deepEqual(desktopProps.cursor, {
    fill: CHART_PALETTE.cursorFill,
    stroke: "none",
    radius: 7,
  });
  assert.equal(desktopProps.isAnimationActive, false);
  assert.equal(desktopProps.wrapperStyle.pointerEvents, "none");
  assert.equal(desktopProps.wrapperStyle.display, undefined);
});

test("chartAnimationProps respects reduced motion preference", () => {
  const normal = chartAnimationProps(false, 340);
  assert.equal(normal.isAnimationActive, true);
  assert.equal(normal.animationDuration, 340);
  assert.equal(normal.animationEasing, "ease-out");

  const reduced = chartAnimationProps(true, 340);
  assert.equal(reduced.isAnimationActive, false);
  assert.equal(reduced.animationDuration, 0);
});

test("chartGridProps and chartAxisTick use quiet warm tokens", () => {
  const grid = chartGridProps();
  assert.equal(grid.vertical, false);
  assert.equal(grid.stroke, CHART_PALETTE.gridStroke);
  assert.equal(grid.strokeDasharray, CHART_PALETTE.gridDash);

  assert.equal(chartAxisTick(true).fontSize, 11);
  assert.equal(chartAxisTick(false).fontSize, 11.5);
  assert.equal(chartAxisTick(false).fill, CHART_PALETTE.axisTick);
});

test("barFocusOpacity highlights focused and selected bars while dimming peers", () => {
  assert.equal(barFocusOpacity({ index: 2, hoveredIndex: 2 }), 1);
  assert.equal(barFocusOpacity({ index: 1, hoveredIndex: 2 }), 0.42);
  assert.equal(
    barFocusOpacity({ index: 1, hoveredIndex: 2, inPeriod: false }),
    0.18,
  );
  assert.equal(
    barFocusOpacity({ index: 3, hoveredIndex: 2, selectedIndex: 3 }),
    0.92,
  );
  assert.equal(
    barFocusOpacity({ index: 0, hoveredIndex: null, selectedIndex: -1 }),
    0.94,
  );
  assert.equal(
    barFocusOpacity({
      index: 0,
      hoveredIndex: null,
      selectedIndex: -1,
      inPeriod: false,
    }),
    0.28,
  );
});

test("resolveTooltipIndex handles Recharts numeric and string indices safely", () => {
  assert.equal(resolveTooltipIndex({ activeTooltipIndex: 3 }), 3);
  assert.equal(resolveTooltipIndex({ activeTooltipIndex: "5" }), 5);
  assert.equal(resolveTooltipIndex({ activeTooltipIndex: 0 }), 0);
  assert.equal(resolveTooltipIndex({ activeTooltipIndex: null }), null);
  assert.equal(resolveTooltipIndex({ activeTooltipIndex: "" }), null);
  assert.equal(resolveTooltipIndex({ activeTooltipIndex: -1 }), null);
  assert.equal(resolveTooltipIndex(null), null);
});
