# Jobverify WhatsApp Channel publisher

The Jobverify API now calls WAHA directly; n8n is optional. The current manual
digest editor remains available. WAHA is an unofficial WhatsApp Web integration.
Its successful HTTP response records provider acceptance, not delivery to every
follower. Live delivery must be checked after linking the account.

## Docker host

Use an always-on Linux Docker host with a DNS name pointing to it, available
ports 80/443, and capacity for WAHA's browser. WAHA recommends 2 CPUs and 4 GB RAM
for a single-session host. The Compose package pins WAHA 2026.11.1 and Caddy
2.11.9, the upstream releases checked on 20 December 2026.

1. Copy this directory to the host, copy `.env.example` to `.env`, and supply its
   four values. Generate independent random API/dashboard secrets, for example
   with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. Set `WAHA_HOSTNAME` to a DNS name such as `waha.your-domain.example` (no scheme).
   Run `docker compose config --quiet`, then `docker compose up -d`.
3. Access the dashboard only through an SSH tunnel:
   `ssh -L 3000:127.0.0.1:3000 user@your-server`. Open
   `http://localhost:3000/dashboard`, authenticate with the dashboard credentials
   and supply the API key if requested. The public HTTPS proxy exposes `/api/*`
   only; it does not expose the dashboard or Swagger.
4. Create/start the `default` session in WAHA. Link it using WhatsApp's Linked
   devices screen on the phone that administers the Jobverify Channel. Wait for
   `WORKING`. Session credentials persist in the `waha_sessions` Docker volume.
   Retain and back up this volume when upgrading; do not use `down -v`.
5. Configure **server-only** Jobverify environment values:

   ```dotenv
   WAHA_BASE_URL=https://waha.your-domain.example
   WAHA_API_KEY=<the same WAHA API key>
   WAHA_SESSION=default
   ```

   For Node, use the existing server environment/`.env` mechanism. For the
   Cloudflare API, put the origin and API key into Worker secrets and the session
   into a secret or variable. Redeploy/restart the API after changing them.
   The app rejects non-HTTPS origins except loopback HTTP outside production.
6. Apply the new model indexes through the existing safe index planning/apply
   workflow (`npm run db:indexes:plan`, review, `npm run db:indexes:apply`). Daily
   deduplication uses MongoDB's built-in primary key even before secondary indexes
   are created.
7. Open **Admin > WhatsApp digest**, refresh the connection, select Jobverify's
   owned/administered Channel, time and job count, then save. Daily automation
   starts disabled. Enable and save when ready. The default is 18:00 IST / 20 jobs.
   A changed schedule takes effect at its next future slot.
8. **Publish today's digest now** uses the saved settings and today's generated
   facts. It shares the day's receipts with scheduled publishing. Edits to the
   preview text below remain manual-copy drafts.

## Cloudflare deployment choices

The existing **Jobverify Cloudflare Worker already runs the publisher** in its
minute maintenance. It can call the HTTPS WAHA host above, including a host exposed
through Cloudflare Tunnel instead of Caddy. A Tunnel host must remain running.

WAHA itself cannot run inside ordinary Workers/Pages. **Cloudflare Containers can
run it**, but Containers require Workers Paid and additional CPU/memory/disk usage
charges. This Compose file targets Docker and is not a Cloudflare Containers
deployment manifest.

Container disks are ephemeral across restarts. For a Containers deployment,
use a separately provisioned supported persistent session database (prefer
PostgreSQL) or implement and validate an appropriate filesystem snapshot recovery
strategy. Do not assume the existing Jobverify MongoDB credentials can be reused:
WAHA creates separate databases and needs its own permissions; MongoDB session
storage is deprecated and is unsupported by the GOWS engine. R2 media storage
alone does not persist linked-device authentication. Configure one stable
container instance/session and validate reconnect/restart recovery before enabling
the daily schedule. No paid Cloudflare resources are provisioned by this package.

References: [Cloudflare Containers pricing](https://developers.cloudflare.com/containers/platform/pricing/),
[container persistence](https://developers.cloudflare.com/containers/faq/),
[WAHA session storage](https://waha.devlike.pro/docs/how-to/storages/).

## Delivery and recovery

- Node and Cloudflare can both run maintenance: the singleton MongoDB lease and
  atomic part transition protect the actual send. Each pass sends at most one
  part; remaining parts continue on subsequent minute passes.
- Batches retain immutable post snapshots and a primary key of Channel ID plus
  IST date. Successful parts are never automatically replayed. An empty digest
  is recorded for the day without publishing a placeholder post.
- HTTP 429 is retried with a 1–5 minute delay, at most three attempts. Other
  explicit request rejections stop the batch as failed. Network failures, 5xx,
  unreadable success responses or interrupted sends become **Needs review**.
- For **Needs review**, inspect the Channel directly. There is deliberately no
  automatic or blind retry of content WAHA may have already accepted. Future
  daily digests can still run. The authenticated status endpoint includes
  per-part provider IDs for reconciliation.
- A settings save conflicts with an active publishing lease. Once it finishes,
  saving a new revision cancels remaining old-revision parts when recovered.
  Completed receipts remain retained for deduplication.
- Rotating the API key requires updating both WAHA and Jobverify. Do not rotate
  the WhatsApp linked-device session during an active send.

## API and verification

Admin-only, existing CSRF protection applies to mutations:

- `GET /api/admin/whatsapp-channel`: redacted settings, connection and 20 batches.
- `PUT /api/admin/whatsapp-channel`: `{ enabled, channelId, time, limit }`.
- `POST /api/admin/whatsapp-channel/publish`: `{}`; no arbitrary text/recipient.

Focused backend verification:
`node --test test/wahaProvider.test.js test/whatsappChannel.test.js test/whatsappChannelHttp.test.js test/whatsappDigest.test.js test/whatsappDigestHttp.test.js`.
Browser verification uses mocked APIs, so it never sends WhatsApp messages.

WAHA contract references: [Channels](https://waha.devlike.pro/docs/how-to/channels/),
[OpenAPI](https://waha.devlike.pro/swagger/openapi.json),
[blocking considerations](https://waha.devlike.pro/docs/overview/how-to-avoid-blocking/).
