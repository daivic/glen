# Operating Glen

Use Docker Compose v2 from the repository root. The build uses BuildKit to compile the React app and Go server. The API container runs as a non-root user. PostgreSQL uses a named volume and binds to loopback on the host.

```sh
docker compose up -d --build --wait
docker compose ps
docker compose logs --tail=100 api
```

The web app listens on port 3000 by default. Compose reads the root .env file. Set WEB_PORT or PG_LOCAL_PORT to override the published ports. Change DB_PASSWORD before creating a database. Changing the variable later does not change the database user's password.

Browser sign-in issues a random seven-day HttpOnly, SameSite=Lax cookie. PostgreSQL stores the session digest. Signing out revokes the session, and password changes invalidate older sessions and recovery codes. Browser writes to /api use the X-Glen header. Serve the app and API from the same origin. Set PUBLIC_URL to the HTTPS origin in production and ensure the trusted proxy overwrites X-Forwarded-Proto. Verify the Secure cookie flag after deployment.

Set JWT_SECRET to a long, securely generated random value for the original /v1 API. Its bearer tokens expire in 24 hours, or on API restart if no secret was configured.

For live messages, disable proxy buffering on /api/events and set the idle timeout above the 20-second heartbeat. Live event delivery runs in one API process. Clients also poll while visible.

## Optional demo

Use a separate, empty development database with fictional records only. Demo mode gives anyone with access to the server the ability to open the demo accounts and simulate payments. The following seeds the database once. Keep GLEN_DEMO enabled only for this isolated instance.

```sh
docker compose up -d --wait postgres
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/scripts/demo.sql
GLEN_DEMO=1 docker compose up -d --build api
```

Select **Explore host demo** at sign-in. Open the account menu and choose **Open renter demo** to see the other side. All edits persist. Use a separate database for real use.

## Migrations and backups

New databases run all files under backend/migrations in filename order. For existing databases, stop writes and back up first. Apply only the missing migrations, in order, once. For an installation already on 011_monthly.sql, run only the 012_prepaid.sql migration between backup and restart. Check that you can restore backups in isolation.

```sh
docker compose stop api
docker compose exec -T postgres pg_dump -U glen_user -Fc glen > glen-backup.dump
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/002_portal.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/003_accounts.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/004_workspace.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/005_investments.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/006_multifamily.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/007_collections.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/008_ledger.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/009_bills.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/010_rent_roll.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/011_monthly.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/012_prepaid.sql
docker compose up -d --build api
```

Keep backups encrypted and outside the source tree. They contain personal information and lease documents. Use `docker compose stop` to stop services while preserving data.

## Sale lookup

The authenticated /api/sales endpoint queries Connecticut OPM or NYC Finance over HTTPS. Allow outbound connections to data.ct.gov and data.cityofnewyork.us. To enable additional US addresses, set RENTCAST_API_KEY on the server and allow api.rentcast.io. Requests may incur provider fees. Restrict access and rate-limit the route before enabling a paid key. The demo uses only the free public feeds. Glen sends the address only when the owner requests a lookup. Mortgage terms and valuation history stay in the private database.

## Partner inventory feed

Under **Listings → Partner inventory feed**, create a read-only bearer key for a trusted integration. Store the key securely. It covers the signed-in owner’s entire tracked external inventory. Glen stores a digest and shows the plaintext once. Revoke access there when the integration ends. Never share a demo key with a production service.

Poll `GET /api/inventory` on the HTTPS origin with `Authorization: Bearer <key>`. A successful response is a full JSON array keyed by unit ID and channel. Reconcile only successful snapshots. Draft ads are absent. A live record on an unbooked unit yields `publish` with source listing data. Resolve relative photo URLs against Glen’s origin. A signed active or future lease, paused ad or removed ad yields `withdraw` with null listing content. Reconcile previously managed entries missing from a subsequent successful snapshot as removals. Use a separate identifier namespace per owner. Internal Glen visibility is independent of the tracked external channels. Inventory excludes financial assumptions, tenants, messages and private documents.

The feed is a Glen integration contract. Partner mapping and downstream approval are required. Delivery, acceptance and actual takedown must be verified externally. The app does not claim portal acknowledgment.

## Stripe

Use a single operator's merchant account. All payments settle to that account. Do not enable this for unrelated landlords sharing a deployment. Set GLEN_DEMO=0 and configure the following through secret management or the local Compose environment.

- PUBLIC_URL should be the externally reachable HTTPS origin without a trailing slash.
- STRIPE_SECRET_KEY should begin with a Stripe test key during validation.
- STRIPE_WEBHOOK_SECRET should be the signing secret for the endpoint at PUBLIC_URL followed by /api/stripe-hook. Subscribe to checkout.session.completed and checkout.session.expired.

Restart the API after changing configuration. Validate checkout, expiration and signed event delivery in Stripe test mode before enabling real funds. Glen uses card Checkout with server-side amounts. Only a signed paid event matching the stored session, charge ID, amount and currency marks the charge paid. An open session prevents duplicate manual entry. A canceled browser checkout can be resumed until the session expires. Monitor delivery failures and reconcile missing events in Stripe.

## Before real deployment

Put the web port behind an HTTPS reverse proxy with rate limiting and a request size limit allowing 12 MiB. Restrict registration to the intended audience at the deployment boundary. Keep gRPC internal. Use private database networking, TLS for remote database connections, encrypted volumes and backups, monitoring, and malware scanning for user files. Listing photos are accessible to anyone with the image URL. Never upload private documents as photos. Keep document parsers updated and set CPU and memory limits for the API. Restrict access to backups of uploaded files and extracted text. Review session handling, privacy, financial controls, lease terms, regulatory obligations and incident response before inviting real tenants.
