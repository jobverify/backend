import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readCurrentNhostProgramme } from './currentNative20261117.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-bundle-20261228.json.gz', import.meta.url))))
const program = packets[2]
const code = Buffer.from(program.bodyBase64, 'base64').toString('utf8')

test('registered Nhost retains the current declared careers bundle with its hidden publications held', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const packet = packets[requests.length % packets.length]
    assert.equal(url, packet.url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    requests.push(url)
    return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64, 'base64'), {
      status: packet.status, headers: packet.headers,
    }), 'url', { value: packet.responseUrl })
  })
  const provider = getScraperCatalog().find(value => value.source === 'nhost')
  const jobs = await createCatalogScraper(provider).run()
  assert.deepEqual(requests, [...packets, ...packets].map(packet => packet.url))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.observedCareerAndProgrammeClosingReconciled, true)
  assert.equal(audit.inactiveRoleDetailRequests, 0)
  assert.equal(audit.lifecycleCleanupAllowed, false)
  assert.deepEqual([audit.nativeOpening.programme.entryModule, audit.nativeOpening.programme.componentModule,
    audit.nativeOpening.programme.dataModule], [78524, 23251, 86509])
  assert.equal(audit.nativeOpening.programme.hiddenRoleRecords.length, 4)
  assert.equal(audit.nativeOpening.programme.publishedRoleCount, 0)
})

test('Nhost requires the exact route registration and a verified role module import', () => {
  for (const [before, after] of [['["/careers",function(){return o(23251)}]', '["/about",function(){return o(23251)}]'],
    ['m=o(86509)', 'm=o(51639)']]) {
    const changed = code.replace(before, after)
    assert.notEqual(changed, code)
    assert.throws(() => readCurrentNhostProgramme(changed, program.url), /active careers route entry|publication module body changed/)
  }
})

test('Nhost requires separate review when the currently declared bundle enables a vacancy', () => {
  const changed = code.replace('hidden:!0', 'hidden:!1')
  assert.notEqual(changed, code)
  assert.throws(() => readCurrentNhostProgramme(changed, program.url), /published role count requires vacancy acquisition review/)
})
