# Glen

Glen helps independent owners and residents manage the rental lifecycle, from application and lease through rent, maintenance and renewal. The current mobile-friendly web app uses React, Go and PostgreSQL. Each listing represents one independently rentable home, apartment or room. Apartments can be grouped into complexes. Amounts are in USD.

[Engineering handoff](docs/HANDOFF.md) · [Change log](CHANGELOG.md) · [Requested features](docs/BACKLOG.md)

## New owner workflow

1. On an empty desktop Overview, choose **Upload property docs for auto parsing** to parse one searchable PDF, JPG, PNG or TXT file (up to 8 MB; TXT up to 500,000 bytes, images up to 20 MP, first 50 PDF pages) locally and open an editable, unsaved **Add property** draft directly (verify street, unit count, area and monthly rent; asking price and NOI are review-only; originals are not retained), or choose **or add manually** below it to open **Add property** (where rent roll and AppFolio imports also live). The **Add property** address field suggests saved addresses and, when [address suggestions](DOCKER.md#address-suggestions) are enabled (`GLEN_PHOTON_URL`, or public Photon only on non-private `GLEN_DEMO=1`; disabled otherwise, with public Photon blocked outside demo), sends typed text for up to 5 U.S. candidates (© OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)). Picking a candidate prefills editable, unsaved fields (check omitted fields such as ZIP); pressing Enter with no highlighted candidate runs an explicit U.S. Census lookup. Confirm any unverified fallback, and use **Purchase & loan** for available sale records.
2. In **Add property**, enter a name, address and unit count (numbered defaults or comma-separated labels; new units start off market), choose **Single unit or home** for an individual listing, or import occupied inventory via **Import rent roll** or **Migrate from AppFolio**. Export the AppFolio Rent Roll as CSV with a Unit column and a Property column or property section headings. Select one building, verify its address and column mappings, check vacancy rents, edit individual rows and review the totals before confirming. Reopen the CSV to process another building. Existing units are skipped. Confirm historical balances separately. Only the explicitly confirmed unit import writes records.
3. Open a complex from Overview or Properties. Use **Units** to edit each apartment and **Rent roll** to inspect outstanding amounts by payer. In **Insights** use **Trailing 12 months** to switch between vacancy and rent. Select a month on the chart or in Rent breakdown. Open a row to inspect a resident balance, pending authority share or vacant unit. **Export T12** downloads monthly values and weighted totals. Current occupancy and vacancy over time answer different questions. See [calculation definitions and limitations](docs/HANDOFF.md#financial-definitions).

## Product direction

[Vision and strategy](docs/vision/README.md) · [Product requirements](docs/GLEN%20PRD.md) · [Roadmap](docs/Glen%20Roadmap.md) · [Pilot criteria](docs/MVP%20Spec.md)

The next milestone is running an occupied apartment complex for a full rent cycle while keeping setup simple for a single room. Long term, Glen aims to handle routine property management under owner-defined authority, help owners make real estate investment decisions and support trusted relationships between renters and landlords. Autonomous vendor calls, collective complaints and delegated subletting are future capabilities. The rest of this guide describes the current application.

## Start locally

Install Docker with Compose v2 and run the following from the repository root.

```sh
docker compose up --build -d
```

For a restricted pilot, follow [private access setup](DOCKER.md#private-access) before starting the service. The default development configuration allows open registration.

Open [Glen](http://localhost:3000). A new database starts empty. Register as a host and add a property. Generate a single-use password recovery code under Settings and store it privately. You can switch between host and renter views in the account menu. Use two separate browser profiles for two different people.

If you have a database from an earlier version, apply the missing migrations first. See [installation, configuration and backup](DOCKER.md).

## Try the rental workflow

1. Add a property with rent, address, amenities and photos. Select **List for rent** to show it to renters. Open the property to edit it or copy the listing link. Keep occupied homes and historical records off the market.
2. A renter opens the link, registers, sends inquiries and applies. The host reviews the application, then approves or rejects it. For an existing tenant, leave the property unlisted and use **Tenants → Invite tenant**. Send the private link directly. The first account to accept it joins as an approved applicant. The link expires after seven days. Creating another link invalidates the old one.
3. Verify the applicant's identity before entering lease terms. In **Applications**, select an approved renter and set dates, monthly rent and deposit. This creates a lease, unlists the property and closes other pending applications. A renewal can start after the old lease ends. Overlapping dates are rejected.
4. Under **Leases**, review the payment schedule, print an agreement draft or upload a signed PDF. Only the lease participants can retrieve it. The draft needs local legal review and any required disclosures. Glen does not collect signatures.
5. **Payments** tracks installment balances and partial receipts. Rent starts on the first lease day and repeats monthly through the inclusive end date. A positive deposit is due at move-in. The host can record cash, checks or transfers already received. Stripe Checkout is optional. The dashboard counts rent by receipt date, excludes deposits from revenue and shows unpaid rent by due month. Occupancy and repair counts reflect current status. Export filtered payments and expenses to CSV.
6. Renters with active leases can report repairs. Hosts can update status, message the tenant and log expenses. Notices include lease expirations within 30 days. Open **Messages** for a property conversation with live delivery and read receipts. There is a 15-second refresh fallback while the app is visible.

## Importing an occupied building

Choose **Tenants → Import rent roll**. Use a flat CSV per street address with one unit per row. Download the example and review column mappings for exports from AppFolio or other managers. Remove report totals, multi-line groups, duplicate residents and subtotals. Each import supports up to 150 new or existing units. Avoid real resident data in demo environments.

- Enter the same building name and unit identifiers used in Glen to compare existing records. Matching ignores case and repeated spaces. Existing units are never modified. Export differences for manual investigation. The comparison uses scheduled assistance in the selected first-due month or the current month, and leaves missing records untouched.
- Use positive monthly rent (asking rent for vacancies). Vacant rows require explicit Vacant status or the resident value Vacant and no tenant data. All new units remain off market. Occupied rows require one resident, the actual start date, a fixed end date or MTM in Lease End and the first full scheduled installment date. A common first due date can fill blanks. The optional balances CSV handles remaining unpaid rent. Historical receipts and general credits are excluded.
- Confirm the amount of security deposit actually held and the monthly housing authority share. A deposit held is carried forward at import with equal cash and liability amounts. Do not add this cash again in opening entries. It is excluded from bank matching. No payment is initiated. A single invalid new record rolls back the entire import. There is no bulk undo after confirmation.
- Imported leases use offline identities. From an offline lease, choose **Invite resident**, then copy the single-use link for the intended resident. After acceptance, verify their identity independently. In Applications choose **Connect existing lease** and confirm the account email. An imported email, if present, must match. This grants access to the existing lease, payments and PDF. No email is sent automatically.
- Verify rent totals, deposit balances and the first charge for each unit before switching rent collection. Keep the original ledger and documents for historical reporting.

## Prepaid rent at conversion

Use the optional **Prepaid Rent** column only for cleared rent already recorded in the previous cash-basis books and designated for upcoming installments. The first full rent date must include the first installment covered by the credit. Do not also advance the start date past prepaid months. Generic balance columns are ignored unless manually mapped. Never include deposits, concessions, unapplied funds, pending payments or housing assistance here.

Review the allocation before confirming. Glen applies the credit in date order against resident shares on the regular schedule. It preserves earlier arrears separately and rejects excess credit beyond available installments. For example, $1,500.50 covers $1,300 in January and $200.50 in February. With a $1,300 monthly resident share, February has $1,099.50 remaining.

The rent roll and payment export show prepayments separately from cash. No new income, bank item or opening journal is posted for prepaid rent. Reconcile opening cash and any applicable liabilities separately with your accountant. Credited installments block split changes and move-outs that would cancel them. Resolve any needed refund or reassignment before migration. The import cannot be undone in the UI.

## Unpaid rent at conversion

Under **Tenants → Import rent roll → Bring forward unpaid rent**, download the balances template. Supply one line per new occupied unit and month with the same unit and resident name as the rent roll. Keep the column order. Use the original due date within the tenancy through today, before the first full month that Glen schedules. Enter both remaining shares, including zeroes, and name the authority for any agency balance. The combined balance must be positive and no higher than current monthly rent. Up to 1,000 prior balances can accompany a batch.

Validate each share against the old ledger before confirming. Exclude prior receipts, fees, credits, payments in transit and disputed amounts pending review. The import creates open rent charges only. It does not post income, reconstruct past collections or initiate a payment. Search **Payments** for “Prior rent” across all dates to verify the imported balances. Confirm each month before inviting residents. Do not collect in two systems.

Hosts can select **Payments → Rent aging** to see open rent past its original due date across months. Search narrows both totals and the CSV export. The report uses today's business date and does not apply grace periods or determine eligibility for legal notices. Agency balances include pending checks until clearance. Deposits are excluded.

## Month-to-month rent and move-outs

Choose Month-to-month when creating a lease, or enter MTM in the CSV end column. A blank end date needs review. The server generates rent through the next 24 months on startup and hourly, anchored to the first due date. A charge due on January 31 falls on the last day of February and returns to March 31. These entries schedule obligations only. They never debit a resident.

In **Leases**, record an agreed continuation within a year of fixed expiry. It begins the next day at the existing rent and final scheduled housing share. Verify the subsidy agreement before confirming. There is no automatic conversion. Subsequent share changes applied to future months also update the rolling schedule.

To record an earlier agreed move-out, verify the final day and agreement reference. The action keeps full charges through that day and the original deposit. It cancels untouched later rent and blocks changes if later payments or checks exist. It cannot be undone in the UI. Handle any proration, legal notices, signatures and deposit settlement separately.

## Assisted rent and statement reconciliation

1. In **Payments**, choose an untouched rent charge and expand **Section 8**. Enter the housing authority and monthly share using the award notice. Apply to one month or that month and all later installments of this lease. A payment in progress, existing resident receipt or active check blocks a split change. Use a single month if future installments are already in use.
2. Open the charge and record a check for this tenant. Review the number and amount from the optional image or text PDF scan. Glen processes the file transiently and keeps a SHA-256 duplicate fingerprint. Scans are limited to 8 MB. Image-only PDFs may require manual entry. Never upload checks through general Documents. Owners see the check number and deposit details. Residents see amounts and milestone dates. The resident payment form and Stripe Checkout are capped at the remaining personal balance.
3. Submit the original through your bank’s approved service, such as [Bank of America Remote Deposit Online](https://www.bankofamerica.com/smallbusiness/online-banking/cash-management/remote-deposit/). Record its confirmation, then confirm clearance on the bank posting date. For an exact statement credit at the same bank, **Clear and match check** in Books posts and reconciles the check in one transaction. Only cleared assistance counts as cash received. A return restores the authority balance and records a negative receipt if necessary. Reversing a manual receipt corrects the ledger only. No bank funds move through these controls. Glen has no live Plaid connection.
4. **Books → Cash book** shows monthly receipts, expenses and refundable deposits by unit. **Reconcile** accepts up to 2,000 lines per monthly CSV with Date or Posting Date, Description, signed Amount and optional Transaction ID. Use a consistent account nickname. Without transaction IDs, matching uses date, description, amount and occurrence within a file. Reimport full months and review duplicates, especially identical deposits in overlapping files.
5. Match each line to one or more entries totaling the same amount. Create missing expenses or other income only when appropriate. Enter the statement balances, review outstanding entries and close. Every bank line must be matched and the opening plus net change must equal the ending balance. Adjacent closed statements must agree. A close freezes that statement. Unmatched entries across all accounts remain available for future matching. Reopening requires a reason. Export the cash book and statement for review.

The demo includes assisted units 201 and 301 at The Meridian. Use fictional data only. Confirm the opening balances and run a parallel monthly close before replacing an existing accounting workflow. The statement tool matches bank activity to book entries. It does not independently verify bank balances or perform three-way trust reconciliation.

## Vendor bills

Open **Books → Bills** to maintain vendor contacts and review outstanding amounts. The view covers every open invoice regardless of the cash book month. The aging summary uses the invoice due date. Search by vendor, invoice or unit, filter by status, or export the list. Ask Glen “Which bills are due soon?” to include overdue items and the next seven days.

1. Create a bill in Books, from a maintenance request, or from a private file in Documents. Verify the extracted number, dates and amount. Assign the vendor, unit and expense category. A document linked to a bill is retained even when the bill is voided.
2. Approve the invoice after checking the work. Only unpaid bills may be voided. Record a reason before re-entering a corrected invoice. Active invoice numbers must be unique per vendor.
3. After paying the vendor outside Glen, record a partial or full payment with its bank reference. Each payment creates a single expense on the payment date. Match that expense in Reconcile. If no payment has been recorded, an exact bank withdrawal can instead record and match the approved balance in one transaction. Check the vendor and amount first.
4. Unmatching a bank line leaves its book entry in place. Search existing entries before creating a new expense. Avoid recording the invoice a second time in Expenses.

Open bills are tracked separately from the cash-basis statements. There is no direct vendor payout, separate approver role, paid-bill reversal, automated duplicate detection across unrelated standalone expenses, multi-unit invoice allocation or accrual posting for unpaid invoices.

## Cash-basis reporting

**Books → Reports** provides an income statement, balance sheet, trial balance and general ledger with CSV export. Scope by building or unit. Income and journal periods cover a month, year to date or trailing twelve months. Balance sheet and trial balance amounts accumulate through the selected month. An account’s unposted market value or mortgage estimate does not appear on the balance sheet.

- Cash events produce paired debit and credit entries. Select a category when recording expenses. Legacy expenses without an exact known label fall under other operating expenses. Review classifications during migration.
- Use **New journal entry** for opening balances, balance-sheet movements or noncash adjustments. Entries affect a single unit. Use the source workflows for income, operating expenses and resident deposits. For a combined mortgage payment, debit mortgage payable and credit cash for principal, record interest in Expenses, then match both entries to the bank debit. General ledger allows reversing opening balances and noncash adjustments. Use an opposite movement to correct a cash movement.
- In Payments, open the original deposit to record a full or partial refund already paid externally. The refund reduces cash and the liability without creating new rent due. No transfer is initiated. Review records before posting. The current workflow lacks refund corrections, deductions and trust segregation.
- After statement reconciliation and review, use **Close books** to prevent new postings and changes to bank records through a completed month for the entire owner portfolio. A close requires closed statements for all imported lines through that date. Missing statements and outstanding book amounts require manual review. An owner can remove the accounting lock with an explanation in Activity. Statement locks remain until separately reopened.

The fixed chart aggregates bank and cash balances. The ledger covers recorded transactions only. It requires opening entries and independent reconciliation for an accurate transition. There is no automated migration of AppFolio balances or separate account for each linked bank.

## Apartment complexes

Enter an **Apartment complex** and unique **Unit number** on each rental property. Use one consistent building name per owner. The name identifies the shared assumptions. Reassigning a unit moves it to the other building’s rent roll. The overview links each complex to **Valuation**, where you can also add another unit. The demo has two six-unit Austin complexes. Sale, loan and channel records in the demo are fictional.

### Estimate value

1. Check the unit count and rent roll. Glen uses active lease rent and otherwise asking rent. The model values a stabilized building. The vacancy and credit loss percentage should reflect expected losses over a year, including downtime, concessions and collection issues. The initial percentage is the current share of units without an active lease.
2. Enter other annual income and normalized annual operating costs. Include taxes, insurance, maintenance, management and other recurring expenses. Review any imported trailing expenses for missing or non-operating entries. Exclude debt service, depreciation and capital projects.
3. Supply closed apartment sales for a similar local submarket. Use either a reported cap rate in percentage points or annual NOI at sale, along with price, units, distance in miles and date. A public sale price alone cannot identify the cap rate. Use **Import sales from CSV** for up to 100 records with the template header `label,sold,units,miles,price,noi,cap` and ISO dates. Leave the unused cap or NOI column empty. Review the inputs and choose **Save assumptions & sales**. Enter a fallback market cap rate for times when no sale is eligible.
4. Annual NOI equals twelve months of potential rent reduced by expected losses, plus other income, less annual operating costs. Glen divides positive NOI by the cap rate as a fraction. Ask Glen “What is Cypress Court worth?” for a summary using saved inputs and the current rent roll.

The estimator uses sales within 730 days and 15 miles with 0.25–4 times the unit count. Weight equals `2^(-ageDays/365) × min(units, compUnits) / max(units, compUnits) / (1 + miles/3)`. It interpolates the weighted median at the midpoints of each observation’s weight. The separate price-per-unit check applies the same method to sale price per unit. Sensitivity uses the weighted quartiles and at least half a percentage point on either side of the selected rate, widening to one point below three eligible sales, with a floor at half the base rate. This range shows sensitivity to rate assumptions. The method has no empirical accuracy guarantee. Check property condition, affordability restrictions, deferred maintenance and tax reassessments separately. Per-unit value is an average for the complex. The estimate leaves the manually recorded valuation history unchanged.

### Listing operations

**Listings** shows units, on-Glen availability and owner-recorded advertising status. Publish or unlist on Glen, edit the source listing, copy ad text, track external URLs, or export the filtered inventory. Add an external record per platform and unit. A live ad is flagged when terms change or a lease is signed. Confirm changes after updating the external site. Removing a tracking record does not remove an ad from a portal.

Glen has no native Zillow or Apartments.com login or posting integration. For automatic processing a compatible distribution partner needs to consume the [private inventory feed](DOCKER.md) and have the necessary portal agreements. See [Apartments.com feed guidance](https://propertyhelp.apartments.com/article/439-what-is-a-feed).

## Track an investment

Open **Properties → Add property** or edit an existing property. Expand **Purchase & loan** to enter the purchase manually or select a sale by address. [Connecticut](https://data.ct.gov/d/5mzw-sjtu) uses exact town and street with the recording date. [New York City](https://data.cityofnewyork.us/d/usep-8jbt) uses ZIP and street from its rolling sales feed. Verify units, the transaction price and the closing date before saving. Coverage varies. Other US addresses require the optional RentCast integration in [DOCKER.md](DOCKER.md).

Enter loan terms from your own mortgage statement. The estimate models one fixed-rate, fully amortizing monthly loan. Enter the first payment date and original term in months. Select no outstanding loan for a debt-free property. Unknown financing leaves equity blank. Estimates omit escrow, fees, extra payments, missed installments and other liens.

Open a saved property to record dated value estimates. Select a date to correct it. Growth compares the latest valuation with the purchase price. Equity subtracts estimated principal outstanding, assuming payments through today. Each listing has its own basis, so allocate shared loans and values across units to avoid double counting. Use **Projections** for a value growth scenario or ask Glen “How much equity do I have?” Include the property name for a breakdown.

## Documents and planning

**Documents** stores private files in the operator’s PostgreSQL database. Upload a text PDF, a photo of a page (JPG or PNG), UTF-8 TXT or CSV. Glen accepts up to 8 MiB per file, up to 20 megapixels per photo and up to 500,000 bytes of text. The server reads the first 50 PDF pages and uses English OCR on images. For scanned PDFs, upload a photo of the relevant page. Search covers names, categories, properties and the first 4,000 characters of text.

Review suggested amounts and dates alongside the extracted text. Hosts can use the values to start a new expense or fill in terms for an approved applicant at the selected property. Verify everything against the original before saving. Uploading a file does not post transactions or create leases. Use **Leases** for a signed PDF shared with the other party.

**Ask Glen** answers questions such as “Who is behind on rent?” or “How much did I spend last month?” It matches the question to a supported task, calculates the answer from your current records and links to the relevant view. In an open document, ask a question to see a matching passage. It ranks up to 32 candidate passages, so it may miss terms in a long agreement. Check the full document before relying on a result.

The assistant runs a semantic model locally in the browser using ONNX Runtime Web. The model and runtime download from your Glen server on first use. No external AI service or key is needed. The assistant cannot change records or give legal advice. The bundled [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) quantized ONNX model and vocabulary are distributed under the [Apache 2.0 license](frontend/public/semantic/LICENSE.txt).

**Projections** starts next month and shows 3, 6, 12 or 24 months by property or across the portfolio. Contracted rent is the remaining scheduled rent due in each month. A separate estimate assumes 80% renewal at unchanged rent after lease expiry. Monthly expenses default to the average recorded in the last six full months, including months with no entries. Adjust the renewal rate, rent change and expense assumptions, then export the scenario to CSV. Deposits, overdue balances and new tenants in vacant units are excluded. A short expense history can overstate net cash flow.

## Development

Use Go 1.24.1 or newer, Node 24 and PostgreSQL 15 or newer. For native file parsing, install Poppler’s pdftotext and Tesseract with English data. Docker includes both. The Go HTTP server serves the built frontend, the original gRPC gateway under `/v1` and the property management API under `/api`. It reads environment variables from the process. From the repository root, with default database settings, run these commands.

```sh
docker compose up -d --wait postgres
(cd frontend && npm ci && npm run build)
cd backend
HTTP_PORT=3000 go run ./cmd/api
```

Rebuild the frontend after editing it. The Go server reads the new assets on each request. Images and PDFs are stored in PostgreSQL. Sample image sources are in [photos.txt](frontend/photos.txt).

## Tests

Run `go test ./...` and `go vet ./...` in backend. Set `GLEN_TEST_DSN` to a PostgreSQL test database to include the Stripe test with a local Checkout server, signed webhooks and temporary tables. No Stripe credentials are needed for that test.

Run `node --test *.test.js` in frontend to check forecasts and document fields. The browser suite covers host and renter accounts, authorization, messaging, uploads, local AI, scenarios and the rental workflow. It creates persistent test accounts and records. Point it at a disposable, migrated instance with demo mode and Stripe disabled. In frontend run the following, or set `CHROMIUM` to the path of an installed browser instead of installing Chromium.

```sh
npx playwright install chromium
TEST_URL=http://localhost:3000 npm test
```

## Scope

The starting revision `eb8d038` had account endpoints, read-only property methods, a proposed schema and no frontend. The portal adds listing writes, application decisions, lease and payment transactions, private documents, invitations, maintenance, messaging, notices and reporting. It also resolves the original listing query and generated protobuf build failures.

This is a responsive web MVP. Native store packages, direct bank deposits, trust accounting, electronic deposit refunds, prorating, lease cancellation, multi-owner payouts, email verification and fine-grained staff permissions are outside this build. Check [deployment notes](DOCKER.md) before handling real records.

[Original planning documents](docs/archive/README.md)

Proprietary software. All rights reserved.

### Accountant review

In private mode both people must enroll first. In the Host view, open **Books → Sharing**, verify the accountant's exact email, choose the building and final report month and confirm with the owner's password. The accountant opens the same tab in their own Host view. Grants last 30 days. They cover the current unit IDs only, from the first posting through the selected month including corrections. The reader can export income, balance sheet, trial balance and general ledger reports with current bank match status. Free-text memos, bank lines, tenant details and write access are excluded. Revoking prevents new reads. Already downloaded copies remain with the recipient.
