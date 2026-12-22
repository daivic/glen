# Glen change log

Newest first. Each entry describes shipped source, not live deployment. See Git history for per-file changes.

## Copy and wordmark polish

- Removed the Books cash-flow disclaimer paragraph from the Overview breakdown disclosure (`frontend/Owner.jsx`) while keeping missing-loan data, empty states, Review books, and accessible chart labels; removed the "Posted Books cash entries only." suffix and shortened missing-loan wording in Ask Glen cash-flow replies (`frontend/owner.js`) with regression assertions in `frontend/owner.test.js`.
- Trimmed repetitive boilerplate and footer disclaimers across `frontend/Projections.jsx`, `frontend/Investment.jsx`, `frontend/Listings.jsx`, `frontend/Reports.jsx`, `frontend/Performance.jsx`, `frontend/Appraisal.jsx`, and `frontend/Assistant.jsx` while preserving calculation assumptions (before-debt basis, rent tradeoff break-even, non-certified appraisal, and on-demand methodology) and action/financial-safety warnings.
- Updated the terracotta shadow-only Glen wordmark (`frontend/owner.css`) to left-align (`justify-content: flex-start`) with sidebar navigation icons (17px aside + 15px inner padding) and shifted its fill from peach to warm charcoal gray (`#393535`) with subtle feathering on desktop and mobile while keeping terracotta on light auth/empty surfaces. Verified `npm run build`, 36/36 JS unit tests (`node --test *.test.js`), and 72/72 desktop + mobile Playwright QA checks (0 warnings, 0 failures).

## Owner workspace redesign

- Unified the top header into a single full-width "Search or ask Glen" trigger (Cmd/Ctrl K and click) with Ask Glen as the first actionable result—carrying typed questions directly into the assistant while preserving search, keyboard navigation, renter, and mobile support. Moved Account next to Settings in the bottom-left sidebar and placed Notifications with an unread badge directly under Messages while preserving seen tracking and restoring a separate lease-expiry reminder indicator dot when no notices are unread.
- Centered the shadow-only knock-out Glen wordmark (~124px wide with a locked `1532 / 687` aspect ratio) inside the 82px sidebar header with breathing room so navigation sits higher on desktop and mobile drawer, using a warm muted peach/terracotta shadow (~50% ivory blended with terracotta) and subtle feathered softbody edges on terracotta while keeping terracotta on light surfaces and preserving auth and mobile header dimensions. Tightened sidebar vertical spacing up to 960px height and made `aside > nav` scroll independently so the Account/Settings footer stays visible on 1440×900 desktop, 390×844 mobile drawer, and shorter screens.
- Redesigned Overview cash flow with a clear headline figure, a label-only metric segmented control placed directly above the headline number (removing duplicate title and pill amounts), explicit "No loan payments recorded" framing when no loan payments are posted to Books, and evenly spaced mobile chart ticks.
- Focused Listings by default on open/unbooked units and live-ad exceptions with a one-click toggle to see all units, scoped external live-ad counts to the active complex, led cards with unit image and price/status, and tucked secondary listing text/edit actions behind a disclosure while preserving Track ad, rent comparison, and migration 017 listing age.
- Reorganized Valuation in order from estimated value to core inputs, moving comparable sales, annual income math, rent roll, and methodology prose under disclosures with discoverable save actions. Trimmed scattered small explanatory prose across Overview, Listings, Valuation, and Projections.
- Added unit tests for mobile chart tick spacing, Listings default queue/alert rules, and migration 017 listing-age SQL transitions (`backend/internal/portal/listing_age_test.go`, using valid `APARTMENT` enum values per migration 001; skipped without `GLEN_TEST_DSN`). Updated and verified `frontend/flow.mjs` selectors for the unified Search/Ask Glen bar, Comparable sales disclosure, and Saved valuation indicator. Verified `go vet ./...`, `go test ./...`, 34/34 JS unit tests (`node --test *.test.js`), and `npm run build` (`vite build`).
- Simplified Overview, Valuation, and Projections copy and chrome: removed the footer row ("Last 12 months" / duplicate Projections link) below the Cash flow chart and dropped repeated date/debt text under the headline while keeping explicit empty-state copy, breakdown details, and an accessible chart label; removed redundant sub-captions from Today rows and condensed Unpaid rent into a single clickable row labeled by report month; removed the isolated "Income approach"/date caption and repeated totals from collapsed Valuation summaries; and collapsed Projections header captions into a single date and basis line ("Scheduled unpaid rent" vs "Before debt").
- Completed a cohesive component design pass across Overview, Projections, Valuation, Listings, Search, Settings, and Notifications: extracted a shared `AnalyticsChart` and `MetricTabs` module (`frontend/Analytics.jsx`) with active-underlined metric tabs, a quiet period select on Overview, tabular-nums headlines, rounded bars with hover-muted siblings, custom compact tooltips, and `$0`-safe currency ticks (`formatAxisCurrency`); unified progressive disclosures through a reusable `<Disclosure>` component (`frontend/common.jsx`) with right-side rotating Lucide chevrons and consistent spacing; upgraded Search into a focused command palette with a non-clipping placeholder, ARIA combobox/listbox semantics, auto-scrolling keyboard selection, and matching grouped dialog rows for Settings and Notifications; added restrained `140–180ms` transitions with `prefers-reduced-motion` support; added deterministic scoped host cash-flow answers (`cashFlowAnswer` in `frontend/owner.js` wired into `frontend/Assistant.jsx` before valuation/bills/equity) covering recorded NOI, revenue, and after-debt cash across YTD, T12, this month, and last month with renter isolation and unit tests; and removed generic "Demo workspace · Use fictional details only", login "Preview workspace", and Settings demo boilerplate disclaimers while keeping real scenario assumptions and payment/upload safeguards intact. Verified `npm run build`, 36/36 JS unit tests, and 66/66 desktop + mobile Playwright QA checks (0 warnings, 0 failures, 0 console/page/network errors).


