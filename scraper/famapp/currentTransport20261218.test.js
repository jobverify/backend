import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createFamAppScraper } from './script.js'

const captured = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261218/current-inventory.json.gz', import.meta.url))))
const JOBS = 'https://www.famapp.in/jobs/', HQ = 'https://www.famapp.in/fam-hq/'
function harness(override = () => undefined) {
  const requests = [], queues = new Map()
  for (const row of captured.packets) queues.set(row.requestedUrl, [...(queues.get(row.requestedUrl) ?? []), row])
  return { requests, now: () => captured.capturedAt, fetchImpl: async (input, init = {}) => {
    const url = String(input), row = queues.get(url)?.shift()
    requests.push(url)
    const changed = await override(url, requests)
    if (changed) return changed
    assert.ok(row, 'Uncaptured request: ' + url)
    assert.equal(init.method || 'GET', row.method)
    assert.equal(init.body ?? null, row.requestBody)
    return Object.defineProperty(new Response(Buffer.from(row.bodyBase64, 'base64'), { status: row.status, headers: row.headers }), 'url', { value: row.responseUrl })
  } }
}

test('a denied optional public scope read stops the collector before closing or other origin retries', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  for (const status of [401, 403, 429]) {
    const h = harness(url => url === JOBS ? Object.defineProperty(new Response(new ReadableStream({ start(controller) { controller.error(new Error('Unusable denial body')) } }), { status }), 'url', { value: url }) : undefined)
    await assert.rejects(createFamAppScraper().run(h), error => error.status === status && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
    assert.equal(h.requests.filter(url => url === 'https://www.famapp.in/').length, 2)
    assert.equal(h.requests.filter(url => url.startsWith('https://api.lever.co/')).length, 1)
  }
})

test('partial scope evidence waits for every owned parallel public read before returning jobs', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Uncaptured global fetch is forbidden') })
  let pending = 0
  const h = harness(async url => {
    if (url === JOBS) throw new Error('Optional public scope unavailable')
    if (url === HQ) {
      pending++
      await new Promise(resolve => setTimeout(resolve, 100))
      pending--
    }
  })
  const jobs = await createFamAppScraper().run(h)
  assert.equal(jobs.length, 9)
  assert.equal(jobs[0].sourceScopeComplete, false)
  assert.equal(pending, 0)
})
