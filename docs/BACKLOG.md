# Glen product backlog

Ordered by proposed pilot impact. Completed work belongs in [the change log](../CHANGELOG.md). The strategic aim is to replace the daily workflows people depend on in AppFolio while keeping Glen usable by independent owners. Detailed longer-term ideas live under [vision](vision/README.md).

## Complex workflow follow-ups

- Support site-wide address edits, multiple buildings per site, safe renaming across models and reviewer permissions, unit retirement, bulk edits and effective-dated membership for historical reporting.
- Match a rent roll to previously created vacant shells with explicit review. Keep unit IDs and reject conflicting leases. Add shared property files and common-area expenses without allocating them to an arbitrary apartment.
- Evaluate additional property insights against manager decisions. Keep the portfolio dashboard focused on attention, collections and cash flow.

## Before retiring AppFolio

- [ ] Validate rent roll migration against a redacted real export. Support additional grouped and spreadsheet formats, multiple tenants, historical leases, vacancy baselines, historical asking rents, and a resumable multi-building import with correction history and rollback.
- [ ] Import opening GL balances, outstanding bank items, checks in transit, historical payments and vendor balances. Reconcile by unit, account and bank statement. Handle partial periods, concessions, unrestricted credits, refunds, transfers, reversals and prepaid reallocations.
- [ ] Complete a parallel close without duplicate collections. Compare each resident and agency balance, deposits held, cash, open bills, income, expenses and trial balance. Resolve every unexplained difference. Verify rollback and preserved history.
- [ ] Deploy a separate HTTPS private environment. Verify encrypted backup restores, secret recovery and rotation, monitoring, incident response, access removal and authorization review. Expand scoped roles beyond accountant read access to staff, vendors and approval workflows.
- [ ] Confirm applicable local rental, subsidy, security deposit, banking, payment fee and notice requirements. Keep the owner in control of consequential actions.
- [ ] Exercise one-time ACH with the Stripe test platform. Reconcile transfers and payouts, recover returned transfers and alert on webhook errors before live use.
- [ ] Validate hosted bank setup with Stripe test data, including two complexes per owner. Require reauthentication, change history and notifications before live routing. Support tenant-initiated ACH with matching before adding fees or additional methods.
- [ ] Deliver one-time ACH and authorized autopay first. Run the [payment acceptance cases](MVP%20Spec.md) before live use. Add cards, wallets, instant payments and split sources by eligibility and measured demand.
- [ ] Obtain processor proposals and sample statements. Compare [revenue sharing and fee economics](Rent%20payments.md), run a shadow cycle, review payer restrictions and verify reversals before pricing a pilot.
- [ ] Implement provider-approved live USD collection, settlement matching, payout reconciliation, failed payment handling and dispute tracking. Evaluate Payload for ACH, cards, wallets and remote deposit capture. Verify supported Bank of America accounts and authority checks.
- [ ] Support native front and back check capture, amount and tenant extraction, confirmation, duplicate protection, clearance and returns. Keep external bank deposits and statement matching available. Evaluate Plaid for connectivity and reconciliation. Plaid Auth alone does not deposit checks.

## Operational improvements

- [ ] Extend onboarding beyond labeled memoranda to scanned multi-page documents and rent tables, evidence-linked field confidence, assessor and sale records, closing documents and loans. Consider opt-in AI extraction with data minimization and review.
- [ ] Add building-level T12 comparisons, physical versus economic vacancy, rent-ready downtime, concessions, delinquencies, budget variance and downloadable owner statements. Preserve the distinction between due-month and cash reporting.
- [ ] Support roommate contributions, autopay, lease-specific payment references, vendor payments and segregated deposit accounts. Validate payment economics and lawful fee disclosures. Stablecoins and brokerage integrations are optional examples, not launch dependencies.
- [ ] Expand maintenance dispatch, vendor approval, inspections, recurring work, resident updates, document signing, renewals and compliant screening.
- [ ] Obtain approved distribution integrations for Zillow, Apartments.com and other channels. Track actual publication status, listing edits, leads, tour scheduling and conversions.
- [ ] Publish tested mobile API contracts, move remaining financial and migration logic to Go, add paginated reads and synchronization, then build native host and resident experiences.

## Longer-term differentiators

- [ ] Real-estate advisor with verified purchase and financing data, comparable apartment sales, cap-rate confidence, NOI sensitivity, refinancing, portfolio equity and growth tracking.
- [ ] Grounded AI assistant with citations, policy limits, approvals and audit history. Prioritize daily operational questions and owner time saved.
- [ ] Opt-in renter and landlord network with privacy controls, shared building complaints, moderation, group issue resolution and lawful renter-to-subletter workflows.
- [ ] Track active managed units, completed applications and leases, recurring payments, retention and time saved. Continue supporting room and single-home rentals alongside apartment complexes.
