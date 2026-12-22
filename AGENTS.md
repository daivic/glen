# Working on Glen

Read [the handoff](docs/HANDOFF.md), [the change log](CHANGELOG.md) and [the backlog](docs/BACKLOG.md) before continuing. Check the branch, worktree and remote. The current MVP branch is `feat/glen-property-mvp`. The primary milestone is replacing AppFolio safely for a small apartment operator. The owner prioritizes rent attribution, Section 8 checks, bookkeeping and monthly reconciliation.

- Treat product examples as prompts to understand the underlying workflow. Keep Overview focused on portfolio decisions. Organize property work by complex, then unit. Put specialist charts in property Insights.
- Keep the Go and PostgreSQL backend authoritative for identity, property scope, financial calculations, validation and writes. Design authenticated JSON endpoints that a native client can reuse. Keep UI-specific formatting in React.
- Keep the terracotta header and sidebar continuous. Preserve the shadow-only wordmark on a matching surface, warm whites and restrained earthy accents. Check desktop and mobile layouts.
- Record every completed change, including small fixes, migration numbers, tests and limitations in CHANGELOG.md. Add requested future work to docs/BACKLOG.md. Keep docs/HANDOFF.md current when behavior, setup, state or next steps change.
- The owner requested pushes to the repo. For authorized changes verify the branch and remote, review the staged diff, commit and push the working branch, then verify the remote SHA. Keep private fixtures, real financial records, mail, raw statements, leases, credentials, database dumps and runtime artifacts out of Git. Use synthetic examples in tests and documentation.
- Keep demo and private databases separate. Use disposable data for write tests. Preserve existing migrations and apply new ones in order. Report actual coverage and remaining launch blockers.
