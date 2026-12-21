# A rental network built on relationships

[Vision](README.md) · [Autonomous maintenance](autonomous-operations.md)

The first useful network can be a single building. A resident who moves should keep their own account and documents. They should be able to organize with neighbors, become an approved subletter or manage a different home without inheriting unrelated authority.

## Model the relationship

Today Glen supports host and renter views. Direct host and guest references cover the first rental workflow. The proposed model introduces stable identities for people, organizations, buildings, units and leases. Names and email addresses can change. They must not be the only link to a person or building.

| Relationship | What it permits | When it ends |
| --- | --- | --- |
| Owner or appointed manager of a building | Specified operational and financial actions | Transfer, revocation or expiry of mandate |
| Member of a household or party to a lease | Access to that person’s authorized agreement, charges and service requests | The relationship ends, with lawful record access retained |
| Verified building resident | Optional participation in building conversations and shared issues | Move-out or loss of verification |
| Authorized subletter for a unit | Advertising and application handling within the approved scope | End of permission, withdrawal, lease expiry or occupancy conflict |
| Assigned contractor | Necessary job information and the approved access window | Completion, reassignment or revocation |

Each relationship should record who granted it, its scope, evidence, start, expiry and revocation. Check access on each read and action, including actions proposed by AI. Support roommates with different financial obligations. A resident who owns a second building cannot use their owner privileges at home.

## First social feature — shared complaints

1. A resident files a dated private report and gets a receipt. Glen checks for safety concerns immediately.
2. If a suitable shared issue exists, the resident may join it, follow it or remain separate. Never automatically publish allegations, unit numbers, photographs or the author’s identity.
3. Residents may agree on a collective statement, choose participants and submit it to management. Preserve the submitted wording, delivery history and each person’s receipt. Nobody can sign for another person.
4. Management sees the submitted issue and relevant operational evidence. Staff can coordinate one repair and post updates. Resident-only discussion remains private. Suppress small-group counts that could identify a person.
5. Each resident may confirm, contest or reopen their own case. Closing shared work cannot erase an unresolved report. Offer independent escalation, abuse reporting, blocking and moderation with an appeal path.

Organizing must be voluntary. Never use complaint participation, contacts or private discussions for screening, lease terms, rent pricing, renewals, collections or investment recommendations. Financial analysis may use legitimate work orders and paid invoices with unnecessary personal details removed.

## From renter to lister

A verified renter requests a date-limited sublet, chooses what to share and submits required permissions. Check lease terms, applicable local restrictions, landlord approval where required, conflicting bookings and any distribution conditions. Unresolved restrictions require review. A permitted renter can publish a scoped listing, handle inquiries and document the agreement. Track responsibility for rent, deposits, damage and access explicitly. Expiry should close the ad, request external takedowns and revoke delegated access without deleting receipts.

Test with one person simultaneously renting, subletting with permission and managing another property. Confirm that a manager cannot see private resident discussion, a former resident loses live building access, and no landlord can search across tenants’ complaint histories.

Later experiments include voluntary roommate matching, lease transfers, resident referrals, shared amenities and neighborhood exchanges. Prioritize a real repeated need and evidence of local participation before opening broad discovery.
