# Datafold current inventory

The registered source follows the current careers page and reconciles every
listed native role with its full description, compensation, publication state,
employer, work country and applicant country. It also reads the exact anonymous
board and compensation queries declared by the corporate page. Both query
snapshots and final corporate/native inventory reads must agree.

The December 6 live evidence contains two roles with explicit USA work and
applicant countries. A complete India-empty result is qualified from that
employer-declared public inventory. It does not assert company-wide hiring or
execution of browser code, application forms or screening questions.

Corporate social profile links are recognized only in employer `sameAs` fields;
primary publisher identities remain tied to Datafold. Current job URL constants
and title markup are traced to the same native records. Unrelated consent,
analytics and navigation reads are distinguished from mutable job-request and
job-record dependencies. External script declarations are retained as data and
never executed by the collector.

`createDatafoldProjectionScraper` preserves the historical acquisition stage for
regression checks. Its separate coverage/cleanup restrictions remain intact.
The default `createDatafoldScraper` adds the backend reconciliation before it
qualifies completeness. A blocked query, changed inventory, unknown country or
caller limit cannot silently certify zero vacancies.

Persistence-free current checks:

```text
node --test --test-concurrency=1 scraper/datafold/currentAuthority20261206.test.js scraper/datafold/currentCompleteInventory20261206.test.js
```

Fixtures contain genuine public response bytes; mutations are test copies.
The CLI can persist jobs and is not used for verification.
