# Outlook Charts Third-Party Attribution

The interactive Property Value & Equity timeline and Valuation Cap-Rate Sensitivity charts in `frontend/OutlookCharts.jsx`, `frontend/outlook.js`, and `frontend/investment.css` adapt MIT-licensed interaction and charting patterns from the following upstream component libraries. No new runtime dependencies were added.

## 1. kuratlielia/uiarc

- **Repository:** https://github.com/kuratlielia/uiarc
- **Pinned revision:** `869eddfb43d9ceb2f51a32478e909944ad494e8b`
- **Inspected source paths:**
  - `registry/components/line-chart/line-chart.tsx`
  - `registry/components/line-chart/line-chart.module.css`
- **Adaptations in Glen:**
  - Adapted the focusable `role="slider"` chart plot scrubbing pattern (`aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`), keyboard navigation (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `PageUp`, `PageDown`, `Home`, `End`, `Escape`) in `stepIndex` (`frontend/outlook.js`), and touch/pointer capture (`setPointerCapture` + horizontal ratio clamping) in `frontend/OutlookCharts.jsx`.
  - Adapted the `aria-pressed` legend series toggle buttons and solid/dashed line swatch CSS (`outlookLegend`, `outlookToggle`, `outlookSwatch`) in `frontend/investment.css`.
  - Removed the upstream `motion/react` dependency and custom SVG path renderer in favor of Glen's existing `recharts` dependency, CSS transitions with `prefers-reduced-motion: reduce`, and Glen's warm earthy color palette.

### Full MIT License Text (`kuratlielia/uiarc`)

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

## 2. legions-developer/evilcharts

- **Repository:** https://github.com/legions-developer/evilcharts
- **Pinned revision:** `4c2dd7c9bae780703244265c9a4b509d40c055ad`
- **Inspected source paths:**
  - `src/registry/charts/recharts-area-chart.tsx`
  - `src/registry/examples/recharts/ex-dashed-stroke-area-chart.tsx`
  - `src/registry/examples/recharts/ex-gradient-area-variant-area-chart.tsx`
- **Adaptations in Glen:**
  - Adapted the Recharts `<AreaChart>` / `<Area>` composition using scoped SVG `<defs>` vertical `<linearGradient>` fills, dashed-stroke comparison series (`strokeDasharray` for Debt), and focused active marker dots (`<ReferenceDot>`) in `frontend/OutlookCharts.jsx`.
  - Replaced upstream Tailwind/shadcn wrapper abstractions and bright neon color palettes with Glen's existing CSS classes (`frontend/investment.css`) and warm terracotta/sage/stone palette.

### Full MIT License Text (`legions-developer/evilcharts`)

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
