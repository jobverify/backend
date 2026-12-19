import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { run } from './script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-declaration-20261207.json.gz', import.meta.url))))
const careers = 'https://www.prefect.io/careers', assetPath = '/_next/static/immutable/chunks/2f4cex8lqruic.js'
const asset = 'https://www.prefect.io' + assetPath, oldPath = '/_next/static/immutable/chunks/052ped2bd1jzg.js'
const api = 'https://api.ashbyhq.com/posting-api/job-board/prefect?includeCompensation=true'
const uk = '9b57f626-7a99-4a8b-99b1-b438305a977d'
for (const packet of fixture.responses) {
  const body = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(body.length, packet.bytes); assert.equal(createHash('sha256').update(body).digest('hex'), packet.sha256)
}
async function execute({ registered = false, edit = (_url, body) => body } = {}) {
  const originalFetch = globalThis.fetch, counts = new Map(), calls = []
  const packetAt = url => {
    url = String(url); calls.push(url)
    const count = (counts.get(url) ?? 0) + 1; counts.set(url, count)
    const matches = fixture.responses.filter(row => row.requestedUrl === url)
    assert.ok(matches.length, 'No acquisition beyond the captured public URLs: ' + url)
    // These controlled repeated inputs are explicitly not physical freshness proof.
    const packet = matches[Math.min(count - 1, matches.length - 1)], original = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
    const body = edit(url, original, count)
    return { packet, body }
  }
  const fetchImpl = async (url, init = {}) => {
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual')
    const { packet, body } = packetAt(url)
    return Object.defineProperty(new Response(body, { status: packet.status, headers: packet.headers ?? packet.responseHeaders }), 'url', { value: packet.url })
  }
  const fetchPage = async url => {
    const { packet, body } = packetAt(url)
    return { status: packet.status, url: packet.url, headers: packet.headers ?? packet.responseHeaders, bodyBase64: Buffer.from(body).toString('base64') }
  }
  globalThis.fetch = fetchImpl
  try {
    const jobs = registered ? await createCatalogScraper(getScraperCatalog().find(row => row.source === 'prefect')).run()
      : await run({ fetchPage })
    return { jobs, calls, counts }
  } finally { globalThis.fetch = originalFetch }
}
const auditOf = jobs => jobs.sourceAudit ?? jobs.nativeCollectionEvidence

for (const registered of [false, true]) test((registered ? 'registered default' : 'source') + ' qualifies the current declared five-role board and preserves its full audit', async () => {
  const { jobs, calls, counts } = await execute({ registered }), evidence = readInventoryEvidence(jobs), audit = auditOf(jobs)
  assert.equal(jobs.length, 0); assert.equal(evidence.status, 'complete-inventory'); assert.equal(evidence.listingComplete, true)
  assert.equal(evidence.reportedTotal, 5); assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(audit.observations.length, 5); assert.equal(audit.observations.filter(row => row.country === 'United States').length, 4)
  assert.equal(audit.observations.find(row => row.jobId === uk).country, 'United Kingdom')
  assert.ok(audit.observations.every(row => row.sourceDetailComplete && !row.sourceCountryScopeUnresolved))
  assert.equal(audit.declarationSelection.scriptURL, asset)
  assert.equal(audit.final.qualified, true); assert.equal(audit.sourceCompanyWideScopeComplete, false); assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.ok(audit.opening.originalNativeFeed && audit.closing.originalNativeFeed && audit.final.originalNativeFeed)
  assert.equal(counts.get(api), 3); assert.equal(counts.get(asset), 3)
  assert.equal(calls[0], careers)
})

test('a changed whole declared client body cannot qualify current publisher scope', async () => {
  let changed = false
  const { jobs } = await execute({ edit: (url, body) => {
    if (url !== asset) return body
    changed = true; return body + ';globalThis.unreviewedDeclaration=true'
  } })
  assert.equal(changed, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(auditOf(jobs).opening.publisherQualified, false)
})

for (const kind of ['inactive', 'ambiguous']) test('registered source holds an ' + kind + ' native declaration without generic recovery acquisition', async () => {
  let acquisitions = 0
  await assert.rejects(execute({ registered: true, edit: (url, body) => {
    acquisitions++
    if (url !== careers) return body
    const needle = '<script src="' + assetPath + '"'
    assert.ok(body.includes(needle))
    return kind === 'inactive' ? body.replace(needle, '<script type="application/json" src="' + assetPath + '"')
      : body.replace('</head>', '<script src="' + oldPath + '"></script></head>')
  } }), error => {
    assert.equal(error.code, 'PREFECT_NATIVE_DECLARATION_CHANGED')
    assert.equal(error.lifecycleCleanupAllowed, false); assert.equal(error.inventoryEvidence.reportedTotal, null)
    assert.equal(error.softFailureRecruitmentRecovery, undefined)
    return true
  })
  assert.equal(acquisitions, 1)
})

for (const [round, count] of [['opening', 2], ['closing', 3], ['final', 4]]) test('an ambiguous ' + round + ' careers response cannot qualify the selected deployment', async () => {
  let changed = false
  const { jobs } = await execute({ edit: (url, body, read) => {
    if (url !== careers || read !== count) return body
    changed = true
    return body.replace('</head>', '<script src="' + oldPath + '"></script></head>')
  } })
  assert.equal(changed, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('a duplicate selected script on the final careers response cannot qualify publisher scope', async () => {
  let changed = false
  const { jobs } = await execute({ edit: (url, body, count) => {
    if (url !== careers || count !== 4) return body
    changed = true
    return body.replace('</head>', '<script src="' + assetPath + '"></script></head>')
  } })
  assert.equal(changed, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('a changed final full native feed cannot qualify the earlier complete records', async () => {
  let changed = false
  const { jobs } = await execute({ edit: (url, body, count) => {
    if (url !== api || count !== 3) return body
    changed = true
    const payload = JSON.parse(body); payload.jobs[0].descriptionHtml += '<p>Additional closing requirement</p>'
    return JSON.stringify(payload)
  } })
  assert.equal(changed, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('UK-Based title evidence cannot override a conflicting native India worksite', async () => {
  const { jobs } = await execute({ edit: (url, body) => {
    if (url !== api) return body
    const payload = JSON.parse(body); payload.jobs.find(row => row.id === uk).address = { postalAddress: { addressCountry: 'India' } }
    return JSON.stringify(payload)
  } })
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(auditOf(jobs).observations.find(row => row.jobId === uk).country, null)
})

test('the current asset cannot replace the corporate publisher identity check', async () => {
  const { jobs } = await execute({ edit: (url, body) => url === 'https://www.prefect.io/company' ? body.replace(/<title>[\s\S]*?<\/title>/, '<title>Different publisher</title>') : body })
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(auditOf(jobs).opening.publisherQualified, false)
})
