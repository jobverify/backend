# Aptech public careers collector

The current site serves rendered HTML with new page titles and redirects the
declared careers route to `/careers-with-aptech/`. The former empty React-shell
check rejected this official publisher before reaching its vacancy data.

The current collection verifies the employer homepage, active careers handoff,
canonical careers page, and exact declared client and stylesheet bodies. The
reviewed client reads `https://api.aptech-worldwide.com/careers/getlist` once and
renders the complete `Careers` array. It has no vacancy pagination or additional
detail endpoint. The role modal renders all four original description fields
after DOMPurify sanitization, and its application anchor is a role-specific
`mailto:` URL. Downloaded programs are inspected as data and never executed.

`currentProfile20261206.json` records the reviewed client, styles and relevant
function ranges. The genuine response fixture retains complete response bytes.
The response renderers map every record; a missing array, malformed envelope or
duplicate identifier cannot be treated as an empty response. The collector
compares opening, closing and final complete records, including all criteria and
publication metadata. Original publication dates are preserved.

Location strings are preserved. Exact city names from the existing project city
map can establish the project's India location scope; this is explicitly recorded
as city-derived country evidence, not a publisher-supplied country field. Explicit
foreign countries, contradictory country labels, unknown locations, unreviewed
criteria markup, application mailboxes or employer/publication states are handled
separately. Unknown or conflicting records remain held. No arbitrary location is
automatically suffixed with India. Multiple advertised cities remain separate.

Full recovery applies to the declared public board, not all company recruitment.
Sampling and unresolved records retain a coverage and lifecycle cleanup hold.
Current live observations contain eight roles; this count is verification evidence,
not a constant in the collector. The existing eligibility filters still determine
which acquired roles are publishable.

Public GETs omit credentials, handle the exact declared careers redirect manually,
and are paced and bounded by request, body, total-byte and source-time limits.
Access denials and caller cancellation stop acquisition. The historical injected
shell tests remain available separately from the current publisher profile.

Run the focused offline suite with:

```text
node --test --test-concurrency=1 scraper/aptech/currentMigration20261206.test.js scraper-support/tests/aptechScript.test.js scraper-support/tests/aptechCatalog.test.js
```

The review and verification helpers import the registered source without invoking
its standalone database-writing CLI. They run under the shared CPU/RAM guard.
