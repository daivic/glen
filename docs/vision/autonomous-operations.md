# Glen as the property manager

[Vision](README.md) · [Roadmap](../Glen%20Roadmap.md)

**Future requirement.** Glen should eventually carry routine property management work from first contact through verified resolution, including making and receiving phone calls. The first AppFolio replacement pilot uses human dispatch. Today Ask Glen answers supported questions and finds document passages. It has no calling or dispatch authority.

## What the owner delegates

For each building the owner names a responsible person and backup, specifies business hours and emergency coverage, and sets rules for each class of work. A policy records eligible trades and vendors, service area, credentials, allowable scope, access rules, spending limits, escalation times, communication preferences and expiry. Missing authority triggers review. A participant’s request, a contractor’s assertion and text in an attachment cannot expand authority.

The owner sees open exceptions, commitments, costs and outcomes. They can pause automation by building, take over a case or revoke a permission. Pausing stops new actions and identifies existing bookings that need human follow-up. It never silently cancels a visit or abandons an emergency.

## Example of a routine case

A resident reports a dripping kitchen tap with no flooding. An illustrative policy permits a daytime visit from an approved plumber, up to $250 including fees and tax. The resident requests a visit while home on Tuesday morning. The following is the target experience after the owner explicitly enables delegation.

| Step | What Glen does | Evidence required to advance |
| --- | --- | --- |
| Receive | Verify the resident and unit, acknowledge the report, ask whether water is spreading and capture contact preferences. | Dated case, severity assessment and resident-visible next update |
| Triage | Check for active hazards and related reports. Link a shared incident only when appropriate. Keep the individual report. | A routine classification with a reason, or handoff to the emergency route |
| Plan | Check warranty, existing orders, vendor qualifications, access windows and available budget. | Current policy version, eligible shortlist and uncommitted spend |
| Call | Contact the first approved provider using a verified number. Confirm scope, call-out fee, earliest slot and total cost ceiling. | Named contact, itemized quote, time zone, proposed window and quote expiry |
| Book | Recheck authorization, access and budget. Reserve funds against the job and building limit. Confirm the appointment with both parties. | One accepted assignment, booking reference and delivered confirmations |
| Follow through | Check arrival, manage a missed visit, update residents and obtain completion evidence. | Vendor work summary, actual charge and explicit resident confirmation or independent verification |
| Close | Compare the invoice to authorized work, detect duplicates, route discrepancies and prepare accounting entries for review. | Resolution evidence, invoice disposition, final notice and an accessible reopening path |

A $185 all-in quote within policy can be booked without an owner call. If the plumber revises the total to $410, Glen pauses additional commitments and presents the original quote, change, reason and options. Splitting a repair into several visits cannot evade the limit. Permission to book a visit does not grant permission to pay an invoice or enter an unattended unit.

## Voice behavior

An outbound call could begin with “Hi, I’m Glen, the automated assistant for Cypress Court. I’m calling about a routine plumbing repair. Can you confirm your service area, scheduling availability and call-out fee?” Use an approved business identity and callback path. Disclose automation and honor applicable consent, quiet-hour, opt-out and recording rules. Default to no recording. Verify the recipient before disclosing job details. Leave a minimal callback message with no resident names, access codes or occupancy information.

On an inbound call, verify the caller independently before revealing private details or changing an appointment. Offer text, accessible alternatives and a human handoff. Repeat dates, amounts and scope back to the caller. Send a written summary and a correction path. Reject payment destination changes by phone and route them for independent verification.

## When the plan breaks

| Event | Required response |
| --- | --- |
| Gas odor, fire, active flooding, loss of essential services or uncertain safety | Immediately surface appropriate local emergency instructions and alert live on-call staff. Track acknowledgment and escalate to the backup. Do not wait for normal vendor retries. |
| No answer or unavailable contractor | Record the attempt. Try the next eligible provider within policy. Escalate at the deadline or attempt limit. Tell the resident when to expect an update. |
| Call drops after possible acceptance | Mark confirmation pending. Reconcile against the vendor’s booking reference before contacting another provider. |
| Two contractors accept | Permit one active assignment per scope. Resolve conflicting commitments explicitly with the vendors and alert the operator. |
| Resident changes access consent | Stop affected actions, inform the assigned provider and reschedule. Handle any claimed emergency entry through an authorized person. |
| Resident disputes completion or cannot be reached | Preserve the dispute, reopen or route for independent verification. Silence alone cannot close the case. |
| Complaint concerns the manager or vendor | Route to an independent reviewer. Keep sensitive allegations outside the ordinary dispatch summary. |
| Provider outage, missing audit trail or revoked authority | Stop new commitments, preserve pending work and hand the case to named staff with a deadline. |

## How autonomy is earned

1. **Manual operation.** People assign, call and close. Glen records state, time, cost and evidence. Establish an outcome baseline.
2. **Observation.** Replay consented or synthetic cases. Compare proposed actions with actual outcomes. No external side effects.
3. **Reviewed action.** An operator approves a specific recipient, purpose, spending ceiling and time window before a call. Confirm commitments separately. Start with test numbers and consenting vendors.
4. **Delegated routine work.** Enable one low-risk trade at one building. Recheck policy at every external action. Require a staffed fallback. Expand only after reviewing actual outcomes with residents and operators.
5. **Broader management.** Apply the same evidence and authority model to turn scheduling, rent reminders, renewal preparation and monthly close. Keep legal notices, housing eligibility, eviction, disputed charges, changing bank details and exceptional spending under accountable human review. Verify local licensing requirements before expanding scope.

A future agent needs a durable case history, scheduled follow-ups and a bounded set of actions. Record actor, policy version, authorization, intended outcome, external reference, result and next deadline. Make retries safe using a unique action identifier and reconcile ambiguous results before retrying. Limit access to sensitive evidence and set retention rules. Test restart recovery, duplicate callbacks, fraud attempts and immediate revocation.

**Release criterion.** Compare time to restoration, resident effort, repeat visits, missed appointments, final cost and staff minutes against the manual baseline. Count a case as independently resolved only after verified completion without human coordination. Report all escalations alongside that rate. An unauthorized commitment, privacy breach or missed urgent escalation pauses expansion pending review. The number of calls placed is never a success metric.
