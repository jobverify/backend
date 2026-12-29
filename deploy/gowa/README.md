# GOWA with GitHub Actions

This batch proof of concept starts GOWA on a GitHub runner, reconnects a paired account, prepares today's Jobverify digest, publishes it and stops. A computer is needed for the initial pairing; it can be switched off afterwards. PostgreSQL keeps the WhatsApp session between runs. MongoDB keeps Jobverify's job data and delivery receipts.

Publishing and the daily trigger are **off by default**. The GOWA integration is unofficial. A successful local/unit test does not prove WhatsApp reconnects reliably on hosted runners; complete the controlled live checks below before enabling the daily job.

## 1. Pair once

Use a **fresh, dedicated PostgreSQL database** for GOWA, with a direct/unpooled connection URI and `sslmode=verify-full` for a remote database. A managed database with a suitable free allowance can be used; this change does not provision one. GOWA v10.8.0 initializes its own schema. Do not point it at an existing older installation without its documented backup/migration procedure.

From this backend repository in PowerShell:

```powershell
Copy-Item deploy/gowa/.env.example deploy/gowa/.env
# Edit deploy/gowa/.env locally before starting the container.
docker compose --env-file deploy/gowa/.env -f deploy/gowa/compose.yaml up -d
```

Open <http://127.0.0.1:3000> and sign in with the username/password from `GOWA_BASIC_AUTH`. Create a device slot named `jobverify-channel`, choose QR login, and scan it from **WhatsApp > Linked devices** using the account that owns/administers the target Channel. Record the exact device ID as `GOWA_DEVICE_ID` in the local env file. Pairing and account approval happen in WhatsApp; the workflow never generates or uploads a QR code.

Find the Channel's numeric JID, ending in `@newsletter`. The authenticated GOWA endpoint `GET /user/my/newsletters` returns it in `results.data[].id` (pass `X-Device-Id` and Basic Auth). This local command lists only administered Channels, without printing the account session:

```powershell
node --env-file=deploy/gowa/.env --input-type=module -e "const r=await fetch('http://127.0.0.1:3000/user/my/newsletters',{headers:{Authorization:'Basic '+Buffer.from(process.env.GOWA_BASIC_AUTH).toString('base64'),'X-Device-Id':process.env.GOWA_DEVICE_ID}});const b=await r.json();if(!r.ok||b.code!=='SUCCESS')throw Error('Cannot list Channels');console.table(b.results.data.filter(c=>['owner','admin'].includes(c.viewer_metadata?.role)).map(c=>({id:c.id,name:c.thread_metadata?.name?.text})));"
```

Set `WHATSAPP_CHANNEL_ID` to that JID. An invite URL, phone number, group or Status destination is rejected. Check the linked connection:

```powershell
node --env-file=deploy/gowa/.env scripts/whatsapp-channel-gowa.js check
docker compose --env-file deploy/gowa/.env -f deploy/gowa/compose.yaml down
```

**Stop the local container before any workflow run.** Only one GOWA instance may use this database. Stopping disconnects; do not click logout, delete the device slot, or revoke the linked device on the phone. Those actions invalidate the saved session. Local volumes retain QR/UI files locally; they are never copied to GitHub. Text-only workflow runs use ephemeral filesystem storage with media downloads, auto replies, reads, webhooks, UI and MCP disabled; sessions, device registry and message history are explicitly stored in PostgreSQL.

## 2. Configure GitHub

Put the workflow and its backend files on the repository's **default branch**. It rejects dispatches from other branches. Configure **Settings > Secrets and variables > Actions**:

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `GOWA_DB_URI` | Same dedicated PostgreSQL URI used for pairing |
| Secret | `GOWA_BASIC_AUTH` | Same `username:password` (16+ password characters; no spaces, colon or comma in the password) |
| Secret | `MONGO_URI` | Jobverify MongoDB connection with authenticated, verified TLS and access to jobs/site settings and the two WhatsApp publishing collections |
| Variable | `GOWA_DEVICE_ID` | Exact paired device slot ID |
| Variable | `WHATSAPP_CHANNEL_ID` | The allowed numeric Channel JID |
| Variable | `WHATSAPP_CHANNEL_PUBLISH_ENABLED` | `false` initially; explicit send gate |
| Variable | `WHATSAPP_CHANNEL_ACTIONS_ENABLED` | `false` initially; daily trigger gate |

The databases must accept the runner's network connection. Use approved network access for your database provider. GOWA needs schema creation/migration rights in its dedicated database. The Jobverify MongoDB database must support transactions (replica set/Atlas), and the existing jobs `createdAt` index must be deployed as it is for the admin digest. Apply normal application indexes through the existing index tooling, separately from this workflow. The CLI disables automatic collection/index creation, including in preview.

