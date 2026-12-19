# Island public careers collection

The default `script.js` entrypoint reads Island's current corporate recruiting
handoff, both public collections on `/careers`, and every published own role.
It supports the declared Comeet and Greenhouse role formats without executing
their application programs or submitting an application.

`collectionFacts20261206.js` reproduces the publisher's location/department
aliases and cross-source duplicate rule. The reviewed inline merge program is
compared as a canonical syntax tree; comments and whitespace do not change its
identity. A changed program or an advertised continuation requires review.

Each role must match its card and canonical identity and provide its own
workplace, Island identity, full published criteria, and the same native
application position/account. Labelled CMS fields, attributes, typed properties,
publication state and native dates are checked. All active main-content criteria
are preserved, including content outside the primary rich-text block.

India qualification comes from the role's own workplace. The reviewed city and
state mappings in `collectionProfile20261206.json` are explicitly labelled
geographic inference; an inferred country is not a native country field.
`EMEA - Remote; Reading, UK` remains a regional workplace with a null country;
it is not collapsed to the UK or interpreted as worldwide remote. Unknown,
contradictory, or worldwide workplace alternatives retain a coverage hold.

The collector reads opening listings/details, closing listings/details, then a
final unfiltered census after all detail reads. Final card status and dates are
applied before jobs are emitted. Changed membership or criteria, unavailable
details, unknown workplaces and caller limits prevent complete status and
lifecycle cleanup. Complete status covers the configured public inventory, not
private jobs, whole-company totals, browser execution or application eligibility.

Reads use GET only, no credentials, manual redirects, a bounded source deadline,
at least one second between requests to the live origin, a 4 MB per-document
limit and a 48 MiB collection limit. Access denial ends the attempt without a
retry. The source does not write to a database when invoked through `.run()`.

The December 6 fixture contains genuine public HTML responses from one diagnostic
pass. Repeated rounds and adversarial changes in tests are simulated. Separate
fresh registered execution and an exact ordered replay provide current evidence;
the fixture alone is not a live closing census. The historical
`current*20261120` helpers and tests remain available for their earlier contracts.

Focused verification from the repository root:

```text
node --test --test-concurrency=1 scraper/island/collection20261206.test.js scraper/island/currentClosingCard20261120.test.js scraper/island/currentNative20261120.test.js scraper/island/currentProtocol20261120.test.js scraper/island/currentRead20261120.test.js
```

For this repair, local commands run under the shared resource guard, which stops
owned work at 90% CPU or memory and resumes after both fall below 85%. No local
model is part of this collector or its validation.

The December 19 country correction recognizes the literal UK/U.K. alias in the
current collection. `Reading` alone is still unknown: the city is not used to
infer a country. Job-owned applicant/workplace statements are reconciled with
that native location, including statements that use the actual role title.
India, Asia/APAC, global and unqualified alternatives retain a scope hold;
remote work explicitly bounded to the same country remains qualified. Customer
territory and market responsibilities do not establish applicant geography.

`fixtures/collection-20261219.json.gz` is a byte-identical copy of the genuine
86-GET registered capture, including opening and closing full details and the
final census. Adversarial variants are made only in memory. The December 6
collection migration predates this correction and is not a new recovery.

The December 19 independent-review correction supersedes open-ended written
geography heuristics with `collectionContext20261219.json`: 58 readable complete
contexts from 83 genuine December 6/19 role observations. Each context is bound
to its own native URL, title and reviewed workplace model. Original paragraphs
must remain present and in order; abbreviations and punctuation are never used
to discard their suffixes. Unknown edits, jurisdictions, cities or regions retain
a hold rather than borrowing a known office's country.

Original business prose remains intact. A closed whole-paragraph grammar admits
only a demonstrably neutral client/customer/applicant remit or an explicit
remote statement confined to the same non-null country. Even those additions
mark the criteria context changed and forbid complete status/cleanup. Arbitrary
new requirements are held for review, including content outside rich-text
carriers. Held context evidence retains full criteria, native location, dates and
validated application identity, with geography/detail qualification false. A
reviewed profile update and fresh evidence are required to admit other edits.

The failed post-fix fresh GET remains a transport failure without HTTP/entity or
current inventory evidence. Its replay compares recorded error/classification,
request and clock fields only; it cannot prove an unrecorded cause chain or
native audit. No further network was attempted for this correction.
