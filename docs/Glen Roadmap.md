# Glen roadmap

[Product direction](vision/README.md) · [Requirements](GLEN%20PRD.md) · [Pilot](MVP%20Spec.md) · [Original roadmap](archive/Glen%20Roadmap.md)

**First priority**

Run an occupied apartment building through a full rent cycle without relying on AppFolio for routine management. Preserve the simple onboarding path for a first-time host. The stages below are ordered by dependency. They carry no promised delivery dates.

## Now — replace essential day-to-day work

| Sequence | Deliverable | Evidence to advance |
| --- | --- | --- |
| 1. Bring a building over | Stable building and household identities, rent roll import, opening balances, scoped staff roles and an activity history | A repeated import reproduces the source totals once. Staff can operate without sharing an owner login. |
| 2. Account for every dollar | Resident ledger, deposit liabilities, recurring payments, fees, refunds, adjustments and transaction matching | Partial rent, a failed debit, a duplicate callback and a refund all reconcile. |
| 3. Complete a repair | Human dispatch, vendor assignment, scheduling, access consent, resident updates, verification, cost and reopening | One outage produces one repair and separate resident receipts. The operator can resolve exceptions without a side spreadsheet. |
| 4. Complete a tenancy change | Renewal, e-signing, notice, inspection, deposit settlement, turn tasks and external listing follow-up | A vacated unit becomes rent-ready and the new resident gets the right agreement and balance. |
| 5. Close the month | Bank reconciliation, expenses, operating statement and a bookkeeper handoff | The owner can explain the change in NOI. No unexplained balance difference remains. |

Start accounting rules in step 2. Steps 3 and 4 can progress independently once identity and access are in place. Use the [acceptance plan](MVP%20Spec.md) before claiming replacement readiness. If the pilot replaces the accounting system itself, include a balanced general ledger, close controls and accountant validation in the release scope.

Prioritize one-time ACH, authorized autopay, external receipts and payout reconciliation. Validate processor revenue sharing in parallel using shadow calculations. Expand payment choice and enable approved fees independently under the [payment plan](Rent%20payments.md).

## Next — reduce the work left behind

- Rank the largest measured time sinks. Test invoice coding, suggested payment matches, draft messages and repair grouping. Record corrections, time saved and resident outcomes.
- Add provider-backed screening, showing coordination, direct listing distribution and maintenance integrations in order of verified demand and partner availability.
- Compare actual building performance with forecasts. Model building debt and capital needs. Use reconciled records to explain variances.
- Pilot opt-in shared incidents with verified residents. Test private reporting and escalation before extending participation.

## Later — expand responsibility

| Direction | First controlled deployment | Expansion condition |
| --- | --- | --- |
| [Autonomous manager](vision/autonomous-operations.md) | A supervised vendor call for an approved routine trade | Prove authorization, escalation, recovery and verified resolution before unattended dispatch |
| [Real estate advisor](vision/real-estate-advisor.md) | A repair-versus-replace decision with documented costs | Validate assumptions, coverage and downside scenarios before portfolio recommendations |
| [Rental network](vision/rental-network.md) | A collective report and an approved time-limited sublet | Demonstrate consent, moderation, expiry and portability before wider discovery |

## Scope discipline

For each proposal, identify the person, last real occurrence, frequency, time spent, consequence of error and existing workaround. Prefer improvements that remove a handoff or recurring spreadsheet. Preserve low-frequency protections for safety, housing, privacy and money. Defer enterprise workflow designers, unrelated market verticals, native clients and speculative marketplaces until the pilot provides evidence. Review the [scorecard](vision/business-strategy.md) after each cycle.
