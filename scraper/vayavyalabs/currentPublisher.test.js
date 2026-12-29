import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CAREERS_URL, HOMEPAGE_URL, run, SOURCE } from './script.js'

const publisher = 'Vayavya Labs Pvt. Ltd.'
const roleUrl = id => `${HOMEPAGE_URL}current_opening/${id}/`
const india = { title: 'Software Engineer', url: roleUrl('software-engineer') }
const foreign = { title: 'Staff Engineer', url: roleUrl('staff-engineer') }
const unavailable = { title: 'Principal Architect', url: roleUrl('principal-architect') }
const unknown = { title: 'Engineering Manager', url: roleUrl('engineering-manager') }

const html = (title, url, body) => `<!doctype html><title>${title} - ${publisher}</title>
  <link rel="canonical" href="${url}">${body}`
const home = html('Home', HOMEPAGE_URL, `<a href="${CAREERS_URL}">Careers</a>`)
const roster = cards => html('Careers', CAREERS_URL, `<h2>Current Openings</h2>${cards.map(card =>
  `<div class="premium-blog-post-outer-container current-openings"><h2 class="premium-blog-entry-title">
    <a href="${card.url}">${card.title}</a></h2></div>`).join('')}`)
const detail = (card, location) => html(card.title, card.url, `
  <meta property="article:published_time" content="2026-12-01T00:00:00+00:00"><h2>${card.title}</h2>
  <div data-elementor-type="wp-post">
    <div class="elementor-widget-text-editor" data-widget_type="text-editor.default">
      <p><strong>Years of Experience:</strong> 3-5 years<br><strong>Location:</strong> ${location}</p>
      <h3>Responsibilities</h3><ul><li>Implement testable features for the employer’s customer-facing platform.</li>
      <li>Collaborate with engineers to review changes and write project documentation.</li></ul>
    </div><a href="mailto:careers@vayavyalabs.com">Apply Now</a>
  </div>`)

const reply = (url, body, status = 200, headers = {}) => Object.defineProperty(new Response(body, {
  status, headers: { 'content-type': 'text/html', ...headers },
}), 'url', { value: url })

test('Vayavya matches the closing roster and retains India details across foreign and unavailable roles', async () => {
  const calls = []
  const cards = [unavailable, foreign, unknown, india]
  const jobs = await run({ fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    if (calls.length === 1) throw Object.assign(Error('Connection timed out'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
    if (url === HOMEPAGE_URL) return reply(url, home)
    if (url === CAREERS_URL) return reply(url, roster(cards))
    if (url === unavailable.url) return reply(url, 'WordPress temporarily unavailable', 500)
    if (url === foreign.url) return reply(url, detail(foreign, 'Mountain View, California, United States'))
    if (url === unknown.url) return reply(url, detail(unknown, 'Multiple Locations'))
    assert.equal(url, india.url)
    return reply(url, detail(india, 'Belagavi / Bengaluru | Pune'))
  } })
  assert.deepEqual(calls, [HOMEPAGE_URL, HOMEPAGE_URL, CAREERS_URL, ...cards.map(card => card.url), HOMEPAGE_URL, CAREERS_URL])
  assert.deepEqual(jobs.map(job => [job.title, job.country, job.location]), [[india.title, 'India', 'Belagavi / Bengaluru / Pune, India']])
  assert.equal(jobs[0].applyUrl, 'mailto:careers@vayavyalabs.com')
  assert.equal(jobs[0].postingDate, '2026-12-01')
  assert.deepEqual(jobs.nativeCollectionEvidence.held.map(row => [row.hold, row.status]), [
    ['detail-http-unavailable', 500], ['confirmed-foreign-worksite', 200], ['role-worksite-unverified', 200],
  ])
  assert.equal(readSourceObservationEvidence(jobs, SOURCE).observedVacancyCount, 4)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Vayavya stops a rate-limit response before reading the body or following other publishers', async () => {
  const calls = []
  let pulls = 0
  let canceled = false
  await assert.rejects(run({ fetchImpl: async url => {
    calls.push(url)
    const body = new ReadableStream({
      pull() { pulls += 1 },
      cancel() { canceled = true },
    }, { highWaterMark: 0 })
    return reply(url, body, 429, { 'retry-after': '90' })
  } }), { status: 429, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(calls, [HOMEPAGE_URL])
  assert.equal(pulls, 0)
  assert.equal(canceled, true)
})

test('Vayavya fails closed when the same careers publisher declares a changed roster during closing', async () => {
  let reads = 0
  await assert.rejects(run({ fetchImpl: async url => {
    if (url === HOMEPAGE_URL) return reply(url, home)
    if (url === CAREERS_URL) {
      reads += 1
      return reply(url, roster(reads === 1 ? [india] : [foreign]))
    }
    assert.equal(url, india.url)
    return reply(url, detail(india, 'Bengaluru, Karnataka'))
  } }), /closing vacancy roster changed/)
  assert.equal(reads, 2)
})
