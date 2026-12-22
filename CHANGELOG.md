# Glen change log

Newest first. Each entry describes shipped source, not live deployment. See Git history for per-file changes.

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