If the earlier WAHA integration was configured, disable its server daily publishing in **Admin > WhatsApp digest**. Leave it disabled while using Actions. The workflow refuses an enabled server scheduler or a saved destination different from the allowlist. On the first explicit publish, it initializes an empty destination with the existing default of 20 jobs. It otherwise uses the saved job limit. The admin delivery history shows the same receipts; its WAHA connection indicator and server time controls do not represent the temporary GOWA connection or Actions schedule.

## 3. Controlled check and activation

1. Open **Actions > Jobverify WhatsApp Channel > Run workflow**, leave `publish` unchecked, and run on the default branch. Success prints a JSON preview with today's IST date, eligible job count, post count and any saved receipt status. It sends nothing and writes no settings/receipts. Use the existing admin digest preview to read the canonical post text.
2. Set `WHATSAPP_CHANNEL_PUBLISH_ENABLED=true`. Run manually with `publish` checked. This publishes the **real current day's digest to the configured Channel**. Use a Channel you control for this check. Empty digests are recorded without a message.
3. Inspect that Channel on the phone and verify every expected part and its saved message ID/history. Run again with `publish` checked to verify it returns the same completed receipt without another post. The first run's content snapshot is retained even if new jobs arrive later.
4. After the controlled check, set `WHATSAPP_CHANNEL_ACTIONS_ENABLED=true` to enable the daily **18:07 IST** run (`37 12 * * *` UTC). GitHub can delay or drop scheduled jobs; it is not an exact-time scheduler. A delayed run uses the current IST day, and an in-flight run stops at IST midnight. There is no historical backfill.

To stop daily runs, set `WHATSAPP_CHANNEL_ACTIONS_ENABLED=false`. To block every new publishing invocation, also set `WHATSAPP_CHANNEL_PUBLISH_ENABLED=false`. Variable changes apply to subsequent runs; allow an already-running job to finish or cancel it and inspect any interrupted part before continuing.

The job has a ten-minute limit and one shared concurrency group. The send loop has a three-minute budget and fifty-part cap. Each request is bounded and each part uses a stable idempotency key. MongoDB's primary key and shared lease serialize delivery; each batch has an immutable executor so the older WAHA recovery loop cannot take it over. No session cache, artifact upload, keepalive workflow, public GOWA endpoint or Cloudflare deployment is involved.

## Recovery

| Result | Action |
| --- | --- |
| `sent` / `empty` | Complete. Re-running today does not create another digest. |
| `queued`, `rate_limited` | Job exits nonzero with `nextAttemptAt`. Wait until then and rerun on the same IST day; confirmed parts remain sent. At most three explicit 429 attempts are allowed per part. |
| `uncertain` / interrupted in-flight part | Check the actual Channel and saved receipt. There is no automatic resend/reset. Do not delete its receipt to make the job green. |
| `uncertain`, `send_window_ended` | The transaction completed after midnight/the invocation budget. No POST was started after that guard failed; the in-flight part stays held conservatively for inspection. |
| `failed` / `skipped` | Check permissions/settings and delivery history. Terminal receipts stay held for that Channel/day. |
| Not ready / authentication / version / database failure | Fix pairing/configuration, stop other GOWA instances, then preview again. Provider bodies and container logs are intentionally suppressed. Never publish session dumps for troubleshooting. |

Unfinished parts are continued only on the same IST day. An old queued batch remains in history rather than silently posting stale content. A cancellation can interrupt a network send before its acknowledgement is saved; the next run holds it as uncertain. Exactly-once delivery cannot be guaranteed across WhatsApp/network failures.

For local preview with a running paired container, fill the same MongoDB/Channel fields in the ignored `deploy/gowa/.env` and run:

```powershell
node --env-file=deploy/gowa/.env scripts/whatsapp-channel-actions.js preview
```

## Runtime and hosting limits

GitHub-hosted jobs get a fresh VM; the external PostgreSQL state is required. Ordinary Cloudflare Workers cannot launch the unchanged GOWA native executable. This workflow is a bounded integration proof of concept, not a guaranteed free production host. GitHub Actions allowance/billing and acceptable uses apply, including restrictions on use as part of a serverless application. Review those terms for ongoing production operation. Keep the two switches off until the live proof succeeds.

References checked 2026-12-20: [GOWA release](https://github.com/aldinokemal/go-whatsapp-web-multidevice/releases/tag/v10.8.0), [GOWA API](https://github.com/aldinokemal/go-whatsapp-web-multidevice/blob/main/docs/openapi.yaml), [PostgreSQL setup](https://github.com/aldinokemal/go-whatsapp-web-multidevice/blob/main/docs/neon.md), [GitHub hosted runners](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners), [scheduled events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [Actions terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features#actions), [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
