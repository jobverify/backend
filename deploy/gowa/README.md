# GOWA for WhatsApp Channel alerts

In **Admin > WhatsApp alerts > Channel**, choose which newly published jobs to
send, set the daily time slots and minutes between posts, and edit the per-job
message using the live sample. GOWA reuses the paired WhatsApp session stored in
PostgreSQL. Jobverify stores the queue and delivery history in MongoDB.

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
```

You can also pair using [a private Codespace](ONLINE.md). Use the same PostgreSQL
database and device ID when moving the paired account. Stop the pairing instance
without logging out before starting the publishing instance. One GOWA instance
owns the saved session at a time.

## 2. Connect the backend scheduler

Run the paired GOWA service continuously on a host the backend can reach. For
a Node backend on the same host, use the Compose loopback port. A Cloudflare API
Worker uses an authenticated HTTPS origin. Restrict that origin to the GOWA
provider paths `/app/info`, `/devices/<device-id>/status`, `/newsletter/info`,
and `/send/message`, and keep GOWA Basic Auth enabled.

Set these values in the backend runtime environment.

| Variable | Value |
| --- | --- |
| `GOWA_BASE_URL` | `http://127.0.0.1:3000` on the same host or the protected HTTPS origin |
| `GOWA_BASIC_AUTH` | Paired GOWA instance's `username:password` |
| `GOWA_DEVICE_ID` | Exact paired device slot ID |
| `WHATSAPP_CHANNEL_ID` | Allowed numeric Channel JID |
| `WHATSAPP_CHANNEL_PUBLISH_ENABLED` | Set to `true` when the backend may deliver alerts |

Apply the new collections and indexes with the existing `db:indexes:plan` and
`db:indexes:apply` commands before deploying to the Worker. MongoDB needs replica
set or Atlas transaction support. The full Node server checks for due alerts
every 15 seconds. The API Worker uses its existing one-minute maintenance trigger
with `CLOUDFLARE_MAINTENANCE_ENABLED=true`. Put the GOWA credentials on whichever
runtime owns publishing.

The GitHub workflow is now an on-demand pairing check. Update it on the default
branch and let any running daily digest finish before starting the continuous
GOWA service. To run the pairing check later, first stop the publishing
instance. The check uses `GOWA_DB_URI` and `GOWA_BASIC_AUTH` from Actions secrets
and `GOWA_DEVICE_ID` from Actions variables.

## 3. Save and enable Channel alerts

1. Open **Admin > WhatsApp alerts > Channel** and use the configured numeric
   Channel ID. Choose job filters or explicitly match all eligible jobs.
2. Add at least one time slot in IST and set the minimum and maximum interval
   in minutes. Overnight slots are supported. With zero slots, the queue waits.
3. Edit the message if needed and check the live sample. It renders a sample job
   with the same template as delivery.
4. Turn on **Enable channel alerts** and choose **Save channel settings** to start
   queuing eligible jobs from the publication feed. Check **Delivery logs** for
   results. Disable the switch and save to pause the queue.

The scheduler rechecks job availability and the saved filters before sending.
Each send verifies the paired connection and the account's role on the exact
Channel. Definite rejections can retry. An uncertain send stays in the logs for
review. Clearing logs resets the visible history while preserving receipts that
prevent duplicate posts.
