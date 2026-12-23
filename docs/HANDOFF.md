# Glen engineering handoff

## Current state

The feature branch contains the MVP. Its source and the deployment are separate. Check `git status -sb`, `git log -5 --oneline` and `git ls-remote origin refs/heads/feat/glen-property-mvp` when resuming. See [CHANGELOG](../CHANGELOG.md), [backlog](BACKLOG.md), [operations](../DOCKER.md) and [strategy](vision/README.md). Main is older until the feature branch is merged.

The private pilot is a nine-unit apartment scenario with synthetic residents and finances. Its owner-specific fixture and correspondence stay outside Git. Use the generic synthetic fixture described in DOCKER.md on a fresh database. Do not infer the pilot's actual occupancy, rent, acquisition basis or debt from either demo. AppFolio remains the official system until parallel close succeeds.

## Renter web Home

In a separate synthetic demo, use `/?demo=renter` while signed out or Settings → Open renter demo. Renter accounts with a lease land on Home; accounts without one start under Home hunting. Check the selected lease, resident-only due balance, next posted bill, payment detail or receipt, request form, documents and account switching at desktop and phone widths. Home never creates a charge. Demo autopay previews a schedule only; it is not authorization, a bank debit or a background payment job. See the payment gates below for real recurring payments.

## Neighbors

Apply `020_neighbors.sql` after migration 019. On a disposable synthetic demo only, optionally run `backend/scripts/demo_neighbors.sql` after `demo.sql`. Renter → Neighbors opens an independent room per building for current leases only. Standalone homes and applicants have no room. Members can read the last 80 posts, including posts from before move-in. Every read and write checks the current lease; host ownership does not confer chat access. Separate from Messages, exports and notifications.

Aliases are random per account and building, not full anonymity. The database retains the account mapping for moderation. Reports enter `neighbor_reports` for manual operator review; there is no automatic enforcement or owner dashboard. Authors can clear their post text. Before a public launch, assign a moderator, define retention and test the report queue. The shared renter demo account is public; never use real content there.

## Payment decisions

Read [Rent collection and Glen revenue](Rent%20payments.md) and the [pilot gates](MVP%20Spec.md) before changing checkout or settlement. ACH comes first. Additional methods must preserve USD reconciliation. Provider candidates and hypothetical margins are proposals. No new processing or fees were enabled by this specification.

