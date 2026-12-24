# Operating Glen

Use Docker Compose v2 from the repository root. The build uses BuildKit to compile the React app and Go server. The API container runs as a non-root user. PostgreSQL uses a named volume and binds to loopback on the host.

```sh
docker compose up -d --build --wait
docker compose ps
docker compose logs --tail=100 api
```

The web app listens on port 3000 by default. Compose reads the root .env file. Set WEB_PORT or PG_LOCAL_PORT to override the published ports. Change DB_PASSWORD before creating a database. Changing the variable later does not change the database user's password.

In standard mode, browser sign-in issues a random seven-day HttpOnly, SameSite=Lax cookie. PostgreSQL stores the session digest. Signing out revokes the session, and password changes invalidate older sessions and recovery codes. Browser writes to /api use the X-Glen header. Serve the app and API from the same origin. Set PUBLIC_URL to the HTTPS origin in production and ensure the trusted proxy overwrites X-Forwarded-Proto. Verify the Secure cookie flag after deployment.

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

## Private access

Use a dedicated database with migrations through 019. Stop all older instances before enabling private mode. Back up first and verify recovery in isolation. This build pins the private setting and the key digest at first private startup. Reverting the settings or supplying a different key prevents startup. Never run a legacy binary against a private database.

Set GLEN_PRIVATE=1, GLEN_DEMO=0 and PUBLIC_URL to the external HTTPS origin. Supply GLEN_MFA_KEY from a secret store. Generate it once with `openssl rand -base64 32` and back it up securely apart from the database. Do not put it in source control, tickets or chat. Do not regenerate on restart. Authenticator seeds are encrypted using this key. There is no automatic key rotation. HTTP origins are accepted only for localhost and 127.0.0.1 testing. Restrict direct access to the application port and use a trusted TLS proxy with rate limits.

Use an authorized operator terminal on the application host. These commands show separate administrative actions. Replace the example email with the verified address, preserving case.

| Action | Command |
| --- | --- |
| New account | `docker compose exec api ./glen-api invite person@example.org` |
| Existing account, expired invitation or replaced authenticator | `docker compose exec api ./glen-api reenroll person@example.org` |
| Disable access and revoke inventory key | `docker compose exec api ./glen-api suspend person@example.org` |

1. Verify identity independently. Deliver the generated setup code privately. Anyone holding it and the email can see the enrollment key until setup completes or the code expires in 24 hours. Reissue immediately after suspected exposure. Glen sends no email.
2. Choose **Set up private access** on the login page, provide email and setup code, scan the QR code or enter its key in a TOTP app, and confirm the six-digit code. New accounts set a 12–72 byte password. Existing accounts require their current password. Rental invitations remain separate.
3. Generate a recovery code in Settings and store it offline. A password reset still requires the authenticator for sign-in. Reenrollment revokes sessions and replaces the device key. It does not recover a forgotten password. Verify the recovery procedure before moving any live records.
4. Confirm both manager and renter sign-ins, suspension and restore on a staging copy. Private browser sessions expire after 12 hours. Eight failed verifications in a ten-minute window temporarily block verification. The access_log table records operator actions, enrollments, sign-ins and failed account verifications.

Private mode disables open signup, demo sessions, the legacy gRPC server, /v1 and user bearer authentication. Images require sign-in. Listing feed keys remain separate, so test integrations before relying on image sharing. These controls do not provide delegated staff roles or a security certification.

## Migrations and backups

New databases run all files under backend/migrations in filename order. For existing databases, stop writes and back up first. Apply only the missing migrations, in order, once. For an installation already on 016_complexes.sql, run 017_listing_age.sql then 018_rent_destinations.sql and 019_rent_ach.sql between backup and restart. Check that you can restore backups in isolation.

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
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/013_access.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/014_reviews.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/015_performance.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/016_complexes.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/017_listing_age.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/018_rent_destinations.sql
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U glen_user glen < backend/migrations/019_rent_ach.sql
docker compose up -d --build api
```

Keep backups encrypted and outside the source tree. They contain personal information and lease documents. Use `docker compose stop` to stop services while preserving data.

## Sale lookup

The authenticated /api/sales endpoint queries Connecticut OPM or NYC Finance over HTTPS. Allow outbound connections to data.ct.gov and data.cityofnewyork.us. To enable additional US addresses, set RENTCAST_API_KEY on the server and allow api.rentcast.io. Requests may incur provider fees. Restrict access and rate-limit the route before enabling a paid key. The demo uses only the free public feeds. Glen sends the address only when the owner requests a lookup. Mortgage terms and valuation history stay in the private database.

## Address suggestions

The authenticated `POST /api/onboarding` endpoint accepts `kind` `"suggest"` with `address` and returns a JSON array of U.S. address candidates. Set `GLEN_PHOTON_URL` to a complete, trusted Photon endpoint URL (passed through `docker-compose.yml`).

- **Default behavior:** External typeahead is off by default. Private (`GLEN_PRIVATE=1`) and production deployments must configure a dedicated or self-hosted Photon instance, or leave `GLEN_PHOTON_URL` empty to keep typeahead disabled.
- **Demo fallback:** The public Photon endpoint (`https://photon.komoot.io/api/`) is used only as an occasional fallback for non-private `GLEN_DEMO=1` instances. Do not send private or production traffic to the public server; follow [Photon's usage policy](https://photon.komoot.io/) and self-host for private or sustained traffic.
- **Data flow and fallback:** Typed address text is sent to the configured Photon endpoint as you type only when suggestions are enabled. Explicit `kind` `"address"` lookup via the U.S. Census geocoder (`geocoding.geo.census.gov`) and manual address entry remain available regardless.
- **Attribution:** Photon results derive from OpenStreetMap data (© OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)).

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
