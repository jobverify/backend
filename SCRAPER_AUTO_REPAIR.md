# Automatic scraper repair PRs

The `Jobverify Scraper Auto Repair` workflow inspects every completed production scraper run, including runs with exit status zero and degraded quality. It downloads the exact run-attempt artifact, verifies its manifest and SHA-256 digests, and classifies soft failures, hard failures, and partial successes. It never merges or deploys a repair.

## Activation

1. Merge this implementation onto the repository default branch. Run the updated scraper once so its artifact includes `repair-manifest.json`. Old downloads without provenance are intentionally ineligible.
2. Add an OpenAI API project key as the GitHub Actions secret `OPENAI_API_KEY`. Set project-level usage limits for the account. The workflow passes the key only to the Codex Action's protected proxy; it is never a job-wide environment variable.
3. Enable **Allow GitHub Actions to create and approve pull requests** in repository Actions settings, subject to organization policy. Generated PRs are drafts; review and merge remain manual.
4. Set repository variable `SCRAPER_AUTO_REPAIR_ENABLED=true`. With the variable absent, triage reports still run and AI work stays inactive. Set it to false to stop AI work.

Optional repository variables:

| Variable | Default | Bounds |
| --- | --- | --- |
| `SCRAPER_REPAIR_MODEL` | Codex Action default | Use a model enabled for your API project |
| `SCRAPER_REPAIR_MAX_GROUPS` | 2 | 1–5 |
| `SCRAPER_REPAIR_MAX_SOURCES_PER_GROUP` | 2 | 1–3 |
| `SCRAPER_REPAIR_MAX_DAILY_RUNS` | 2 | 1–4 batches in a rolling 24 hours |
| `SCRAPER_REPAIR_COOLDOWN_HOURS` | 72 | 24–168 |

Workflow timeouts, source request/body/response caps, container memory/CPU/process limits, a global workflow concurrency lock, PR deduplication, and rolling daily batch limits bound work. Each group gets one Codex invocation with at most two instructed local fix iterations. These are execution bounds, not a hard dollar cap; use the API project's budget controls as well. Any batch run, including triage-only runs, conservatively counts toward the rolling run budget. Duplicate detection separately inspects open PRs and recently updated closed PRs; an incomplete 100-row page blocks scheduling rather than ignoring possible duplicates.

## Jobs and evidence

- **Plan:** read-only GitHub token downloads only the expected scraper run/attempt artifact; a bounded archive reader selects three fixed diagnostic filenames. A new manifest records the actual `git rev-parse HEAD` because `pipeline_sha` may differ from the workflow event SHA. Repairs require that source revision still equals the current default branch and controller checkout. Old or incomplete evidence fails closed.
- **Prepare:** fresh credential-free checkouts and an unprivileged, read-only Linux container capture public HTTP for the selected source's registered dry run. The unchanged code must reproduce the defect again offline using those exact responses. A current timeout, inaccessible site, missing packet, unsupported transport, or nonreproducible baseline stops the group before AI execution.
- **Repair:** Codex has workspace-write access to the candidate checkout and no production secrets or GitHub write token. It produces a small diff. Trusted controller code outside the candidate checkout rejects changes outside selected source folders, existing tests/fixtures, deletions, binary files, nonregular modes, malformed patches, and missing new regression tests.
- **Validate:** a fresh checkout applies the allowed patch, runs the entire scraper unit-test suite, and replays the registered source dry run inside a container with `--network none`, no production database credentials, a read-only filesystem, and bounded writable output. An external host-owned replay broker holds the packet ledger, so generated code cannot approve its own transport by writing completion JSON. Missing/unused HTTP packets and swallowed replay mismatches reject validation. Returned titles, application identities, and description material must also occur in the frozen source evidence. Known jobs and complete evidence must be preserved. An empty success cannot pass. Partial coverage stays explicit and must forbid lifecycle cleanup. Existing failures in the full scraper suite block publication as well.
- **Publish:** a separate job with repository write permission receives only the validated file bundle, rechecks the current base SHA and PR cooldown, and uses Git data APIs to open a draft PR. It never checks out or executes generated code and never receives the OpenAI key. A PR API failure can leave an unused repair branch; it does not count as a published repair.

The recorder observes global fetch. Transports outside it cannot replay without network and are ineligible. The recorder's public-URL checks are input hygiene, not a DNS/SSRF firewall. Live capture executes only trusted, unchanged default-branch code without secrets in a disposable container; generated code runs only with the network disabled. Public response bodies are retained as evidence and must be treated as untrusted content. The test image includes MongoDB shared libraries and the explicitly provisioned 8.2.6 test binary, which is mounted read-only; tests may start only their isolated container-local database. No production database, lifecycle cleanup, Telegram, description rewrite, or publishing is invoked by repair runs. Tests and material checks provide review evidence; draft PRs still require a person to assess the fix and native criteria.

## Initial repair scope and unresolved work

The pilot repairs source-local parser/contract and surface-drift defects. Temporary access failures receive a retry classification; preparation makes a bounded isolated request attempt through the existing runner and never reruns production writes. Coverage gaps, unknown employer/location/inventory, shared-engine edits, missing source-local folders, and unsupported replay transports remain investigation entries. The queue retains deferred groups. It does not treat all thousands of warnings as independently fixable code defects.

If one selected group fails, downstream matrix stages fail closed for the batch, so passing groups may wait for the next eligible run. No automatic issue/comment/email notifications are sent. Reports and evidence remain Actions artifacts for 14 days. Inspect the Actions summary, `queue.json`, `task.json`, and draft PR quality reports.

Review draft PRs against the original response evidence, then merge normally. Check the next regular scraper run's affected-source jobs, descriptions, eligibility, and inventory evidence. If it regresses, revert that repair PR and set `SCRAPER_AUTO_REPAIR_ENABLED=false` while investigating. Automatic merge and automatic production rollback are intentionally later rollout stages.

## Local verification

Run `node --test test/scraperRepair*.test.js`, scoped ESLint for the new controller/helpers, `npm run lint:syntax`, and the project test command. Real preparation additionally requires Docker running Linux containers. Do not run preparation against a local checkout containing `.env`, `.npmrc`, `.secrets`, or cloud credential files. The controller refuses common credential-bearing root files, and Docker receives only a small operating-system environment allowlist.
