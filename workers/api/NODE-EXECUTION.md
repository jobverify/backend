# Optional Node execution runner

The API Worker can delegate job verification, browser auto-apply and administrator
pipeline routes to a separately hosted Node process. No runner is provisioned or
enabled by this change. Existing Worker behavior remains the default.

## Prepare the runner

Use the same backend revision, Node 24, MongoDB database, JWT secret, frontend
origin allowlist and integration settings as the API. Install dependencies using
the existing backend lockfile and install Playwright's Chromium browser and its
OS dependencies on the runner. Provide persistent storage for local pipeline
runs and keep one runner process for local pipeline ownership. Follow the existing
verification, auto-apply and pipeline configuration documentation for provider
credentials and execution limits.

Set these runner environment variables through the hosting provider's private
configuration:

```dotenv
NODE_ENV=production
NODE_EXECUTION_RUNNER=true
NODE_EXECUTION_FEATURES=verification,auto-apply,pipeline
NODE_EXECUTION_SECRET=<new-private-random-credential-at-least-32-characters>
JOB_VERIFICATION_ENABLED=true
AUTO_APPLY_ENABLED=true
PIPELINE_LOCAL_ENABLED=true
PUBLIC_API_ORIGIN=https://api.jobverify.in
FRONTEND_ORIGIN=https://www.jobverify.in
CORS_ORIGIN=https://www.jobverify.in
PORT=<runner-listening-port>
```

Retain all other required backend settings, including Turnstile configuration.
`PUBLIC_API_ORIGIN` stays the public API origin. The relay secret must differ from
the JWT and email-relay secrets. Set the same `NODE_EXECUTION_FEATURES` selection
on both the runner and Worker. Configure `TRUST_PROXY` for the actual hosting
proxy chain and verify that different client IPs retain separate rate limits.
Do not trust arbitrary visitor-supplied forwarding headers at the hosting ingress.

Start the process with `node server.js` behind HTTPS at a separate origin, for
example `https://runner.example.com`. The configured runner URL must have no path,
credentials, query or fragment and must differ from the public API origin.
Readiness must return 200 at `/ready`; `/health` only establishes process health.

Runner mode exposes health/readiness plus the selected feature route groups. Every
feature request requires the private relay header. Normal member authentication,
administrator roles, CSRF checks and rate limits still apply. Other application
routes return 404. Its background loops start only for the selected features;
unselected queues and pipeline recovery remain untouched. They do not duplicate alert delivery, resume recovery, scraper scheduling
or the Worker's hourly maintenance.

## Select Worker routes

Add the same private credential using `npx wrangler secret put NODE_EXECUTION_SECRET`
from `workers/api`. Set these ordinary Worker variables in the deployment's
configuration after the runner is healthy:

```json
"NODE_EXECUTION_ORIGIN": "https://runner.example.com",
"NODE_EXECUTION_FEATURES": "verification,auto-apply,pipeline"
```

Select any comma-separated subset, with the identical selection on the Node runner:

| Feature | Delegated route group |
| --- | --- |
| `verification` | `/api/job-verifications` |
| `auto-apply` | `/api/user/auto-apply` |
| `pipeline` | `/api/admin/pipeline` |

Keep the Worker's `JOB_VERIFICATION_ENABLED`, `AUTO_APPLY_ENABLED` and
`PIPELINE_LOCAL_ENABLED` values **false**. They control execution inside the
Worker and cannot enable Node APIs there. Public site settings and assistant
capabilities recognize delegated verification. Selecting `pipeline` also moves
pipeline-recovery ownership off Worker maintenance. Saved scraper scheduling can
continue dispatching its existing GitHub workflows from the Worker.

Run `npm run check` and `npm run test:runtime` locally, then use the deployment's
normal review and release process. No DNS change to the public API is needed.
Check signed-in verifier submission/status, auto-apply confirmation and queue
status, administrator pipeline controls and an archive download. Check that a
direct runner request without the relay credential receives 403 and that unrelated
runner API routes return 404. Never put the relay credential in browser settings,
URLs, logs or screenshots.

The relay preserves request bodies, session cookies, CSRF and response streams.
It allows 30 seconds for response headers; archive bodies continue streaming
afterward. Redirects and connection failures return an uncached 503. Mutations are
sent once: after an uncertain failure, inspect the operation's status before
submitting again. The response body is forwarded as a native stream, following
[Cloudflare's streaming guidance](https://developers.cloudflare.com/workers/runtime-apis/streams/).

## Disable or move the runner

Stop accepting new local pipeline work, drain active work and stop the runner
before clearing `NODE_EXECUTION_FEATURES` and deploying the Worker configuration.
Do not restore Worker pipeline recovery while a Node pipeline is still running.
Verification and auto-apply then return to their existing disabled Worker behavior;
pipeline controls return to GitHub execution, and local archives remain on the
runner's storage. Stop the old runner before starting a replacement. Keep MongoDB
reports, queue records, receipts and local archives; this feature requires no
collection purge or data migration.
