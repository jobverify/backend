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

const card = (title, experience, index, applicationRole = null, country = 'India') => [
  '<div class="accordion-body">',
  '<p class="roboto-medium">' + title + '</p>',
  '<p class="text-gray">Finance <span>|</span> ' + country + ' <span>|</span> ' + experience + '</p>',
  '<p class="applyNowBtn" data-id="' + index + '">Apply Now</p>',
  '<div class="careerPagePopup applyPopup' + index + '" data-id="' + index + '" aria-hidden="true">',
  '<div class="col-lg-8">',
  '<div><h3>What You Will Own</h3><p>Review accounting controls for the team.</p></div>',
  '<div><h3>Where Your Expertise Meets Our Future</h3><p>Financial reporting experience.</p></div>',
  applicationRole === null
    ? '<form><div><h3>Application</h3><p>Application controls stay outside the extracted criteria.</p></div></form>'
    : '<form action="/careers/opportunities/" method="post"><div hidden><input type="hidden" name="your-role" value="'
      + applicationRole + '"></div><button type="submit">Apply Now</button></form>',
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

const scopedCareers = careers.replace('<select class="companySelector"><option value="">All</option></select>',
  '<select class="companySelector"><option value="">All</option><option value="tally-solutions">Tally Solutions</option>'
  + '<option value="tally-education">Tally Education</option></select>')
  .replace('<select class="countrySelector"><option value="">All</option></select>',
    '<select class="countrySelector"><option value="">All</option><option value="india">India</option>'
    + '<option value="middle-east">Middle East</option></select>')
  .replace('function loadCareersPageData()', `$('body').on('click', '.applyNowBtn', function() {
    var popupID = $(this).attr('data-id'); $('.applyPopup' + popupID).modal('show');
  }); function loadCareersPageData()`)

function scopedCapture({ opening, closing = opening, tally, education = [], india = opening,
  closingTally = tally, closingEducation = education, advertisedCount = null }) {
  const calls = []
  const countLabel = advertisedCount === null ? '' : `<div class="roboto-medium">${advertisedCount} jobs in 2 Country in 2 Company.</div>`
  let rosterReads = 0, tallyReads = 0, educationReads = 0
  return { calls, async fetchImpl(url, init) {
    calls.push([url, init.method, init.body])
    if (url === CAREER_PAGE_URL) return response(url, scopedCareers + countLabel)
    assert.equal(url, LISTING_URL)
    assert.equal(init.method, 'POST')
    const filters = new URLSearchParams(init.body)
    const company = filters.get('companySelector')
    const country = filters.get('countrySelector')
    let rows
    if (company === 'tally-solutions') rows = tallyReads++ === 0 ? tally : closingTally
    else if (company === 'tally-education') rows = educationReads++ === 0 ? education : closingEducation
    else if (country === 'india') rows = india
    else rows = rosterReads++ === 0 ? opening : closing
    return response(url, rows.length ? payload(...rows) : JSON.stringify({ creersList: '' }))
  } }
}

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

test('reconciles the company filter against the broad roster and keeps its India role when the country filter omits it', async () => {
  const title = 'Software Development Engineer - Bangalore'
  const employee = index => card(title, '4-8 years', index, title)
  const education = index => card('Associate Regional Manager - Chandigarh', '3-5 years', index, 'Associate Regional Manager - Chandigarh')
  const unresolved = index => card('Treasury Manager - Bangalore', '5 years', index, 'Treasury Manager - Bangalore')
  const config = {
    opening: [employee(0), education(1), unresolved(2)], closing: [unresolved(0), employee(1), education(2)],
    tally: [employee(0)], education: [education(0)], india: [education(0), unresolved(1)],
  }
  const transport = scopedCapture(config)
  const jobs = await runner().run({ fetchImpl: transport.fetchImpl })
  assert.equal(transport.calls.length, 7)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].title, title)
  assert.equal(jobs[0].city, 'Bangalore')
  assert.equal(jobs[0].sourceEmployerEvidence.method, 'publisher-company-filter')
  assert.equal(jobs[0].nativeApplicationTitle, title)
  assert.equal(jobs[0].applicationUrlIsGeneric, true)
  assert.equal(jobs[0].postingDate, null)
  assert.equal(jobs[0].requisitionId, null)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.scope.indiaCardsOmittedByFilter, 1)
  assert.equal(jobs.nativeCollectionEvidence.qualifiedOtherEmployerIndiaCards, 1)
  assert.equal(jobs.nativeCollectionEvidence.unresolvedIndiaCards, 1)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)

  const renumbered = scopedCapture({ ...config, opening: config.closing, closing: config.opening })
  const repeat = await runner().run({ fetchImpl: renumbered.fetchImpl })
  assert.equal(repeat[0].jobId, jobs[0].jobId)
})

