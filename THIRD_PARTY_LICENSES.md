# Third-Party Licenses & Attribution

This file documents open-source third-party components whose code and interaction patterns were ported into Glen's calendar experience. Zero new runtime npm dependencies were added; ported logic is implemented in React JSX, pure JavaScript helpers, scoped CSS, and existing `lucide-react` icons.

---

## 1. uiarc Calendar

- **Source registry:** `https://uiarc.dev/r/calendar.json`
- **Repository:** `https://github.com/kuratlielia/uiarc`
- **License URL:** `https://raw.githubusercontent.com/kuratlielia/uiarc/main/LICENSE`
- **Upstream files inspected and ported:**
  - `registry/components/calendar/calendar.tsx`
  - `registry/components/calendar/calendar.module.css`
  - `lib/use-today.ts`
- **Glen files incorporating ported code:**
  - `frontend/ArcCalendarGrid.jsx`
  - `frontend/calendarGrid.js` (`buildFixedMonthGrid`, `gridCellIndex`, `computeSelectionHandoff`, `computeMonthDirection`, `buildYearMonths`)
  - `frontend/PortfolioCalendar.jsx`
  - `frontend/calendar.css`
- **Ported behaviors & adaptations:**
  - Fixed 6-week (42-cell) month viewport (`makeWeeks` -> `buildFixedMonthGrid`) so the grid maintains constant height with zero vertical jump across month changes.
  - Coordinate-based gliding `SelectionDisc` (`cellOf` -> `gridCellIndex`, positioned via `(col, row)` CSS transform) that glides smoothly between dates in the active month and retargets mid-flight on rapid picks.
  - Euclidean distance color-handoff delay (`numberDelay` -> `computeSelectionHandoff`, `--number-delay`) so day numerals invert contrast as the selection disc passes over them.
  - Chronological month transition direction (`computeMonthDirection`) driving directional pane transitions across arrow navigation, Today, keyboard rollover, empty-month jumps, and the inline Arc Month/Year Jump grid.
  - Roving `tabIndex` and full keyboard navigation (`ArrowLeft/Right/Up/Down`, `Home`, `End`, `PageUp`/`PageDown` with `Shift` for year jumps), plus `prefers-reduced-motion` compliance.
  - Replaced `motion/react` and `@hugeicons/react` with pure CSS transitions/keyframes and existing `lucide-react` icons; added an inline Month/Year Jump panel inside the Arc viewport without native `<select>` dropdowns.

### MIT License (uiarc)

```text
MIT License

Copyright (c) 2026 Elia Kuratli

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. beUI Heat Calendar

- **Source registry:** `https://beui.dev/r/heat-calendar.json`
- **Repository:** `https://github.com/starc007/ui-components`
- **License URL:** `https://raw.githubusercontent.com/starc007/ui-components/main/LICENSE`
- **Upstream files inspected and ported:**
  - `components/charts/heat-calendar/context.ts`
  - `components/charts/heat-calendar/grid.tsx`
  - `components/charts/heat-calendar/legend.tsx`
  - `components/charts/heat-calendar/utils.ts`
  - `components/charts/heat-calendar/types.ts`
  - `lib/hooks/use-hover-capable.ts`
- **Glen files incorporating ported code:**
  - `frontend/ArcCalendarGrid.jsx` (heat-wash day cells, pointer-gated neighbor hover ripple, interactive `HeatActivityLegend` intensity filter)
  - `frontend/calendarGrid.js` (`HEAT_STEPS`, `HEAT_WASH_STEPS`, `HEAT_LIFT`, `heatLevel`, `heatBucket`, `heatFill`, `chebyshevCellDistance`)
  - `frontend/calendar.css`
- **Ported behaviors & adaptations:**
  - Five-bucket single-hue intensity scale (`STEPS = [0, 24, 46, 70, 94]` -> `HEAT_STEPS` and subtle warm wash `HEAT_WASH_STEPS`) computed via `color-mix(in srgb, ...)` so activity magnitude reads cleanly in one terracotta hue without visual clutter.
  - Pointer-capability gating (`matchMedia('(hover: hover)')`) for subtle Chebyshev-distance neighbor hover ripple (`chebyshevCellDistance`, `HEAT_LIFT`), disabled on touch devices and under `prefers-reduced-motion`.
  - Interactive `HeatActivityLegend` (`Less` -> 5 intensity swatches -> `More`) where hovering, focusing, or clicking a bucket highlights days at that intensity level and dims non-matching days (`opacity: 0.28`), with `Escape` or re-click to clear.
  - Removed `motion/react`, `@floating-ui/dom`, `clsx`, and Tailwind CSS runtime dependencies in favor of React state, pure CSS transitions, and Glen's scoped stylesheet.

### MIT License (beUI)

```text
MIT License

Copyright (c) 2026 Saurabh Chauhan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
