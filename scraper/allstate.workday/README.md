# Allstate public India inventory

The scraper reads the employer's public careers page, its declared organization
2030 and external Workday feed, the explicit India facet, and every returned
own detail page. It retains complete native descriptions, typed country fields,
publication state, requisition identity and the same-requisition Workday link.
The current collection checks native publication and closing dates, rejecting
future publications, expired roles and malformed date values even if another
status field still says the role is open. Native closing dates are retained.

The December 6 search deployment uses CWS `4.5.4-319`. Review against the prior
complete client bodies found unchanged core/Select2 programs and one jobs-client
change: displayed facet tags split on the first colon rather than every colon.
The employer, feed facets, pagination and role-data contract are unchanged.
All three complete client bodies are checked on opening and closing reads.

The December 18 deployment retains those recruiting callbacks and client URL
versions, updates its consent script plan and map key, and changes the jobs
client to build clear-selection links with DOM calls. Its exact declaration plan
and reviewed client hash are retained separately from December 6. Opening and
closing checks must use the same reviewed deployment; neither can borrow the
other deployment's client hash.

The search declaration plan still checks script order, activation attributes and
all other inline content. Only the nonnegative numeric `queueTime` and
`applicationTime` literals in the standalone New Relic info assignment are
normalized. Computed expressions, altered telemetry identity, extra code and
unreviewed client versions remain rejected. No JavaScript is evaluated.

The final raw API census follows all own detail reads and closing publisher/client
checks. Counts, page sizes, unique identities and every raw field must reconcile.
Only a complete current collection without held records or caller truncation
may set `sourceScopeComplete` and `lifecycleCleanupAllowed` true. This applies to
the configured public India feed; whole-company and private inventory totals
remain unasserted. Historical fixtures retain their prior scope limitations.

The fixture `current-collection-20261206.json.gz` consists of nine genuine public
responses. Repeated rounds and mutations in tests are simulated. Fresh registered
execution with the default transport and an exact ordered replay establish live
repair evidence separately. No database writes, application submissions or local
models are part of validation. Local checks run under the shared CPU/RAM guard.