const completeRoster = () => {
  const tallyTitle = 'Software Development Engineer - Bangalore'
  const educationTitle = 'Associate Regional Manager - Chandigarh'
  const tally = card(tallyTitle, '4-8 years', 0, tallyTitle)
  const education = card(educationTitle, '3-5 years', 1, educationTitle)
  const foreign = card('Account Manager - Dubai', '5 years', 2, 'Account Manager - Dubai', 'Middle East')
  return { opening: [tally, education, foreign], tally: [tally], education: [education], india: [education], advertisedCount: 3 }
}

test('verifies the Tally Solutions India roster when the country filter omits a role', async () => {
  const transport = scopedCapture(completeRoster())
  const jobs = await runner().run({ fetchImpl: transport.fetchImpl })

  assert.deepEqual(jobs.map(job => job.title), ['Software Development Engineer - Bangalore'])
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.advertisedPublicCards, 3)
  assert.equal(jobs.nativeCollectionEvidence.configuredIndiaRosterComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.scope.indiaCardsOmittedByFilter, 1)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.listingComplete, true)
  assert.equal(evidence.reportedTotal, 1)
  assert.equal(evidence.indiaFacetCount, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('an advertised count mismatch or an unrecognized work country leaves the roster incomplete', async () => {
  const roster = completeRoster()
  for (const config of [
    { ...roster, advertisedCount: 4 },
    { ...roster, opening: roster.opening.map(row => row.replace('Middle East', 'Location pending')) },
  ]) {
    const { fetchImpl } = scopedCapture(config)
    const jobs = await runner().run({ fetchImpl })

    assert.equal(jobs.length, 1)
    assert.equal(jobs.nativeCollectionEvidence.configuredIndiaRosterComplete, false)
    assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  }
})

test('changing employer filter membership invalidates a previously matched role', async () => {
  const { fetchImpl } = scopedCapture({ ...completeRoster(), closingTally: [] })
  await assert.rejects(runner().run({ fetchImpl }), /employer filter membership changed/)
})

test('a capped return keeps the reconciled roster evidence without certifying zero vacancies', async () => {
  const { fetchImpl } = scopedCapture(completeRoster())
  const jobs = await runner().run({ fetchImpl, maxJobs: 0 })

  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.configuredIndiaRosterComplete, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('holds a company-filtered card when its application names another role or the roster has a conflicting copy', async () => {
  const title = 'Software Development Engineer - Bangalore'
  const mismatched = card(title, '4-8 years', 0, 'An unrelated position')
  const verified = card(title, '4-8 years', 0, title)
  const variants = [
    { opening: [mismatched], tally: [mismatched] },
    { opening: [verified], tally: [verified.replace('Review accounting controls', 'Own a separate program')] },
    { opening: [verified], tally: [verified], education: [verified] },
  ]
  for (const config of variants) {
    const { fetchImpl } = scopedCapture(config)
    const jobs = await runner().run({ fetchImpl })
    assert.equal(jobs.length, 0)
    assert.equal(jobs.nativeCollectionEvidence.unresolvedIndiaCards, 1)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  }
})

test('requires a stable closing roster before returning employer-qualified vacancies', async () => {
  const title = 'Software Development Engineer - Bangalore'
  const opening = card(title, '4-8 years', 0, title)
  const closing = card(title, '5-9 years', 0, title)
  const { fetchImpl } = scopedCapture({ opening: [opening], closing: [closing], tally: [opening] })
  await assert.rejects(runner().run({ fetchImpl }), /changed during reconciliation/)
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
