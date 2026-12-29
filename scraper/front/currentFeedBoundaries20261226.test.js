import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { API, CORPORATE, FEED } from './currentProgrammeRenderer.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/feed-cache-20261226.json.gz', import.meta.url))))
const firstDetail = JSON.parse(Buffer.from(packets[1].bodyBase64, 'base64'))[0].jobs[0].link
const detailSentinel = new Error('First qualified detail reached')

function exchange({ alter = () => {}, maxRequests } = {}) {
  const calls = []
  const collect = () => run({ maxRequests, requestIntervalMs: 0, fetchImpl: async url => {
    calls.push(url)
    if (url === firstDetail) throw detailSentinel
    const packet = packets.find(item => item.url === url)
    assert(packet)
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    const source = { headers: { ...packet.headers }, body: bytes.toString('utf8') }
    alter(source, url)
    return Object.defineProperty(new Response(source.body, { status: 200, headers: source.headers }), 'url', { value: url })
  } })
  return { calls, collect }
}

test('Front reaches native details when the current feed and ATS agree across the observed stale corporate cache', async () => {
  const { calls, collect } = exchange()
  await assert.rejects(collect, error => error === detailSentinel)
  assert.deepEqual(calls, [CORPORATE, FEED, API, firstDetail])
})

test('Front holds a conflicting corporate listing when its response has no proven older cache age', async () => {
  const { calls, collect } = exchange({ alter(source, url) { if (url === CORPORATE) delete source.headers.age } })
  await assert.rejects(collect, /corporate\/feed membership differs/)
  assert.deepEqual(calls, [CORPORATE, FEED])
})

test('Front holds disagreement between the current feed and ATS before reading any detail', async () => {
  const { calls, collect } = exchange({ alter(source, url) {
    if (url !== API) return
    const data = JSON.parse(source.body)
    data.jobs.pop()
    source.body = JSON.stringify(data)
  } })
  await assert.rejects(collect, /feed\/native API membership differs/)
  assert.deepEqual(calls, [CORPORATE, FEED, API])
})

test('Front retains the caller request bound when the current feed needs more role reads', async () => {
  const { calls, collect } = exchange({ maxRequests: 18 })
  await assert.rejects(collect, /exceed finite request capacity/)
  assert.deepEqual(calls, [CORPORATE, FEED])
})

async function replayCurrentCohort(transform = body => body) {
  let index = 0
  const jobs = await run({ requestIntervalMs: 0, fetchImpl: async url => {
    const packet = packets[index++]
    assert.equal(packet?.url, url)
    const body = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(createHash('sha256').update(body).digest('hex'), packet.sha256)
    return Object.defineProperty(new Response(transform(body.toString('utf8'), url), {
      status: 200, headers: packet.headers,
    }), 'url', { value: url })
  } })
  assert.equal(index, packets.length)
  return jobs
}

test('Front qualifies the current roles and preserves explicitly labeled on-target earnings', async () => {
  const jobs = await replayCurrentCohort()
  assert.equal(jobs.length, 7)
  assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords, [])
  const onTarget = jobs.filter(job => job.sourceOnTargetEarnings)
  assert.equal(onTarget.length, 2)
  for (const job of onTarget) {
    assert.equal(job.sourceSalary, null)
    assert.equal(job.sourceOnTargetEarnings.summary, job.sourceNativePosting.compensationTiers[0].tierSummary)
    assert.equal(job.sourceOnTargetEarnings.currency, 'USD')
    assert.equal(job.sourceOnTargetEarnings.minValue, job.sourceNativeSchema.baseSalary.value.minValue)
  }
})

test('Front holds an on-target tier whose amounts disagree with the published interval', async () => {
  const affected = 'a06e2b86-3f0a-4247-9f89-b09564569a30'
  const jobs = await replayCurrentCohort((body, url) => {
    if (!url.endsWith(affected)) return body
    const changed = body.replace(/(On Target Earnings \(50\/50 split\) \$170K[^$]*\$)190K/, (_, prefix) => prefix + '191K')
    assert.notEqual(changed, body)
    return changed
  })
  assert.equal(jobs.length, 6)
  assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords.map(row => row.id), [affected])
})
