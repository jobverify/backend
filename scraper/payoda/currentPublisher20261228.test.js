import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { run } from './script.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-webflow-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(value => value.source === 'payoda')

function replay(t, alter = body => body) {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const packet = packets[requests.length % packets.length]
    assert.equal(url, packet.url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    requests.push(url)
    const body = alter(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'), url, requests.length)
    return Object.defineProperty(new Response(body, { status: packet.status, headers: packet.headers }), 'url', { value: packet.responseUrl })
  })
  return requests
}

test('registered Payoda retains the redesigned authored roles and their evidence holds', async t => {
  const requests = replay(t)
  const jobs = await createCatalogScraper(provider).run()
  assert.deepEqual(requests, [...packets, ...packets].map(packet => packet.url))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.nativeOpeningAuthority.publisherFormat, 'webflow-authored-role-details')
  assert.equal(audit.nativeOpeningAuthority.renderedClientBehaviorQualified, false)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.wholeCareerOwnedModelClosingReconciled, true)
  assert.equal(readSourceObservationEvidence(jobs, 'payoda').observedVacancyCount, 9)
  assert.ok(audit.observations.every(role => role.country === null && role.applicationURL === null
    && role.nativeOpeningRecord.applicationDeclarations.length === 2 && role.nativeOpeningRecord.authoredCriteriaText.length > 0))
})

test('Payoda rejects a changed recipient in the authored role email control', async t => {
  const requests = replay(t, (body, url) => {
    if (url !== packets[1].url) return body
    const changed = body.replace(/to=joinus(?:%40|@)payoda\.com/i, 'to=other%40example.test')
    assert.notEqual(changed, body)
    return changed
  })
  await assert.rejects(run(), /role email identity changed/)
  assert.equal(requests.length, 2)
})

test('Payoda reconciles the entire authored criteria including changes visible only on closing', async t => {
  const requests = replay(t, (body, _url, number) => {
    if (number !== 4) return body
    const changed = body.replace('<p class="pyr-sum">', '<p class="pyr-sum">A newly published requirement. ')
    assert.notEqual(changed, body)
    return changed
  })
  await assert.rejects(run(), /Opening\/closing complete native careers\/client\/role model changed/)
  assert.equal(requests.length, 4)
})
