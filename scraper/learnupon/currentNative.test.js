import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ABOUT_URL, CAREERS_URL, FEED_URL } from './currentNative.js'
import { run } from './script.js'

const roleUrl = 'https://job-boards.greenhouse.io/learnupon/jobs/8910872002'
const title = 'Product Designer (FTC)'
const page = (url, pageTitle, body) => `<html><head><title>${pageTitle}</title>
  <link rel="canonical" href="${url}"></head><body>${body}</body></html>`
const careers = (city = 'Belgrade') => page(CAREERS_URL, 'LearnUpon Careers - Work, Learn, Have Fun!', `
  <div id="open-positions" class="open-pos"><div class="job-card"
    data-location='[["${city.toLowerCase()}","${city}"]]'>
    <a class="job-card__link" href="${roleUrl}"><h5>${title}</h5></a>
  </div></div><a href="${ABOUT_URL}">About</a>`)
const about = (city = 'Belgrade, Serbia') => page(ABOUT_URL, 'About - LearnUpon', `
  <section class="hover-cards"><h2>Our Offices</h2><span class="heading__text">${city}</span></section>`)
const detail = page(roleUrl, `Job Application for ${title} at LearnUpon`, `
  <h1>${title}</h1><div class="job__location">Belgrade</div>
  <p>Work Mode: Flex 1+ days per week in our Belgrade office.</p>`)
const feed = () => ({ meta: { total: 1 }, jobs: [{ id: 8910872002, company_name: 'LearnUpon', title, absolute_url: roleUrl,
  location: { name: 'Belgrade' }, offices: [{ id: 4023671002, name: 'Belgrade', location: null, child_ids: [], parent_id: 4051837002 }] }] })

function response(url, body, status = 200, headers = {}) {
  const packet = new Response(typeof body === 'string' || body == null ? body : JSON.stringify(body), {
    status, headers: { 'content-type': url === FEED_URL ? 'application/json' : 'text/html', ...headers },
  })
  Object.defineProperty(packet, 'url', { value: url })
  return packet
}

function transport(entries) {
  const calls = []
  return { calls, fetchImpl: async (url, options) => {
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    const next = entries[calls.length]
    assert(next)
    assert.equal(url, next[0])
    calls.push(url)
    return response(url, next[1], next[2], next[3])
  } }
}

test('reconciles a complete configured board with a first-party Belgrade office and a verified foreign scope', async () => {
  const fixture = transport([[CAREERS_URL, careers()], [FEED_URL, feed()], [ABOUT_URL, about()], [roleUrl, detail],
    [FEED_URL, feed()], [CAREERS_URL, careers()]])
  const jobs = await run(fixture)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(inventory.status, 'complete-inventory')
  assert.equal(inventory.reportedTotal, 1)
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.deepEqual(jobs.nativeCollectionEvidence.roles, [{ id: 8910872002, city: 'Belgrade', country: 'RS' }])
  assert.equal(fixture.calls.length, 6)
})

test('requires the employer’s exact authored office country before qualifying the blank native office', async () => {
  const fixture = transport([[CAREERS_URL, careers()], [FEED_URL, feed()], [ABOUT_URL, about('Belgrade')]])
  await assert.rejects(run(fixture), /published Belgrade office country could not be confirmed/)
  assert.equal(fixture.calls.length, 3)
})

test('requires the exact role location even when the company lists the Serbia office', async () => {
  const changed = detail.replace('class="job__location">Belgrade', 'class="job__location">Dublin')
  const fixture = transport([[CAREERS_URL, careers()], [FEED_URL, feed()], [ABOUT_URL, about()], [roleUrl, changed]])
  await assert.rejects(run(fixture), /exact Belgrade job worksite changed/)
  assert.equal(fixture.calls.length, 4)
})

test('holds the configured result when the closing native inventory changes', async () => {
  const fixture = transport([[CAREERS_URL, careers()], [FEED_URL, feed()], [ABOUT_URL, about()], [roleUrl, detail],
    [FEED_URL, { jobs: [], meta: { total: 0 } }]])
  await assert.rejects(run(fixture), /inventory changed during collection/)
  assert.equal(fixture.calls.length, 5)
})

test('hands a new location to the existing native extractor with the exact retained publisher and feed', async () => {
  const native = feed()
  Object.assign(native.jobs[0], { location: { name: 'Pune, India' },
    offices: [{ id: 4123470099, name: 'Pune', location: 'Pune, Maharashtra, India', child_ids: [], parent_id: null }],
    first_published: '2026-12-22T09:00:00+05:30', content: '<p>Design product workflows and turn user research into prototypes.</p>' })
  const fixture = transport([[CAREERS_URL, careers('Pune')], [FEED_URL, native]])
  const jobs = await run(fixture)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].title, title)
  assert.match(jobs[0].location, /Pune/i)
  assert.match(jobs[0].jobDescription, /turn user research into prototypes/)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(fixture.calls.length, 2)
})

test('preserves an exact 429 access challenge before consuming the body', async () => {
  const body = new ReadableStream({ pull() { assert.fail('Terminal body was consumed') } }, { highWaterMark: 0 })
  const packet = new Response(body, { status: 429, headers: { 'cf-mitigated': 'challenge' } })
  Object.defineProperty(packet, 'url', { value: CAREERS_URL })
  const calls = []
  await assert.rejects(run({ fetchImpl: async url => { calls.push(url); return packet } }), error => {
    assert.equal(error.httpStatus, 429)
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    return true
  })
  assert.deepEqual(calls, [CAREERS_URL])
})
