# Glen product requirements

[Vision](vision/README.md) · [Roadmap](Glen%20Roadmap.md) · [Pilot acceptance plan](MVP%20Spec.md) · [Original PRD](archive/GLEN%20PRD.md)

## Product outcome

An independent landlord can manage the entire relationship with a renter, from invitation through move-out. A resident has a clear record of obligations, payments, communications and service. An owner can see how the building performs and decide what to do next.

The first release target is practical AppFolio replacement for a defined owner-operated portfolio. Preserve a simple path for a person renting one room. Test the full workflow in an occupied multifamily building. Support existing tenancies and new vacancies equally.

## Current baseline

The responsive application already supports accounts, role switching, listings, applications, invitation links, lease schedules, signed PDF storage, partial and full payment tracking, expenses, repairs, messaging and private document extraction. Owners can group units, track external ads, export inventory and model property value, mortgages and equity. Ask Glen answers supported questions using current records and retrieves document passages.

Current limits include a single guest per lease, limited staff controls, no native electronic signature collection, no automatic bank reconciliation and no autonomous calls. The external listing feed requires a receiving integration. Payment processing in the preview is simulated. See the [application guide](../README.md) and [deployment notes](../DOCKER.md).

## Required outcomes for the next pilot

These requirements describe work to finish. The [pilot plan](MVP%20Spec.md) defines evidence for acceptance.

| ID | Operator outcome | Resident or control requirement |
| --- | --- | --- |
| P1 | Import a complex, rent roll, households, agreements, opening balances and deposits. Offer a short manual path for one unit. | Preview conflicts, undo a failed import and prevent duplicate charges or invitations on retry. |
| P2 | Assign staff roles and building access. Support multiple people per lease and multiple roles per person. | Verify identity, scope data access, revoke promptly and retain a history of sensitive actions. |
| P3 | Generate recurring charges, allocate partial payments, handle proration, credits, reversals, failed payments, approved fees, refunds and deposits. Support one-time ACH and opt-in ACH autopay as the baseline. Expand payment choice with USD settlement under the [rent collection and revenue requirements](Rent%20payments.md). | Show a readable statement, consent, receipts and dispute path. Separate refundable deposits from revenue. |
| P4 | Assign and schedule repairs, capture access instructions, coordinate vendors, track cost and verify completion. | Support private reports, status updates, reopening and an urgent contact path. Preserve individual reports tied to one incident. |
| P5 | Manage inquiries, applications, agreements, signatures, renewal offers, notice, inspections, deposit disposition, turn tasks and listing updates. | Preserve signed versions, responsibility for each step and evidence of external ad status. Provide human review for disputed or consequential decisions. |
| P6 | Reconcile bank activity, vendor bills, receipts and expenses. Produce a building operating statement, delinquency list and accounting export. | Every total is traceable to a source entry and any adjustment. Surface unresolved discrepancies before close. |

## Interaction and reliability

- Start each day with exceptions, owners and deadlines. Place contact, documents and actions beside the relevant unit, lease or work order. Use search across authorized records.
- Test a compact structure with Today, Buildings, Leasing, Money and Maintenance. Make investment analysis accessible from a building. Validate navigation before changing the current sidebar.
- Keep rent, agreements, repairs and help easy to find on a phone. Support keyboard navigation, clear errors and an alternative contact route when a resident cannot use the app.
- Make financial corrections traceable. Require explicit authorization for consequential actions and protect against duplicate callbacks. Test restoration from backup and tenant isolation before using live records.
- Embed AI in repeated work. Show evidence and allow correction. Operators must be able to complete the same workflow when AI or a provider is down.

## Separate future releases

The [delegated manager](vision/autonomous-operations.md), [rental network](vision/rental-network.md) and [investor advisor](vision/real-estate-advisor.md) are long-term commitments. Build identity, permissions, records and reliable events now. Broad public discovery, automated vendor calls and autonomous financial decisions are outside pilot acceptance.
