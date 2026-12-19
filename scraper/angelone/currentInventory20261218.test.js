import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createAngelOneScraper } from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-inventory-20261218.json.gz', import.meta.url))))
const ids = ['7462', '7421', '7418', '7416', '7403', '7399']
function harness(mutate = () => {}) {
  const queues = new Map(), requests = []
  for (const row of fixture.packets) queues.set(row.requestedUrl, [...(queues.get(row.requestedUrl) ?? []), row])
  return { requests, queues, now: () => fixture.capturedAt, requestIntervalMs: 0, fetchImpl: async (input, init = {}) => {
    const url = String(input), row = queues.get(url)?.shift()
    assert.ok(row, 'Uncaptured request: ' + url)
    assert.equal(init.method || 'GET', row.method)
    assert.equal(init.body ?? null, row.requestBody)
    const state = { url, requestBody: init.body ? JSON.parse(init.body) : null, body: Buffer.from(row.bodyBase64, 'base64').toString(), status: row.status, headers: { ...row.headers }, priorRequests: [...requests] }
    mutate(state); requests.push(url)
    return Object.defineProperty(new Response(state.body, { status: state.status, headers: state.headers }), 'url', { value: row.responseUrl })
  } }
}
const changeDetail = (id, transform) => state => {
  if (state.url.endsWith('/requisition/object') && String(state.requestBody.reqId) === id) {
    const data = JSON.parse(state.body)
    data.data.reqDetailsBO.jdDisplay = transform(data.data.reqDetailsBO.jdDisplay)
    state.body = JSON.stringify(data)
  }
}

test('all six actual current roles reconcile across corporate, native listing, details and final census', async () => {
  const h = harness(), result = await createAngelOneScraper(h).collect()
  assert.deepEqual(result.jobs.map(job => job.jobId), ids)
  assert.equal(result.sourceScopeComplete, true)
  assert.equal(result.finalCensusAfterClosingDetails, true)
  assert.equal(h.requests.length, 45)
  assert.ok([...h.queues.values()].every(rows => rows.length === 0))
  assert.equal(result.failures.length, 0)
  for (const job of result.jobs) {
    assert.equal(job.sourceDetailComplete, true)
    assert.equal(job.sourceNativeCountry, null)
    assert.equal(job.sourceCountryInferredFromCity, true)
    assert.ok(job.jobDescription.length > 3000)
  }
})

test('current Quill UI subtrees are removed exactly as the declared renderer does', async () => {
  const h = harness(changeDetail('7421', html => html.replace('class="ql-ui"', 'class="ql-ui"').replace(/(<span[^>]*class="ql-ui"[^>]*>)(<\/span>)/, '$1<strong>Not authored role criteria</strong>$2')))
  const result = await createAngelOneScraper(h).collect()
  assert.equal(result.jobs.length, 6)
  const job = result.jobs.find(job => job.jobId === '7421')
  assert.ok(job.sourceDescription.includes('Not authored role criteria'))
  assert.ok(!job.jobDescription.includes('Not authored role criteria'))
})

test('UI-looking text outside a direct li child or without data-list is not silently removed', async () => {
  for (const [id, transform] of [
    ['7421', html => html.replace('Who you are:', 'Who you are: <span class="ql-ui">Additional mandatory certification</span>')],
    ['7403', html => html.replace('Who you are:', 'Who you are: <li><span class="ql-ui">Additional mandatory certification</span></li>')],
  ]) {
    const result = await createAngelOneScraper(harness(changeDetail(id, transform))).collect()
    assert.ok(!result.jobs.some(job => job.jobId === id))
    assert.equal(result.sourceScopeComplete, false)
  }
})

test('the newly observed criteria heading pairs cannot qualify absent or empty requirements', async () => {
  for (const [id, transform] of [
    ['7462', html => html.replace('Technical Requirements', 'Unreviewed Overview')],
    ['7418', html => html.replace(/(<p\b[^>]*>\s*(?:<[^>]+>)*Basic Requirements:[\s\S]*?)(<p\b[^>]*>\s*(?:<[^>]+>)*What You Get:)/, '<p>Basic Requirements:</p>$2')],
  ]) {
    const result = await createAngelOneScraper(harness(changeDetail(id, transform))).collect()
    assert.ok(!result.jobs.some(job => job.jobId === id))
    assert.equal(result.sourceScopeComplete, false)
  }
})

test('a conflicting or duplicate own location field cannot borrow the valid native listing location', async () => {
  for (const label of ['Location: Boston', 'Location: Bengaluru, Karnataka']) {
    const result = await createAngelOneScraper(harness(changeDetail('7418', html => html + '<p>' + label + '</p>'))).collect()
    assert.ok(!result.jobs.some(job => job.jobId === '7418'))
    assert.equal(result.sourceScopeComplete, false)
  }
})

test('unreviewed images and media cannot hide additional requirements inside a complete native role', async () => {
  const image = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><text>Mandatory qualification: current commercial pilot licence required.</text></svg>').toString('base64')
  for (const transform of [
    html => html.replace(/src="data:image\/png;base64,[^"]+"/, 'src="' + image + '"'),
    html => html.replace(/src="data:image\/png;base64,[^"]+"/, 'src="https://example.invalid/additional-criteria.png"'),
    html => html + '<svg><text>Mandatory qualification: current commercial pilot licence required.</text></svg>',
  ]) {
    const result = await createAngelOneScraper(harness(changeDetail('7399', transform))).collect()
    assert.ok(!result.jobs.some(job => job.jobId === '7399'))
    assert.equal(result.sourceScopeComplete, false)
    assert.equal(result.inventoryEvidence.lifecycleCleanupAllowed, false)
  }
})

test('a different accepted client cohort in the closing pass cannot claim a stable source', async () => {
  const historical = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-20261205.json.gz', import.meta.url))))
  const old = historical.responses.find(row => row.requestedUrl.endsWith('/jobboard/careers.js'))
  const h = harness(state => {
    if (state.url.endsWith('/jobboard/careers.js') && state.priorRequests.includes(state.url)) state.body = Buffer.from(old.bodyBase64, 'base64').toString()
  })
  await assert.rejects(createAngelOneScraper(h).collect(), /closing full native inventory, criteria or authority changed/)
})

export { harness, fixture }
