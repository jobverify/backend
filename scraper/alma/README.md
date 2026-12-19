# Alma careers migration

The current Alma careers page announces its Spring Health migration and links
to Spring Health's open-role inventory. The registered collector follows that
current route instead of the retired Alma Greenhouse board.

The collector checks the active Alma handoff, complete parent jobs programs,
complete corporate/native membership, all assigned locations, and selected
native applications. Opening and closing inventory and application reads must
agree. Publisher programs are read as data and never executed.

The December 6 evidence contains 115 parent listings: 106 corporate Ashby
postings and nine clinical-network records. Six corporate postings explicitly
name Alma in their title or department; seven additional descriptions name
Alma. These observations are preserved separately from a claim about complete
Alma coverage.

The current shared-role boundary remains uncertain, and one Alma-affiliated
remote role has no explicit country in its API, job page, or application data.
The source therefore reports a coverage gap and forbids lifecycle cleanup. It
does not certify an empty India inventory. An explicitly located India role can
be retained with its original description, native Spring Health employer, Alma
affiliation, and the source coverage hold.

Run the persistence-free fixture checks with:

```text
node --test scraper/alma/currentMigration20261206.test.js
```

The fixture retains genuine public response bytes. Tests mutate copies only to
exercise contract changes, access denials, cancellation, and future India-role
mapping. Do not use the scraper CLI for testing; it can persist jobs.
