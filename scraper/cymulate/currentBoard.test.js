import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'

import { DECLARED_JOB_FEED_PROFILES } from '../../scraper-support/native-sources/declaredJobFeeds/nativeCareers.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import provider from './catalog.js'
import { runCurrentBoard } from './currentBoard.js'

const base = DECLARED_JOB_FEED_PROFILES.cymulate
const employer = base.primaryURL
const feed = base.publicAPIURL
const client = 'https://cymulate.com/careers-reviewed-test.js'
const clientBody = `const response = await fetch(${JSON.stringify(feed)});const rows = (await response.json()).jobs;
  rows.map(row => row.location.name)`
const profile = { ...base, declaration: { ...base.declaration, scriptURL: client, scriptSpecifier: client,
  scriptSHA256: createHash('sha256').update(clientBody).digest('hex') } }
const page = `<head><title>Cymulate Careers</title><link rel="canonical" href="${employer}"></head><script src="${client}"></script>`
const published = '2026-12-28T08:44:00-05:00'

function role({ country = 'Singapore', officeName = 'APAC', address = null } = {}) {
  const id = 4964262101
  return { id, internal_job_id: 4517324101, title: 'Software Engineer', company_name: 'Cymulate',
    absolute_url: `https://job-boards.eu.greenhouse.io/cymulate/jobs/${id}`, location: { name: country },
    offices: [{ id: 4005321101, name: officeName, location: address }], first_published: published,
    content: '<p>Develop reliable production systems, review architecture changes, and support release quality across engineering teams.</p>' }
}

function hosted(row, location = row.location.name) {
  return `<head><title>Job Application for ${row.title} at Cymulate</title><link rel="canonical" href="${row.absolute_url.replace('https:', 'http:')}"></head>
    <h1>${row.title}</h1><div class="job__location">${location}</div><h1>Make Your Mark</h1>`
}

function replay(row, { hostedPage = hosted(row), readHosted = true, mutate = () => {} } = {}) {
  const data = { jobs: [row], meta: { total: 1 } }
  const plan = [[employer, page, 'text/html'], [client, clientBody, 'application/javascript'], [feed, data, 'application/json'],
    ...(readHosted ? [[row.absolute_url, hostedPage, 'text/html']] : []),
    [employer, page, 'text/html'], [client, clientBody, 'application/javascript'], [feed, data, 'application/json']]
  const calls = []
  const options = { fetchImpl: async (url, init) => {
    const [expected, original, type] = plan[calls.length]
    assert.equal(url, expected)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    const result = mutate(calls.length, original)
    calls.push(url)
    const body = result?.body ?? original
    return Object.defineProperty(new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status: result?.status ?? 200, headers: { 'content-type': type },
    }), 'url', { value: url })
  } }
  return { calls, options }
}

test('Cymulate uses the exact hosted worksite to qualify a country under an addressless regional office', async () => {
  const input = replay(role())
  const jobs = await runCurrentBoard(profile, provider, input.options)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(input.calls.length, 7)
  assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 1)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.roles[0].country, 'Singapore')
  assert.equal(jobs.nativeCollectionEvidence.roles[0].hostedWorksiteConfirmed, true)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Cymulate leaves scope open when the regional role page disagrees with the public board', async () => {
  const regional = role()
  const input = replay(regional, { hostedPage: hosted(regional, 'India') })
  const jobs = await runCurrentBoard(profile, provider, input.options)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(jobs.nativeCollectionEvidence.unresolvedWorksiteCountries, 1)
})

test('Cymulate leaves a contradictory addressed office unresolved', async () => {
  const input = replay(role({ officeName: 'APAC', address: 'India' }), { readHosted: false })
  const jobs = await runCurrentBoard(profile, provider, input.options)
  assert.equal(input.calls.length, 6)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Cymulate maps a current India worksite without reusing the employer edit timestamp', async () => {
  const input = replay(role({ country: 'India' }))
  const jobs = await runCurrentBoard(profile, provider, input.options)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].postingDate, published)
  assert.equal(jobs[0].sourceLocationEvidence.hostedWorksiteConfirmed, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Cymulate does not admit its Greenhouse request after a changed declared client', async () => {
  const input = replay(role(), { mutate: index => index === 1 ? { body: `${clientBody}\n// different bytes` } : null })
  await assert.rejects(runCurrentBoard(profile, provider, input.options), /client or its public declaration changed/)
  assert.deepEqual(input.calls, [employer, client])
})

test('Cymulate stops after the original declared client rate limit', async () => {
  const input = replay(role(), { mutate: index => index === 1 ? { body: 'Too Many Requests', status: 429 } : null })
  await assert.rejects(runCurrentBoard(profile, provider, input.options), error => error.httpStatus === 429
    && error.failureKind === 'blocked_or_access_denied' && error.abortRetries)
  assert.deepEqual(input.calls, [employer, client])
})
