import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { run } from './script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261119/current-deployment-20261207.json.gz', import.meta.url))))
const previous = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261119/current.json.gz', import.meta.url))))
const careers = 'https://www.cypherox.com/career', client = 'https://www.cypherox.com/assets/js/script.js?v=20261114'
const stylesheet = 'https://www.cypherox.com/assets/css/styles.css?v=20261114'
const hash = body => createHash('sha256').update(body).digest('hex')
for (const packet of fixture.responses) {
  const body = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(body.length, packet.bytes); assert.equal(hash(body), packet.sha256)
}
async function execute({ registered = false, edit = (_url, body) => body, calls = [] } = {}) {
  const originalFetch = globalThis.fetch, counts = new Map()
  const controller = new AbortController(), signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
  globalThis.fetch = async (url, init = {}) => {
    url = String(url); calls.push(url)
    assert.equal(init.method ?? 'GET', 'GET')
    const count = (counts.get(url) ?? 0) + 1; counts.set(url, count)
    const matches = fixture.responses.filter(row => row.requestedUrl === url)
    if (!matches.length) {
      const error = Object.assign(new Error('Only retained declared public inputs: ' + url), { abortRetries: true })
      controller.abort(error); throw error
    }
    // Reusing a retained entity is a controlled test input, not a fresh HTTP read.
    const packet = matches[Math.min(count - 1, matches.length - 1)]
    const body = edit(url, Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), count)
    return Object.defineProperty(new Response(body, { status: packet.status, headers: packet.headers }), 'url', { value: packet.url })
  }
  try {
    const jobs = registered ? await createCatalogScraper(getScraperCatalog().find(row => row.source === 'cypherox')).run({ signal }) : await run({ signal })
    return { jobs, calls, counts }
  } finally { globalThis.fetch = originalFetch }
}

for (const registered of [false, true]) test((registered ? 'registered default' : 'source') + ' returns the current ten Cypherox cards with the original scope holds', async () => {
  const { jobs, calls } = await execute({ registered })
  assert.equal(jobs.length, 10); assert.equal(calls.length, 11)
  assert.ok(jobs.every(row => row.country === 'India' && row.requisitionId === null && row.sourceDetailComplete))
  assert.equal(jobs[0].city, 'Rajkot'); assert.equal(jobs.at(-1).city, 'Ahmedabad')
  assert.equal(jobs.nativeCollectionEvidence.nativeOpeningRecords.length, 10)
  assert.deepEqual(jobs.nativeCollectionEvidence.nativeOpeningDeployment, jobs.nativeCollectionEvidence.nativeClosingDeployment)
  assert.equal(jobs.nativeCollectionEvidence.nativeOpeningDeployment.nativeClient.sha256, '26cc8337f5970ad121cc8e4c5376445c834409074aeaca16ffdb1c1c57b51588')
  assert.equal(jobs.nativeCollectionEvidence.browserEquivalenceComplete, false)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null); assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(readSourceObservationEvidence(jobs, 'cypherox').observedVacancyCount, 10)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false); assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('registered source does not acquire generic recovery inputs after an unreviewed whole client change', async () => {
  const calls = []
  await assert.rejects(execute({ registered: true, calls, edit: (url, body) => url === client ? body + ';window.unreviewedHiringRoute="/other";' : body }), error => {
    assert.match(error.message, /whole reviewed application client changed/)
    assert.equal(error.softFailureRecruitmentRecovery, undefined)
    return true
  })
  assert.deepEqual(calls, [careers, careers, client])
})

test('current coherent deployment does not accept the earlier stylesheet alongside its current client', async () => {
  let changed = false
  await assert.rejects(execute({ edit: (url, body) => {
    if (url !== stylesheet) return body
    changed = true; return previous.stylesheets[url]
  } }), /whole authored presentation stylesheet changed/)
  assert.equal(changed, true)
})

test('a changed whole current stylesheet remains held even when its criteria tree is stable', async () => {
  let changed = false
  await assert.rejects(execute({ edit: (url, body) => {
    if (url !== stylesheet) return body
    changed = true; return body + '\n.card-text{display:none!important}'
  } }), /whole authored presentation stylesheet changed/)
  assert.equal(changed, true)
})

test('two individually reviewed deployments cannot be mixed across opening and closing rounds', async () => {
  let changed = false
  await assert.rejects(execute({ edit: (url, body, count) => {
    if (count !== 2) return body
    if (url === client) { changed = true; return previous.client }
    return previous.stylesheets[url] ?? body
  } }), /closing reviewed deployment changed/)
  assert.equal(changed, true)
})
