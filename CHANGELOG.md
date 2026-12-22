# Glen change log

Newest first. Each entry describes shipped source, not live deployment. See Git history for per-file changes.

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
