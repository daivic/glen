# Operational pilot acceptance plan

[Requirements](GLEN%20PRD.md) · [Roadmap](Glen%20Roadmap.md) · [Original build plan](archive/MVP%20Spec.md)

Can an independent owner operate one occupied apartment complex in Glen for a full rent cycle and retire the equivalent AppFolio workflows? This is a proposed pilot. A passing demo or automated test alone cannot answer that question.

## Before the cycle

Choose a building with an owner, manager or maintenance contact, bookkeeper and willing residents. Document which system is authoritative for each action. Run parallel comparisons without duplicate charges, notices, signatures or dispatches. Rehearse with synthetic data first. Use the demo’s two six-unit complexes to verify cross-building permissions. Separately ask a novice host to invite a renter for a single room.

Capture prior-cycle totals, owner and staff hours, spreadsheets, exceptions, resident follow-ups, open work orders and days from move-out to rent-ready. Agree on tolerances for time and service measures before the trial. Assign a human escalation contact and a rollback owner. Verify legal requirements, credentials, backups, access controls and payment configuration before moving real data or funds.

## Acceptance cases

| ID | Exercise | Evidence required |
| --- | --- | --- |
| P1 | Import active and vacant units, a shared household, leases, arrears and deposits. Correct a bad row and repeat the upload. | Unit counts, occupancy, rent, deposits and balances match the source. No duplicated tenancy, invitation or charge. The room host completes setup without an import. |
| P2 | Grant a manager one building, a technician one job and a bookkeeper reporting access. Revoke each role during a session. | Access checks cover screens, exports, documents and API calls. No unrelated resident or building data is exposed. Actor and change history are recoverable. |
| P3 | Post $1,500 rent, collect $900, collect the remaining $600 and replay that callback. Reverse the second payment. Record a separate $750 refundable deposit. | Rent due ends at $600. The deposit liability remains $750. The resident can follow every entry. Test failed payment, fee waiver, proration and refund separately. |
| P4 | Three residents report one outage. One changes access consent. The first contractor misses the appointment. A resident disputes completion. | One coordinated job preserves three reports. The new contractor receives current permissions. Residents receive updates and can escalate or reopen. No private evidence is shared. |
| P5 | Exercise a renewal and a separate move-out with an inspection, itemized deposit settlement, cleaning, repairs and a new signed lease. | Versioned documents, responsible people, dates, listing status and the next tenant’s opening balance agree. Record any portal step still completed outside Glen. |
| P6 | Match the bank statement, unpaid bills, payments, refunds and a shared expense. Replay a bank import and investigate a deliberate discrepancy. | The discrepancy is visible and resolved with evidence. The bookkeeper can trace the statement, export entries once and reproduce the close. |

Use a rehearsal for infrequent events that did not occur during the month. Label those results separately from live outcomes. Future autonomous calls are excluded from these cases. A person handles all vendor contact during the pilot.

## End-of-cycle decision

For each case, record owner, date, evidence, pass or failure, manual workaround, minutes spent and next action. Compare the same measures against the prior cycle. Ask residents which steps required another call, which records they could not find and whether they could reach a person.

- **Proceed** when the required cases pass, balances reconcile, no unresolved safety or access issues remain and the owner and bookkeeper accept the handoff. List retained external systems explicitly.
- **Repeat** when a routine task still depends on hidden manual work or a necessary provider connection is missing. Fix the largest cause of repeated effort first.
- **Stop and reconcile** on unauthorized disclosure, duplicate payment, unexplained money movement or missed urgent escalation. Suspend the affected action, preserve evidence, notify responsible people and restore the agreed operating process.

A successful pilot establishes fit for the tested building and workflows. Validate another operator and a second property before generalizing.
