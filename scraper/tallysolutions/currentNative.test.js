import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { CAREER_PAGE_URL, LISTING_URL, readPublishedCards } from './currentNative.js'

const fields = ['companySelector', 'countrySelector', 'departmentSelector']
const careers = [
  '<link rel="canonical" href="' + CAREER_PAGE_URL + '"><div id="careersList"></div>',
  ...fields.map(name => '<input type="hidden" id="' + name + 'Value" value="">'
    + '<select class="' + name + '"><option value="">All</option></select>'),
  '<script>$(document).ready(function() { function loadCareersPageData() {',
  ...fields.map(name => "var " + name + " = $('#" + name + "Value').val();"),
  'var data = {companySelector, countrySelector, departmentSelector};',
  'var ajaxurl = "' + LISTING_URL + '";',
  '$.post(ajaxurl, data, function(response) {',
  "var result = JSON.parse(response); $('#careersList').append(result.creersList);",
  '}); } });</script>',
].join('')

const card = (title, experience, index) => [
  '<div class="accordion-body">',
  '<p class="roboto-medium">' + title + '</p>',
  '<p class="text-gray">Finance <span>|</span> India <span>|</span> ' + experience + '</p>',
  '<p class="applyNowBtn" data-id="' + index + '">Apply Now</p>',
  '<div class="careerPagePopup applyPopup' + index + '" data-id="' + index + '" aria-hidden="true">',
  '<div class="col-lg-8">',
  '<div><h3>What You Will Own</h3><p>Review accounting controls for the team.</p></div>',
  '<div><h3>Where Your Expertise Meets Our Future</h3><p>Financial reporting experience.</p></div>',
  '<form><div><h3>Application</h3><p>Application controls stay outside the extracted criteria.</p></div></form>',
  '</div></div></div>',
].join('')
const payload = (...cards) => JSON.stringify({
  creersList: '<div class="accordion-item"><h2 class="accordion-button">Corporate Finance</h2>'
    + cards.join('') + '</div>',
})
const response = (url, body, status = 200, headers = {}) => {
  const result = new Response(body, { status, headers: { 'content-type': 'text/html; charset=UTF-8', ...headers } })
  Object.defineProperty(result, 'url', { value: url })
  return result
}
const runner = () => buildScrapers().find(item => item.name === 'tallysolutions')

test('reads multiple same-title cards and joins only their public vacancy dialogs', () => {
  const cards = readPublishedCards(payload(card('Treasury Manager', '4-8 years', 0), card('Treasury Manager', '3-7 years', 1)))
  assert.equal(cards.length, 2)
  assert.deepEqual(cards.map(item => item.experienceRequired), ['4-8 years', '3-7 years'])
  assert.deepEqual(cards[0].sections.map(item => item.heading), ['What You Will Own', 'Where Your Expertise Meets Our Future'])
  assert.throws(() => readPublishedCards(payload(card('First', '2 years', 0), card('Second', '4 years', 0))), /ambiguous public vacancy card/)
  assert.throws(() => readPublishedCards(JSON.stringify({ jobs: [] })), /published vacancy fragment/)
})

test('registered entry preserves mixed-employer observations without granting cleanup', async () => {
  const calls = []
  const jobs = await runner().run({
    async fetchImpl(url, init) {
      calls.push([url, init.method, init.body, init.credentials, init.redirect])
      return response(url, url === CAREER_PAGE_URL ? careers : payload(card('Treasury Manager', '4-8 years', 0)))
    },
  })
  assert.deepEqual(calls, [
    [CAREER_PAGE_URL, 'GET', undefined, 'omit', 'manual'],
    [LISTING_URL, 'POST', 'companySelector=&countrySelector=&departmentSelector=', 'omit', 'manual'],
  ])
  assert.equal(jobs.length, 0)
  assert.equal(readSourceObservationEvidence(jobs, 'tallysolutions').observedVacancyCount, 1)
  assert.equal(jobs.nativeCollectionEvidence.observedIndiaCards, 1)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('bare empty public fragment leaves inventory unverified', async () => {
  const jobs = await runner().run({
    fetchImpl: async url => response(url, url === CAREER_PAGE_URL ? careers : '{"creersList":""}'),
  })
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reason, 'empty-filter-fragment-without-verified-inventory')
})

test('changed vacancy declaration prevents the POST', async () => {
  const calls = []
  await assert.rejects(runner().run({
    async fetchImpl(url) {
      calls.push(url)
      return response(url, careers.replace('append(result.creersList)', 'append(result.changedFragment)'))
    },
  }), /fragment declaration changed/)
  assert.deepEqual(calls, [CAREER_PAGE_URL])
})

test('registered access challenge preserves original status and stops before listing collection', async () => {
  const calls = []
  await assert.rejects(runner().run({
    async fetchImpl(url) {
      calls.push(url)
      return response(url, null, 200, { 'cf-mitigated': 'challenge' })
    },
  }), error => error.httpStatus === 200 && error.accessChallenge === true
    && error.failureKind === 'blocked_or_access_denied'
    && error.nativeCollectionEvidence.originalResponses.length === 1)
  assert.deepEqual(calls, [CAREER_PAGE_URL])
})
