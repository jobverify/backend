import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createEmployerBoundWorkableScraper} from '../utils/workableEmployerInventory.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/sapfioneerWorkable20261208.json.gz', import.meta.url))))
const page = fixture.packets.find(packet => packet.requestedUrl === 'https://www.sapfioneer.com/careers/')
const decode = packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
}
const config = {source: 'sapfioneer', company: 'SAP Fioneer', tenant: 'fioneer',
  accountUid: '32bdb32c-b79c-4008-89c2-9f40946f73ab',
  careersUrl: 'https://www.fioneer.com/careers/', canonicalCareersUrls: ['https://www.sapfioneer.com/careers/'],
  reciprocalWebsiteUrl: 'http://www.fioneer.com/'}

async function exercise({allowJobsAnchor = false, changeHtml = value => value} = {}) {
  const reachedNativeAccount = Object.freeze(new Error('Controlled stop after current full-board employer handoff'))
  const reads = []
  let caught
  try {
    await createEmployerBoundWorkableScraper({...config, allowJobsAnchor}).run({
      fetchPage: async url => {
        reads.push(url)
        return {status: page.status, url: page.url, html: changeHtml(decode(page))}
      },
      fetchJson: async url => { reads.push(url); throw reachedNativeAccount },
    })
  } catch (error) { caught = error }
  return {caught, reachedNativeAccount, reads}
}

test('Workable employer proof can opt in to the genuine current SAP Fioneer full-board #jobs anchor', async () => {
  const result = await exercise({allowJobsAnchor: true})
  assert.equal(result.caught, result.reachedNativeAccount)
  assert.deepEqual(result.reads, [config.careersUrl, 'https://apply.workable.com/api/v1/accounts/fioneer'])
})

test('Workable employer proof keeps its existing fragment rejection without the opt-in', async () => {
  const result = await exercise()
  assert.match(result.caught.message, /active full-board careers handoff unavailable/)
  assert.deepEqual(result.reads, [config.careersUrl])
})

for (const replacement of ['https://apply.workable.com/fioneer/#jobs?country=IN',
  'https://apply.workable.com/fioneer/?country=IN#jobs', 'https://apply.workable.com/another-employer/#jobs']) {
  test('Workable #jobs opt-in rejects an unqualified board route: ' + replacement, async () => {
    const result = await exercise({allowJobsAnchor: true,
      changeHtml: html => html.replaceAll('https://apply.workable.com/fioneer/#jobs', replacement)})
    assert.match(result.caught.message, /active full-board careers handoff unavailable/)
    assert.deepEqual(result.reads, [config.careersUrl])
  })
}

const complete = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/sapfioneerWorkableComplete20261208.json.gz', import.meta.url))))
async function fullInventory({extraRecruiter = false} = {}) {
  let position = 0
  const load = async (url, init = {}) => {
    const packet = complete.logicalPackets[position++]
    assert.equal(url, packet.requestedUrl)
    assert.equal(init.method || 'GET', packet.method)
    assert.equal(init.body || null, packet.body)
    let html = decode(packet)
    if (extraRecruiter && /html/.test(packet.contentType)) html += '<a href="https://apply.workable.com/unrelated-employer/">More current careers</a>'
    return {status: packet.status, url: packet.url, html}
  }
  const jobs = await createEmployerBoundWorkableScraper({...config, allowJobsAnchor: true,
    reconcileClosingInventory: true, retainNativeCollectionEvidence: true, enforceRecruitmentCallerBudgets: true}, {maxPages: 24}).run({
    now: () => complete.sourceClock, fetchPage: load,
    fetchJson: async (url, init) => JSON.parse((await load(url, init)).html),
  })
  assert.equal(position, complete.logicalPackets.length)
  return jobs
}

test('Workable employer proof recognizes its explicitly allowed current canonical company host after redirect', async () => {
  const jobs = await fullInventory()
  assert.equal(jobs.length, 13)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 86)
  assert.equal(jobs.nativeCollectionEvidence.opening.records.length, 86)
  assert.equal(jobs.nativeCollectionEvidence.closing.details.length, 13)
})

test('Workable canonical employer hosts do not hide an additional unrelated recruiting board', async () => {
  const jobs = await fullInventory({extraRecruiter: true})
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.match(readInventoryEvidence(jobs).reason, /additional-employer-recruiting-scope-unresolved/)
  assert.ok(jobs.every(job => job.lifecycleCleanupAllowed === false))
})
