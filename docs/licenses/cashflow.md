# Cash flow stacked chart third-party attribution

## Upstream source

- **Project:** EvilCharts (`https://github.com/legions-developer/evilcharts`)
- **Pinned commit:** `4c2dd7c9bae780703244265c9a4b509d40c055ad`
- **Upstream path:** `src/registry/charts/recharts-bar-chart.tsx`
- **Local files adapted:** `frontend/CashflowStackChart.jsx`, `frontend/cashflowStack.css`

## Adaptations made locally

- Adapted the Recharts `CustomBar` / `Rectangle` shape pattern (full-height transparent hit target behind each painted bar, subtle inter-segment gap, and coordinated hover-highlight opacity via `getBarOpacity` → `getSegmentOpacity`) to plain JavaScript/React without adding `motion/react` or any new npm dependencies.
- Extended the custom bar shape for Recharts `stackOffset="sign"` negative geometry normalization (`height < 0` handling for operating losses and expense reversals) and combined it with a `ComposedChart` true-revenue tick marker for mixed-sign months.
- Adapted the clickable legend pattern (`isClickable`) into multi-series accessible toggle pills with a last-visible guard, one-click reset, keyboard month navigation, and dismissible month drilldown actions (`Maintenance`, `Expenses`, `Books`).
- Styled with Glen's existing warm paper/terracotta/sage/clay/sand palette and tabular-nums typography.

## Full MIT License

```text
MIT License

Copyright (c) 2026 Gurbinder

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
