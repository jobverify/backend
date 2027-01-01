import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { generateFingerprint } from '../utils/applicationIdentity.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const provider = getScraperCatalog().find(entry => entry.source === 'rysunlabs')
const homepage = 'https://www.rysun.com/'
const board = homepage + 'current-openings/'
const contact = homepage + 'contact-us/'
const client = homepage + 'wp-content/themes/rysun-theme/assets/js/custom.js?ver=0.42%202000'
const description = 'Maintain monitoring for service health and troubleshoot application incidents. Document effective resolutions for service owners.'
const title = 'Support Engineer'

function form(id, role, reference) {
  return `<form class="career-form" method="post" action="${board}apply-form/">
    <input type="hidden" name="job_id" value="${id}">
    <input type="hidden" name="job_title" value="${role}">
    <input type="hidden" name="job_front_id" value="${reference}">
    <input type="submit" name="applynow_button" value="Apply Now">
  </form>`
}

function card(id, role, location) {
  const reference = 'RYS-JID-' + id
  const target = 'flush-collapse' + id
  return `<div class="accordion-item listing-block">
    <div class="accordion-job-listing">
      <button type="button" data-bs-toggle="collapse" data-bs-target="#${target}" aria-controls="${target}">
        <span class="job-title">${role}</span><span class="job-location">${location}</span>
      </button>
      ${form(id, role, reference)}
    </div>
    <div id="${target}" class="accordion-collapse collapse" data-bs-parent="#accordionFlushExample">
      <div class="job-detail-id">${reference}</div>
      <div class="job-detail-openings">1</div>
      <div class="job-detail-publish">07-Dec-2026</div>
      <div class="job-description">${role}</div>
      <div class="job-content"><p>${description}</p></div>
      ${form(id, role, reference)}
    </div>
  </div>`
}
const bothCards = card('1', title, 'Ahmedabad / Pune') + card('2', 'DBA', 'Ahmedabad')
const openings = cards => `<link rel="canonical" href="${board}">
  <div class="job-listing-main-section">
    <select id="joblocation"><option value="Ahmedabad">Ahmedabad</option><option value="Pune">Pune</option><option value="US">US</option></select>
    <div class="jobs-list"><div id="accordionFlushExample">${cards}</div></div>
  </div>
  <a href="${contact}#india-address">India</a>
  <script src="${client}"></script>`

function replay({ cards = bothCards, closingCards = cards, status = 200 } = {}) {
  const requests = []
  let boardReads = 0
  return {
    requests,
    fetchImpl: async (url, options) => {
      assert.equal(options.method, 'GET')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      requests.push(url)
      const pages = {
        [homepage]: `<a href="${board}">Current Openings</a>`,
        [contact]: `<link rel="canonical" href="${contact}"><div id="india-address">Rysun Labs Pvt Ltd India
          Ahmedabad University Campus, Ahmedabad 380009, Gujarat, India.
          East Court, Pune 411014, Maharashtra, India.</div>`,
        [board]: openings(boardReads ? closingCards : cards),
        [client]: '/* unreviewed filter fixture */',
      }
      if (url === board) boardReads++
      assert.ok(Object.hasOwn(pages, url), 'unexpected request: ' + url)
      return { status: url === board ? status : 200, url, text: async () => pages[url] }
    },
  }
}
const run = fetchImpl => createCatalogScraper(provider).run({ fetchImpl })

test('Rysun extracts dated role descriptions and keeps shared application links distinct by role', async () => {
  const { requests, fetchImpl } = replay()
  const jobs = await run(fetchImpl)
  assert.deepEqual(requests, [homepage, contact, board, client, board, client])
  assert.deepEqual(jobs.map(job => job.title), [title, 'DBA'])
  assert.deepEqual(jobs[0].locations.map(place => place.city), ['Ahmedabad', 'Pune'])
  assert.equal(jobs[0].postingDate, '2026-12-07')
  assert.equal(jobs[0].sourcePostingDateIsExact, false)
  assert.equal(jobs[0].jobDescription, description)
  assert.ok(jobs.every(job => job.applyUrl === board && job.applicationUrlIsGeneric))
  assert.equal(new Set(jobs.map(generateFingerprint)).size, 2)
  assert.equal(readSourceObservationEvidence(jobs, 'rysunlabs').observedVacancyCount, 2)
  assert.equal(readInventoryEvidence(jobs).reason, 'unreviewed-job-filter')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Rysun holds roles whose worksite is outside the published India offices', async () => {
  const { fetchImpl } = replay({ cards: card('1', title, 'Ahmedabad / US') + card('2', 'DBA', 'Ahmedabad') })
  const jobs = await run(fetchImpl)
  assert.deepEqual(jobs.map(job => job.jobId), ['2'])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.match(readInventoryEvidence(jobs).reason, /unresolved-role-worksites/)
  assert.equal(readSourceObservationEvidence(jobs, 'rysunlabs').observedVacancyCount, 2)
})

test('Rysun rejects a mismatched application identity or changed closing roster', async () => {
  const mismatched = bothCards.replace('name="job_front_id" value="RYS-JID-1"', 'name="job_front_id" value="RYS-JID-2"')
  await assert.rejects(run(replay({ cards: mismatched }).fetchImpl), /role identity/)
  await assert.rejects(run(replay({ closingCards: card('2', 'DBA', 'Ahmedabad') }).fetchImpl), /inventory changed/)
})

test('Rysun rejects an HTTP failure and keeps an unfamiliar empty board unverified', async () => {
  await assert.rejects(run(replay({ status: 503 }).fetchImpl), /HTTP 503/)
  const jobs = await run(replay({ cards: '' }).fetchImpl)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
