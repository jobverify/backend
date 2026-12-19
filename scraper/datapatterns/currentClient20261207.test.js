import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { createDataPatternsScraper } from './script.js'
import { selectReviewedCandidateClient } from '../darwinbox/reviewedCandidateClient.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-client-20261207.json.gz', import.meta.url))))
const review = JSON.parse(fs.readFileSync(new URL('./reviewedNativeScope.json', import.meta.url), 'utf8'))
const origin = 'https://datapatterns.darwinbox.in', client = origin + '/ms/candidatev2/main.5415e727b50901be.js'
const configured = origin + '/ms/candidatev2/main/careers/jobDetails/a6a0ffa8c7aafd?from=all', seed = origin + '/ms/candidatev2/main/careers/allJobs'
const sha = value => createHash('sha256').update(value).digest('hex')
async function stopped(t, { registered = false, defaultTransport = false, edit = (_url, body) => body } = {}) {
  const calls = [], stop = Object.freeze({ reason: 'stop before uncaptured anonymous public session seed' })
  const fetchImpl = async (value, init = {}) => {
    const url = String(value); calls.push(url)
    assert.equal(init.method ?? 'GET', 'GET')
    if (url === seed) throw stop
    const packet = fixture.responses.find(row => row.requestedUrl === url)
    assert.ok(packet, 'Only genuine captured carrier URLs; no speculative recovery acquisition: ' + url)
    const body = edit(url, Buffer.from(packet.bodyBase64, 'base64').toString('utf8'))
    return Object.defineProperty(new Response(body, { status: packet.status, headers: packet.headers }), 'url', { value: packet.url })
  }
  t.mock.method(globalThis, 'fetch', fetchImpl)
  const scraper = registered ? createCatalogScraper(getScraperCatalog().find(row => row.source === 'datapatterns')) : createDataPatternsScraper()
  let error
  try { await scraper.run({ now: () => fixture.capturedAt, ...(defaultTransport ? {} : { fetchImpl }) }) } catch (caught) { error = caught }
  return { calls, stop, error }
}

test('Data Patterns current carriers retain ten complete original entities without implying a session or inventory', () => {
  assert.equal(fixture.responses.length, 10)
  for (const packet of fixture.responses) {
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes); assert.equal(sha(bytes), packet.sha256); assert.equal(packet.method, 'GET')
  }
  const current = fixture.responses.find(row => row.requestedUrl === client)
  assert.equal(current.sha256, '75e10b5756dd96b1f779d404c8b071664fc6e3453b38ea7389db73565463a17e')
  const corporate = Buffer.from(fixture.responses[0].bodyBase64, 'base64').toString('utf8')
  assert.equal(corporate.includes('a6a0ffa8c7aafd'), false)
  assert.equal(fixture.responses.find(row => row.requestedUrl === configured).status, 200)
})

test('Data Patterns selects its exact current client without qualifying the changed renderer', () => {
  const release = selectReviewedCandidateClient({ source: 'datapatterns', origin, review }, [client])
  assert.ok(release); assert.equal(release.clientSha256, '75e10b5756dd96b1f779d404c8b071664fc6e3453b38ea7389db73565463a17e')
  assert.equal(release.apiContract, 'candidate-v2-post-alljobs-v1')
  assert.equal(release.rendererSha256, '0b8f0c170d8e77ad96a38b379825cdb70ceff4f6623432800603e601cf782c26')
  assert.notEqual(release.rendererSha256, fixture.responses.find(row => row.requestedUrl === configured).sha256)
})

for (const [registered, defaultTransport, label] of [[false, false, 'source'], [true, false, 'registered explicit transport'], [true, true, 'registered default transport']]) {
  test('Data Patterns ' + label + ' passes the reviewed current carriers and stops before uncaptured session/API reads', async t => {
    const result = await stopped(t, { registered, defaultTransport })
    assert.equal(result.error, result.stop); assert.ok(result.calls.includes(client))
    assert.equal(result.calls.length, 10); assert.equal(result.calls.filter(url => url === seed).length, 1)
    assert.equal(result.calls.some(url => url.startsWith(origin + '/ms/candidateapi/')), false)
  })
}

test('registered default transport holds changed complete client bytes without generic recovery', async t => {
  let changed = false
  const result = await stopped(t, { registered: true, defaultTransport: true, edit: (url, body) => {
    if (url !== client) return body
    changed = true; return body + '\n/* unreviewed complete client change */'
  } })
  assert.equal(changed, true); assert.match(result.error?.message ?? '', /reviewed public API client changed/)
  assert.equal(result.error?.softFailureRecruitmentRecovery, undefined)
  assert.equal(result.calls.length, 9); assert.equal(result.calls.includes(seed), false)
})

for (const [kind, edit, expected] of [
  ['unknown client', body => body.replace('main.5415e727b50901be.js', 'main.ffffffffffffffff.js'), /active candidate client changed/],
  ['foreign base', body => body.replace('href="/ms/candidatev2/"', 'href="https://foreign.invalid/ms/candidatev2/"'), /candidate base identity changed/],
]) test('Data Patterns ' + kind + ' remains held before client/session/API acquisition', async t => {
  let changed = false
  const result = await stopped(t, { registered: true, defaultTransport: true, edit: (url, body) => {
    if (url !== configured) return body
    const updated = edit(body); assert.notEqual(updated, body); changed = true; return updated
  } })
  assert.equal(changed, true); assert.match(result.error?.message ?? '', expected)
  assert.equal(result.calls.length, 8); assert.equal(result.calls.includes(client), false); assert.equal(result.calls.includes(seed), false)
})

test('the new source-local client cannot authorize a foreign origin or another Darwinbox employer', () => {
  assert.equal(selectReviewedCandidateClient({ source: 'datapatterns', origin, review }, [client.replace(origin, 'https://foreign.invalid')]), undefined)
  const foreignOrigin = 'https://keyence.darwinbox.in'
  assert.equal(selectReviewedCandidateClient({ source: 'keyence', origin: foreignOrigin, review: {} }, [client.replace(origin, foreignOrigin)]), undefined)
})