## Complex-first management

- Added migration 016, stable complex identifiers, existing-unit backfill, import and assignment registration, authenticated complex creation and complex-scoped performance. Created units stay off market, with an optional asking rent. Added count and label validation, duplicate checks and transaction rollback.
- Made Add property default to a complex with address and memorandum prefill, automatic numbering or custom labels and a single-unit alternative. Kept the AppFolio shortcut under Properties and setup. Added an address-prefilled Add unit form and synchronized generated names and address suffixes when renumbering.
- Replaced the overview unit dump and prominent vacancy chart with a property directory. Kept portfolio cash flow, attention items and collections versus potential. Added a reloadable property workspace, status filtering, unit and resident search, per-unit edits, lease and payment links, resident versus agency balances and pending checks.
- Scoped rent roll, leases, applications, listings, maintenance, expenses, file uploads and monthly/T12 insights to the selected complex. Linked valuation, blocked estimates with missing rent, flagged partial potential and kept inventory feed controls global. Added responsive styles and updated setup, handoff, product guidance and backlog.
- Verified fresh and upgraded databases, scoped versus portfolio totals, Go tests and vet, frontend build, 29 JS tests, Chromium workflow including duplicates, isolation, renumbering, reload and search, plus desktop and mobile demo checks. Existing rent-roll imports still skip matching units. Current membership determines historical scope.

## Portfolio performance, onboarding and migration

- Added migration 015 and an owner-scoped monthly and T12 API with vacancy weighted by tracked days, estimated vacancy loss, potential rent, prepaid rent, due-month collections and missing schedule counts.
- Added interactive vacancy and potential versus collected charts, month drilldown, current occupancy label, T12 CSV, resident and agency amounts, pending check amounts and clickable payment and vacancy rows. Kept posting-date cash flow separate.
- Fixed calendar labels, initial empty data handling, rent-only navigation and the mobile action layout. Added a first-property view and a shortcut for incoming financial reviews.
- Added address search using U.S. Census results and a labeled local fallback. Added upload previews for searchable PDF, photo and text with unit count, asking price, NOI and basic rental fields. Prefilled units default off market. An offering price never becomes a purchase price automatically.
- Added server-side AppFolio CSV grouping and summary removal. Added vacancy market-rent fallback, property selection, per-row corrections, memo count warning, balance-column warning and review confirmation reset. Import still uses one transaction per building.
- Added calendar, document, Census format, grouped CSV and vacancy tests. Expanded browser coverage for T12 export, prefill, multi-property selection and row edits. Aligned browser test dates to UTC. Checked desktop and mobile layouts and a live Census lookup.
- Added AGENTS.md, the handoff and the prioritized backlog. Updated operating instructions to cover migrations through 015.

## Accountant review
- Added migration 014, MFA-only building grants, exact unit selection, cutoff month, expiry, owner password confirmation and audit entries.
- Added Books sharing and revocation, read-only reports and CSV, redacted memos and current bank match indicators. Suspension revokes grants.
- Exercised owner and reviewer browsers against an isolated database with two buildings and two periods.

## Earlier MVP work
- 0ee3f81 Add restricted enrollment and authenticator verification for private Glen installations
- d11ddf5 Allocate imported prepaid rent to resident shares without duplicating cash receipts
- 091a4db Carry forward split unpaid rent at import and age open resident and agency balances
- 294aaae Schedule rolling monthly rent, carry assistance forward and protect paid installments at move-out
- 99f0a3f Review and import occupied apartments, compare rent rolls and securely connect offline leases
- 9590853 Track vendor bills from invoice review through partial payments and bank matching
- 417228d Post balanced journal entries, account for deposit refunds and lock reviewed periods
- 7a1d026 Show monthly rent roll by unit, resident and agency with private demo assumptions
- e4502bc Track resident and housing authority shares, clear individual checks and reconcile monthly bank statements
- c80a5ad docs: define Glen’s vision, operational pilot and path to autonomous management
- c00e415 Model apartment complexes, estimate values from NOI and local sales, and manage listing channels
- 010ab0f Add private property acquisitions, public sale lookup, mortgage estimates and equity tracking
- 2d2f73b Give Glen a continuous terracotta frame and a transparent shadow-only wordmark
- 10ff7a6 feat: redesign Glen and add private sessions, document parsing, local AI, live chat and forecasts
- 2a09150 feat: deliver Glen host and renter web workflows with PostgreSQL and Stripe Checkout