Apply migration 018. Outside demo, set GLEN_CONNECT_TEST_KEY (Stripe Connect test secret only) and PUBLIC_URL (HTTPS origin). In Properties open a complex, then Units or Rent roll → Rent deposits. Use test details only. GET /api/rent-bank?complex=UUID refreshes masked status; POST creates or resumes hosted onboarding. Returning does not prove readiness. For one-time ACH sandbox routing, apply migration 019 and follow [the test runbook](Rent%20payments.md#one-time-ach-sandbox).

## Owner overview and listing age

The Overview reads posted cash legs of the owner journal, not scheduled debt or unpaid bills. Its header replaces the separate month picker and cash-card selector with a shared reporting-period control offering `Month` (current business month by default, abbreviated month label for historical selections with a picker), `YTD`, and `12 months` through the current business month. All three equal KPI cards share the active period: posted `Cash flow` (net of operating expenses and posted mortgage principal `2300` + interest `6000`, linking to `Books` with hover/focus chart highlighting), net `Occupancy` (`occupied / observed unit-days` from monthly performance), and `Rent collected` (due dates strictly past versus outstanding resident and agency pending unpaid balances, drilling to matching rent records), followed by the period-scoped stacked cash flow chart (`Cash flow`, `Expenses`, and conditional posted `Debt service`; `frontend/Owner.jsx`, `frontend/CashflowStackChart.jsx`, `frontend/cashflowStack.js`) paired with the `Needs attention` action-items queue above the compact property directory (`frontend/Overview.jsx`). `Insights` (`frontend/Performance.jsx`) omits the `Calculation basis` disclosure. Host `Payments` omits payment breakdown pills (`frontend/Payments.jsx`, `frontend/payments.css`), desktop views use updated typography and contrast tokens (`frontend/earth.css`, `frontend/style.css`), `frontend/displayUnitName.js` centralizes unit display formatting while keeping raw values and CSV exports intact, and `Valuation` (`frontend/Appraisal.jsx`) selects properties with `PropertyDropdown` (`frontend/PropertyDropdown.jsx`, `frontend/propertyDropdown.js`). See `frontend/owner.js` for the account mapping. Use account 5000 and a repair-linked bill for reporter attribution. `Projections` (`frontend/Projections.jsx`, `frontend/projectionDebt.js`, `frontend/Assistant.jsx`) conditionally includes scheduled fixed-rate debt payments for eligible standalone properties—excluding grouped legacy unit loans in `data.groups`—and surfaces `Scheduled debt` and `Net cash` only when scheduled debt applies; `backend/scripts/demo.sql` seeds two standalone rental homes with fixed-rate loans and trailing 12-month posted principal/interest GL history. Migration 017 tracks continuous Glen availability and external Live status, not actual external publication. `/api/state` returns owner-only `listed_days` and `tracked_days`; existing live runs remain unknown until relisted. Apply 017 before deploying this API.

## Complex workspace

Migration 016 backfills complexes from the existing owner and building pairs. The first unit by label supplies a default address. Multi-address sites retain individual street addresses. The register_complex trigger covers imports and individually assigned apartments. A complex is visible while it has members. Membership still joins on host and building name. Changing a unit’s complex field reassigns it. Do not use this to rename a site.

- POST `/api/complex` accepts building, address, city, state, zip, integer count (1–300), optional units (ordered string labels) and optional rent (decimal string). Omitting labels generates 1 through count. It returns the complex UUID in `complex`. New apartments are off market. Zero rent denotes unset asking rent, contributes no vacancy dollars and prevents publishing. Use rent-roll import first for occupied buildings since it skips existing units.
- GET `/api/state` includes owner complexes and groups with complex_id. Unit IDs remain property_id throughout. GET `/api/performance?month=YYYY-MM&complex=UUID` scopes the full T12 and gaps on the server. Omit complex for the portfolio. Historical attribution follows current membership.
- `frontend/ComplexForm.jsx` handles setup. `Complexes.jsx` and `frontend/portfolioModel.js` render the searchable, filterable property directory directly inside Overview (with no separate `Properties` sidebar tab; `← Back to overview` returns from `/#complex=UUID`) and the complex unit view using a sorted unit map, status/attention filter choices, search, and a unit detail drawer. `MonthPicker` (`frontend/MonthPicker.jsx`, `frontend/monthPickerModel.js`) handles reporting-month stepping and selection. Current residents and occupancy are shown alongside selected-month balances. Unit edits use the existing property action. `Import rent roll` and `Migrate from AppFolio` appear below the Overview property gallery. The rent roll preserves payer splits. The portfolio-wide partner inventory feed is managed under `Listing integrations` in host Settings (`frontend/ListingIntegration.jsx`).
- `frontend/SpendingExplorer.jsx` (`frontend/spending.js`, `frontend/BrushSeriesChart.jsx`, `frontend/DonutBreakdown.jsx`, `frontend/spending.css`, with MIT attributions in `frontend/THIRD_PARTY_LICENSES.md`) powers interactive time-series brush zoom, linked `Property`/`Unit` scope filters, dynamic `GroupByMenu` breakdowns, Repeat vs Single filtering, Spend/Requests toggling, and neutral reporter-vs-rent drilldowns on complex and global host `Maintenance` (account `5000`) and `Expenses` (operating accounts `5xxx`). Accepts initial `Open`/`Resolved` or `YYYY-MM` filters via `ctx.go(page, filter)`.

## Calendar view

- Read-only `Calendar` toggle (`CalendarView.jsx`, `PortfolioCalendar.jsx`, `ArcCalendarGrid.jsx`, `CalendarTimeline.jsx`, `calendarGrid.js`, `calendarData.js`, `calendar.css`, `calendarView.css`) switches supported sections to `Month` or `Agenda` views with inline Month/Year Jump, type filters, nearest-activity jumps, and `ctx.open` handoff (no migration; reads `/api/state`). Ports MIT-licensed uiarc Calendar (fixed 6-week grid, gliding selection disc, directional shifts, ARIA grid keyboard navigation) and beUI Heat Calendar (5-bucket terracotta wash, pointer-gated hover ripple, `HeatActivityLegend`) with zero new runtime dependencies (`THIRD_PARTY_LICENSES.md`).
- Scope & dates: host `Leases` and `Payments`, complex `Rent roll` and `Leasing` tabs, and renter `Leases` and `Payments`. Maps strict ISO `YYYY-MM-DD` UTC dates anchored to `me[0].today` (excluding `9999-12-31`), separates posted receipts from unpaid balances (`CANCELLED` excluded), and enforces host, complex (`data.groups`), and renter isolation.

## Local verification

Use Node 24, Go 1.24.1 or newer, PostgreSQL 15, Poppler, Tesseract English and Chromium. Install frontend dependencies with npm ci. Compose builds the web bundle into the API image. For a native test run use a separate disposable UTC database with migrations 001–017, no demo, private mode off and no live provider credentials. Supply DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, and GLEN_TEST_DSN in the test environment. See README and DOCKER for database setup. Run these from the repository root in separate terminals as appropriate.

```sh
(cd frontend && npm ci && npm run build && node --test *.test.js)
(cd backend && go test -count=1 ./... && go vet ./...)
(cd backend && HTTP_PORT=3002 GRPC_PORT=50052 go run ./cmd/api)
(cd frontend && TEST_URL=http://localhost:3002 CHROMIUM=/usr/bin/chromium npm test)
```

The browser suite creates fictional accounts and records. Expected permission and validation rejections appear in the logs. Check exit status and final assertions. Database tests skip without GLEN_TEST_DSN. A separate private-mode test requires its own database and key. Never point the test suite at the owner's books. No database migration (`001–017`) or deployment was performed; private Sharing and DB-backed write flows (`flow.mjs`) remain unverified.

## Code map

- `backend/cmd/api/main.go` starts the application, checks private deployment settings and schedules rent. `backend/internal/portal/server.go` contains routes and state queries. `actions.go` dispatches transactional mutations. `sessions.go`, `access.go` and `reviews.go` enforce authentication and delegated reporting.
- `backend/internal/portal/onboarding.go` parses address matches, document fields and grouped exports. `imports.go` validates and commits the selected units. `monthly.go` maintains rolling leases. `collections.go`, `bank.go`, `ledger.go` and `bills.go` own financial workflows. Review SQL triggers as well as Go before changing how money posts.
- `frontend/main.jsx` loads state and routes workspaces (`refinement.css`, `listings.css`, `operations.css`, `booksWalk.css`, `choice.css`, `charts.css`, `payments.css`, `calendar.css`, `calendarView.css`, `projections.css`, and `propertyDropdown.css` provide shared and workflow-specific surface polish). `Overview.jsx`, `Owner.jsx`, `CashflowStackChart.jsx`, `ChartTooltip.jsx`, `chartTheme.js`, `MonthPicker.jsx`, `Choice.jsx`, `PropertyDropdown.jsx` (`propertyDropdown.js`), `CalendarView.jsx` (`PortfolioCalendar.jsx`, `ArcCalendarGrid.jsx`, `CalendarTimeline.jsx`, `calendarGrid.js`, `calendarData.js`, attributions in `THIRD_PARTY_LICENSES.md`), `Complexes.jsx` (`portfolioModel.js`), `PeopleViews.jsx` (`peopleViews.js`), `Performance.jsx`, `Projections.jsx` (`projectionDebt.js`), `Appraisal.jsx`, `RentRoll.jsx`, `Payments.jsx`, `Books.jsx` (`booksChart.js`), `Reports.jsx`, and `Reviews.jsx` cover operations and reporting. `Details.jsx` (separated Account/Settings dialogs and host `ListingIntegration.jsx`), `Documents.jsx`, `PropertyStart.jsx`, `ImportRoll.jsx`, and `importRoll.js` cover onboarding, files, and review. Cross-app motion modules (`craftShell.js`/`.css`, `DialogCraft.jsx`/`dialogCraft.js`, `ArchitecturalMotifs.jsx`/`impressions.css`, `controlMotion.js`/`disclosure.css`/`monthPicker.css`, `propertyTransition.js`) live in sibling craft worktrees pending integration. `flow.mjs` exercises real HTTP and browser workflows.
- Backend-first is an ongoing transition. Some column mapping, report aggregation, underwriting, projections and assistant logic still live in JavaScript. Port these behind versioned contracts with parity tests before duplicating them in a mobile client.

## HTTP contracts for another client

Use the same-origin cookie session and X-Glen header set to 1 for requests with bodies. Responses are JSON on success, usually text on errors. Handle expired sessions. Private mode requires MFA, disables legacy password-only APIs and uses 12-hour sessions. Never put provider keys on the client.

| Route | Request and result |
| --- | --- |
| GET /api/config and GET /api/state | Session flags and authorized workspace snapshot. Dates use ISO calendar strings. Read the business date from me[0].today. |
| GET /api/performance?month=YYYY-MM | Owner identity comes from the session. Returns months, t12 and gaps. Monetary outputs are USD. Each gap links to a property_id or payment_id. No cross-owner ID input. |
| POST /api/onboarding | Send kind address with address, or kind document with document as a base64 data URL. Returns draft candidates with source and available fields. Address lookup uses Census. An unverified fallback parses the entered address. Document extraction runs locally without saving the original. |
| POST /api/onboarding with kind appfolio | Send document as a CSV data URL. Returns skipped and groups. Each group has Building, Rows, Fields and CSV. Keep these sensitive results in memory. Inspect mappings and preview one building at a time. |
| POST /api/import-roll | Send request UUID, building, address, city, state, zip, roll. Each row uses unit, rent and vacant or resident, start, end, monthly, firstDue. Additional fields include email, held, prepaid, assistance, authority, beds, baths and arrears. Review frontend/importRoll.js and backend/internal/portal/imports.go for the complete mapping. Writes are atomic per building. Existing units are comparison-only in the UI. |
| POST /api/grant-review and /api/revoke-review, GET /api/review?id=UUID | Private access only. Grants use email, current password, building, sorted units and a first-of-month cutoff date. Revoke by id. Read-only reports return scoped groups and journal lines without free-text notes. |

## Financial definitions

Migration 015 calculates the 12 calendar months ending with the selected month. Current-month vacancy stops at the business date. Each unit enters coverage at its creation or first recorded lease start, whichever came earlier. T12 vacancy is vacant unit-days divided by tracked unit-days. A missing denominator yields null. Earlier histories and periods missing lease records can distort vacancy. Each unit-month uses current asking rent times vacant days divided by calendar days, capped at the positive difference between asking and billed rent. This is a model, not a historical market appraisal.

Potential equals scheduled rent plus estimated vacancy loss. Scheduled rent consists of receipts allocated to the due month, imported prepayments, resident balances and authority balances including pending checks. Collections update when old charges are paid. Cash flow is grouped by posting date. Historical figures are current views of past obligations, not frozen snapshots. Missing schedules are counted separately. Deposits are excluded. Keep these distinctions in any future client.

## Next checkpoint

Use a redacted AppFolio export to validate column variants, original due dates, separate assistance, credit allocation and historical coverage against the source. Reconcile an entire month in shadow mode with one collection system. Continue with [the launch backlog](BACKLOG.md). No live banking or real tenant cutover has been performed.
