# Thoughtworks public careers collector

`script.js` exports the registered collector and a separately testable corporate
stage. `currentCollection20261206.js` reconciles the official careersv2 feed with
Thoughtworks' declared Ashby application tenant and public posting API.

Every collection checks the active corporate producer, complete declared AEM
program bytes, UUID job identities, all native postal countries and assigned
addresses, complete India role descriptions, publication dates, and same-role
native applications. Closing reads repeat the selected corporate details,
applications, producer programs, and both inventories. Requests are bounded,
read-only, and stop on an access denial or source contract change.

Ashby's editor includes some legacy HTML as encoded paragraph text. A bounded
comparison projection reconstructs those paragraphs and compares all visible
criteria with the corporate HTML. Original corporate and native descriptions
remain in the result/evidence; publisher scripts are never executed. A
conflicting corporate/native work-mode label produces `remoteStatus: null` and
retains both labels. Corporate `updatedAt`, native `publishedAt`, corporate job
functions, and ATS departments remain separate fields.

Completeness covers the currently reconciled corporate/Ashby public inventory.
It does not assert a whole-company vacancy total. Empty boards and collections
without an India role currently require a separate application/empty-state
qualification and fail closed. Output limits also prevent lifecycle cleanup.
Registry counts remain unknown until each run produces its evidence.

The December 6 genuine fixture contains 11 opening public responses, 39 listed
roles, and two India roles. The November 28 fixture continues to exercise the
historical corporate component and its explicit partial-result behavior. Run:

```text
node --test --test-concurrency=1 scraper/thoughtworks/currentNative20261128.test.js scraper/thoughtworks/currentReconciliation20261206.test.js
```

Do not execute the scraper CLI for fixture tests: the CLI can persist jobs.
