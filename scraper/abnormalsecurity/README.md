# Abnormal current public recruitment

The archived failure used the retired Greenhouse board and a removed numeric
corporate detail URL. The current employer publishes UUID-based roles through
Ashby under `abnormal.ai`.

The collector follows the active employer homepage → careers → open-roles path.
It compares every rendered corporate role card and literal Flight record with
the complete Ashby posting response. Explicit native postal countries determine
India scope. For every selected role it reconciles the corporate page's complete
visible criteria with that exact native application, including tenant, role ID,
publication state, title, location, secondary locations and employment type.
Closing detail/application reads and a final listing/API read must agree.

The corporate department and the ATS department are separate native taxonomies.
Both are retained. Generic India locations do not become Mumbai workplaces merely
because the API supplies a Mumbai postal address. Native descriptions, location
records and timestamps are retained; `publishedAt` is not relabeled as the first
ever posting date, and corporate `updatedAt` is not used as publication time.

The returned evidence describes the employer-declared public board. It does not
assert a whole-company vacancy total. Missing or conflicting role evidence and
caller limits retain a coverage hold. HTTP failures stop collection; an empty or
unreadable surface is never silently converted to a verified zero. Live reads are
credential-free GETs with bounded origins, requests, bytes and deadlines.

`test-data/current-native-20261206.json.gz` contains sixteen genuine HTTP200
responses captured on December 6: the employer pages, public API, and six paired
corporate/application details. Its response bytes and SHA-256 digests are retained.
Unit tests replay that opening fixture for repeatable mutations; they do not claim
independently captured closing observations. A separate registered live capture
and exact network-free replay validate the deployed registry path without writes.

The shared literal Flight decoder explicitly supports completed empty `X`/`C`
async streams for this source. It keeps those streams opaque and rejects missing,
reused or nonempty stream records. Existing Kula callers retain their old behavior.
React's [client protocol implementation](https://github.com/facebook/react/blob/main/packages/react-client/src/ReactFlightClient.js)
defines those control records.

From the workspace root, run the focused checks through the resource guard:

```powershell
python -X utf8 output/scraper_resource_guard.py -- node --test --test-concurrency=1 backend/scraper/abnormalsecurity/currentMigration20261206.test.js backend/scraper-support/tests/literalFlightEmptyStreams20261206.test.js backend/scraper-support/tests/kulaFlight.test.js
```

The guard stops owned processes at 90% CPU or memory and resumes only after two
readings below 85%. These checks run no local model and perform no database writes
or application submissions.
