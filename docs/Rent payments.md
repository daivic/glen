# Rent collection and Glen revenue

Proposed product requirements for [P3 and P6](MVP%20Spec.md). The preview simulates collection. Recording a receipt or scanning a check does not move money. Provider names are candidates. No rates, partnerships or live fees are approved.

## Product decision

Make ACH the dependable default. Let residents choose from more eligible funding sources over time while owners receive USD and reconcile one ledger. Measure success by on-time settled rent, resident cost, failed and returned payments, automatic matching and minutes spent closing each property. Add a method when it improves access or collection outcomes without creating unexplained differences at close.

Prioritize familiar tenant methods, then sustainable fee revenue, then additional choices. Preserve bank-initiated ACH alongside in-app debit. The owner chooses a destination for all units in a complex; tenants never supply the recipient. Migration 018 tests one Stripe Express account per complex, not a live provider decision.

| Priority | Resident or manager experience | Required controls |
| --- | --- | --- |
| Foundation | One-time ACH debit and optional recurring ACH from eligible checking, savings and cash management accounts. Offer manual bank verification where supported. | Record authorization, amount or limit, schedule and cancellation. Provide a receipt and notices. Recheck the resident balance before debit. Skip paid installments and prevent overlapping retries. |
| Pilot continuity | Record checks, external bank transfers and cash. Track the Section 8 authority share separately from the resident share. | Keep a usable fee-free route. Never debit an authority balance from a resident. Match external deposits to statements without booking a second receipt. |
| Native check deposits | Photograph both sides of a tenant-specific check. Suggest the amount, issuer, unit and outstanding installment. Confirm the match and destination before submitting. | Validate remote deposit capture eligibility for the owner's Bank of America account and government checks. Protect images, prevent duplicate deposits, show pending status, apply on clearance and reopen the correct share on return. Keep bank-app deposit and matching available. |
| Expand checkout | Debit and credit cards, Apple Pay, Google Pay and eligible instant bank payments. Show only available options, fees and expected timing. | Verify processor, device, region and network eligibility. Support disputes and refunds. Preserve ACH access when optional methods are unavailable. |
| Expand funding | Lease-specific transfer references or virtual accounts, split sources, roommate contributions and optional balance-aware autopay. | Respect consent and privacy. Reserve pending amounts against the same installment. A balance check cannot guarantee settlement. |
| Explore | Eligible fintech cash accounts through ACH, including accounts offered by brokerage platforms where supported. Consider USDC through an approved conversion partner if demand warrants it. | Account linking grants no right to sell securities or withdraw brokerage assets. Require USD settlement and defined conversion, refund and compliance terms. Coinbase and Robinhood are examples, not launch dependencies. |

## How Glen can earn a share

1. Request written proposals from real estate processors, starting with Payload. Compare ACH, card, wallet, instant payment and check coverage, pricing, underwriting, settlement files, losses, reserves, minimums and platform payouts. Compare a specialist such as CheckAlt for check capture. Evaluate Plaid separately for eligible account verification and reconciliation. A Plaid connection alone cannot submit a deposit or debit.
2. Seek a contractual share of processor revenue first. Ask for a worked settlement statement showing eligible volume, share basis, exclusions, payout timing and clawbacks. Prefer an arrangement that can keep standard ACH free to residents.
3. If permitted, negotiate wholesale pricing and a disclosed platform fee. Test owner-paid processing or an optional premium method before adding resident charges. Require review of local rental laws, subsidy rules, lease terms, processor agreements and network rules by method and payer. Default fees to zero when approval is missing. Preserve required alternatives. Have the processor route owner funds and Glen compensation separately without Glen taking custody of rent.
4. Run a shadow calculation for one cycle before enabling fees. Compare realized contribution, adoption, failed payments and support costs by method. Obtain explicit commercial and compliance approval before enabling a priced pilot. Keep fee collection independently switchable.

**Illustrative economics only.** Assume $1,500 rent and an owner-paid $0.99 ACH service fee. The resident pays $1,500 and receives $1,500 credit. Under a net settlement agreement the owner receives $1,499.01 and records $0.99 processing expense. If the processor retains $0.40, Glen receives $0.59 before returns, refunds, support and other costs. At 1,000 such payments that is $590 before those costs. A separately billed fee leaves the rent payout at $1,500. Under revenue sharing, use the contracted share of eligible processor revenue instead. Never count both models unless the agreement explicitly pays both.

## Shared accounting and API requirements

- The backend quotes rent principal, fee, payer, total debit, owner net, currency and estimated timing. Persist the quote, fee policy version, authorization and processor IDs. Require fresh consent when terms change. Web and mobile use the same quote and status.
- Associate each contribution with payer, complex, unit, lease, installment and funding method. Track initiation, pending, settlement, failure, return, refund and dispute separately. Verify provider events, deduplicate retries and reconcile out-of-order updates. Show pending payments separately from settled rent.
- Trace gross rent, processor cost, Glen compensation, fee waivers, net payout and bank match through a payout batch. Keep Glen revenue outside owner rent income. Record reversals against the original transaction, including the actual fee treatment. Never convert a retained fee into tenant arrears.
- Related future work includes digital vendor checks, segregated security deposits and bounded recurring wallet authorizations. Each needs separate approval and controls.

## One-time ACH sandbox

Use only a disposable database with synthetic leases: test payments write real ledger entries in that database. Apply through migration 019. Leave demo, private mode and legacy Stripe checkout off. Set PUBLIC_URL to an HTTPS origin. Supply GLEN_CONNECT_TEST_KEY and GLEN_CONNECT_TEST_WEBHOOK_SECRET through the server secret store. Use a dedicated Stripe test platform with Connect and ACH Direct Debit enabled. Configure a platform webhook at `/api/ach-hook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired` and `charge.dispute.created`.

1. Owner: Properties → complex → Units → Rent deposits → Link bank account. Complete Express onboarding with test details. Confirm active transfers, payouts enabled and a default USD bank account. Repeat with another complex to check isolation.
2. Tenant: Payments → open rent installment → Pay by bank. Stripe collects verification and one-time consent. Cancel and resume or wait for expiry. The server binds the lease, tenant, revision, remaining cents and complex destination. No Glen fee. The platform bears Stripe fees.
3. Refresh Payments after callbacks. An unpaid completion remains processing. Only signed paid confirmation credits rent. Failed or expired attempts reopen checkout. Full ACH disputes reverse the linked receipt once. Verify the destination transfer in Stripe separately: a paid charge does not prove a bank payout. Review failed webhooks and unmatched returns before retrying.
4. Before live use: validate with Stripe, reconcile transfer and payout events to bank statements, recover disputed transfers, handle partial refunds, add operational alerts and obtain approval. No live switch, recurring debits or tenant-initiated bank pushes in this flow.

Run `go test ./internal/portal -run TestACHLifecycle -count=1` from backend with GLEN_ACH_TEST_DSN pointing only at a fresh migrated disposable database. The test inserts synthetic data and mocks Stripe.
