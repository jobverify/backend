# Current ZS availability

On 19 December 2026, the configured public India listing endpoint returned
HTTP 200 with the exact branded "Application Maintenance | ZS" document
instead of JSON. The root jobs page returned the same document. The original
API response is preserved in `fixtures/maintenance-20261219.json.gz`.

The current source reader recognizes that complete, byte-exact document as a
publisher maintenance outage. It stops after the response, retains HTTP 200
and the original response receipt, and prohibits retries and lifecycle cleanup.
It does not convert the outage into an empty inventory or claim recovery.
Unreviewed HTML and changed documents remain contract errors.

The ordinary Jibe JSON mapping remains in use. Requests have manual redirects,
omitted credentials, bounded bodies, an absolute source deadline, and a per-read
deadline. Headers arriving after either deadline cannot qualify an HTTP result;
an in-budget physical denial survives cleanup-only expiry. Caller cancellation
retains its exact reason. The explicitly injected legacy `fetchJson` adapter is
preserved.

The source-local regression controls include actual streams, denied-body
cancellation, opaque caller reasons, successful-response deadline overruns,
strict response identity, and a clearly synthetic positive JSON compatibility
case. Detailed acquisition, replay and review records are under
`reports/scraper-fixes-20261218/zsassociates`.
