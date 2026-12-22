# Third-Party Attribution: Collections & Performance Charts

Glen's interactive rent, vacancy, and host payment breakdown charts (`frontend/CollectionsCharts.jsx` and `frontend/collectionsChart.js`) adapt Recharts component patterns from **EvilCharts**.

## Upstream Source

- **Repository:** `https://github.com/legions-developer/evilcharts`
- **Pinned commit:** `4c2dd7c9bae780703244265c9a4b509d40c055ad`
- **Files inspected and adapted:**
  - `src/registry/charts/recharts-bar-chart.tsx` (horizontal stacked `BarChart` layout, `stackId` segment stacking, `CustomBar` full-area hit target, `getBarOpacity` hover/selection dimming, and clickable `selectedDataKey` toggle pattern)
  - `src/registry/charts/recharts-composed-chart.tsx` (composed bar + line/area chart coordination, `enableHoverHighlight` + clickable index/series selection, SVG linear gradient defs, active dot emphasis)
  - `src/registry/examples/recharts/ex-hover-highlight-composed-chart.tsx`
  - `src/registry/examples/recharts/ex-stacked-type-bar-chart.tsx`

## Adaptations for Glen

- Removed `framer-motion`, Tailwind CSS, and shadcn/Radix UI wrapper dependencies so zero new npm packages or remote runtime assets are introduced.
- Styled to match Glen's warm ivory, sage green (`#627251`), terracotta (`#ab4826`), ochre (`#c88a3b`), and warm stone (`#8f8476`) palette with tabular numbers and `.chartTip` tooltips (`frontend/owner.css`, `frontend/performance.css`).
- Added CSS opacity transitions that honor `prefers-reduced-motion`, keyboard-accessible segment filter buttons paired with the Recharts horizontal stacked bar, and `connectNulls={false}` gap handling so untracked historical months (`unit_days === 0`) remain distinct from `$0` / `0%`.

## MIT License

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
