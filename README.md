# Glen

Glen is a mobile-friendly web app for a small rental portfolio. It uses React, Go and PostgreSQL. Each listing represents one independently rentable home, apartment or room. Amounts are in USD.

## Start locally

Install Docker with Compose v2 and run the following from the repository root.

```sh
docker compose up --build -d
```

Open [Glen](http://localhost:3000). A new database starts empty. Register as a host and add a property. Generate a single-use password recovery code under Settings and store it privately. You can switch between host and renter views in the account menu. Use two separate browser profiles for two different people.

If you have a database from an earlier version, apply the missing migrations first. See [installation, configuration and backup](DOCKER.md).

## Try the rental workflow

1. Add a property with rent, address, amenities and photos. Select **List for rent** to show it to renters. Open the property to edit it or copy the listing link. Keep occupied homes and historical records off the market.
2. A renter opens the link, registers, sends inquiries and applies. The host reviews the application, then approves or rejects it. For an existing tenant, leave the property unlisted and use **Tenants → Invite tenant**. Send the private link directly. The first account to accept it joins as an approved applicant. The link expires after seven days. Creating another link invalidates the old one.
3. Verify the applicant's identity before entering lease terms. In **Applications**, select an approved renter and set dates, monthly rent and deposit. This creates a lease, unlists the property and closes other pending applications. A renewal can start after the old lease ends. Overlapping dates are rejected.
4. Under **Leases**, review the payment schedule, print an agreement draft or upload a signed PDF. Only the lease participants can retrieve it. The draft needs local legal review and any required disclosures. Glen does not collect signatures.
5. **Payments** tracks full installments. Rent starts on the first lease day and repeats monthly through the inclusive end date. A positive deposit is due at move-in. The host can record cash, checks or transfers already received. Stripe Checkout is optional. The dashboard counts rent by receipt date, excludes deposits from revenue and shows unpaid rent by due month. Occupancy and repair counts reflect current status. Export filtered payments and expenses to CSV.
6. Renters with active leases can report repairs. Hosts can update status, message the tenant and log expenses. Notices include lease expirations within 30 days. Records refresh on focus and every 15 seconds while visible.

## Development

Use Go 1.24.1 or newer, Node 24 and PostgreSQL 15 or newer. The Go HTTP server serves the built frontend, the original gRPC gateway under `/v1` and the property management API under `/api`. It reads environment variables from the process. From the repository root, with default database settings, run these commands.

```sh
docker compose up -d --wait postgres
(cd frontend && npm ci && npm run build)
cd backend
HTTP_PORT=3000 go run ./cmd/api
```

Rebuild the frontend after editing it. The Go server reads the new assets on each request. Images and PDFs are stored in PostgreSQL. Sample image sources are in [photos.txt](frontend/photos.txt).

## Tests

Run `go test ./...` and `go vet ./...` in backend. Set `GLEN_TEST_DSN` to a PostgreSQL test database to include the Stripe test with a local Checkout server, signed webhooks and temporary tables. No Stripe credentials are needed for that test.

The browser suite creates persistent test accounts and records. Point it at a disposable, migrated instance with demo mode and Stripe disabled. In frontend run the following, or set `CHROMIUM` to the path of an installed browser instead of installing Chromium.

```sh
npx playwright install chromium
TEST_URL=http://localhost:3000 npm test
```

## Scope

The starting revision `eb8d038` had account endpoints, read-only property methods, a proposed schema and no frontend. The portal adds listing writes, application decisions, lease and payment transactions, private documents, invitations, maintenance, messaging, notices and reporting. It also resolves the original listing query and generated protobuf build failures.

This is a responsive web MVP. Native store packages, bank reconciliation, deposit refunds, partial payments, prorating, lease cancellation, multi-owner payouts, email verification and fine-grained staff permissions are outside this build. Check [deployment notes](DOCKER.md) before handling real records.

[Original product requirements](docs/GLEN%20PRD.md) · [MVP plan](docs/MVP%20Spec.md) · [Roadmap](docs/Glen%20Roadmap.md)

Proprietary software. All rights reserved.
