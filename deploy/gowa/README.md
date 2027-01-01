# GOWA for WhatsApp Channel alerts

In **Admin > WhatsApp alerts > Channel**, choose which newly published jobs to
send, set the daily time slots and minutes between posts, and edit the per-job
message using the live sample. Choose an interval in minutes or hours, or a daily
time in IST. Jobverify stores the settings, queue, and delivery history in
MongoDB. The backend starts GitHub Actions when an alert is due. Each run starts
GOWA for one eligible job using the paired session from PostgreSQL.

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

## 2. Configure GitHub Actions

Set `WHATSAPP_CHANNEL_ID` in the backend runtime and use that same Channel JID
in GitHub. Put **Jobverify scheduled WhatsApp alert** and **Jobverify GOWA
pairing check** on the repository's default branch. Set the backend's
`WHATSAPP_CHANNEL_ACTIONS_ENABLED` to `true`. The backend uses `GITHUB_REPO` and
its existing `GITHUB_PAT` with Actions write access to dispatch the workflow.

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `MONGO_URI` | Jobverify database with authenticated TLS and transactions |
| Secret | `GOWA_DB_URI` | The same dedicated PostgreSQL database used for pairing |
| Secret | `GOWA_BASIC_AUTH` | GOWA's `username:password` |
| Variable | `GOWA_DEVICE_ID` | Exact paired device slot ID |
| Variable | `WHATSAPP_CHANNEL_ID` | Same numeric Channel JID as the backend |
| Variable | `WHATSAPP_CHANNEL_ACTIONS_ENABLED` | `true` accepts scheduled dispatches from the backend |
| Variable | `WHATSAPP_CHANNEL_PUBLISH_ENABLED` | `true` permits delivery |

Apply the new collections and indexes with the existing `db:indexes:plan` and
`db:indexes:apply` commands before running the workflow. The backend stages jobs
in the queue using its existing alert outbox worker. With Cloudflare, enable
`CLOUDFLARE_MAINTENANCE_ENABLED` for this maintenance work. The publishing run
connects to the same MongoDB database and brings up GOWA on its own runner.

Open **Actions > Jobverify scheduled WhatsApp alert > Run workflow** with the
dispatch token blank for a read-only
preview of the saved queue. **Jobverify GOWA pairing check** verifies the paired
device. Both workflows use the same concurrency group to serialize GOWA access.

## 3. Save and enable Channel alerts

1. Open **Admin > WhatsApp alerts > Channel**. The backend uses its configured
   Channel ID automatically. Choose job filters or explicitly match all eligible jobs.
2. In **Publishing schedule**, choose **At an interval** and set the frequency
   and starting time, or choose **Every day** and set a daily time. Both clock
   fields use IST. The initial interval is every hour starting at `:07`.
3. Add at least one posting time slot in IST and set the minimum and maximum
   delay between jobs. Scheduled runs can post during these slots after the
   delay has elapsed. Overnight slots are supported.
4. Edit the message if needed and check the live sample. It renders a sample job
   with the same template as delivery.
5. Turn on **Enable channel alerts** and choose **Save channel settings** to start
   queuing eligible jobs from the publication feed. Check **Delivery logs** for
   results. Disable the switch and save to pause the queue.

Each scheduled run checks the posting window, interval, filters, and job
availability, then sends at most one due alert. GOWA starts when a job is due,
checks the paired account's role on the exact Channel, and stops after the
attempt. The backend reserves each occurrence once, and the workflow claims
that reservation before sending. The saved posting window is checked again at
send time to account for runner startup and queueing delays.

Definite rejections can retry on a future scheduled run. An uncertain send
stays in the logs for review. Clearing logs resets the visible history while
preserving receipts that prevent duplicate posts.
