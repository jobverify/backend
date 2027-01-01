import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js'
import { CANONICAL_INDIA, CORPORATE, createSourceConfig, INDIA, listingURL, ORIGIN, readDescriptionWorksite, TERMS } from './parser.js'
import { run } from './script.js'

const id = 372
const title = 'Senior Accounting Analyst'
const date = '2026-09-05T09:30:00'
const roleUrl = ORIGIN + '/job-offer/senior-accounting-analyst/'
const description = '<p><strong>Location: Pune (Hybrid)</strong></p>'
  + '<p>Lead reconciliations, document controls and review monthly accounting reports with the shared services team.</p>'
  + '<p>Applicants should have experience reviewing ledgers and communicating findings to project owners.</p>'

const corporatePage = '<h1>Forvis Mazars</h1><a href="' + INDIA + '">India</a>'
const indiaPage = '<h1>India</h1><link rel="canonical" href="' + CANONICAL_INDIA
  + '"><link rel="https://api.w.org/" href="' + ORIGIN + '/wp-json/">'
  + '<select class="job-posts__filter" name="location"><option>Pune (Delivery Platform), India</option></select>'
const terms = JSON.stringify({
    status: 200, headers: { Allow: 'GET', 'X-WP-Total': 10, 'X-WP-TotalPages': 1 },
    body: [
      { id: 5, taxonomy: 'location', name: 'Pune (Delivery Platform), India', slug: 'pune', count: 1 },
      { id: 6, taxonomy: 'location', name: 'Kuching, Malaysia', slug: 'kuching', count: 1 },
      { id: 7, taxonomy: 'location', name: 'Makati City, Philippines', slug: 'makati', count: 1 },
      { id: 8, taxonomy: 'location', name: 'Gurugram, India', slug: 'gurugram', count: 1 },
      { id: 9, taxonomy: 'location', name: 'Remote', slug: 'remote', count: 1 },
      { id: 10, taxonomy: 'location', name: 'Chiang Mai', slug: 'chiang-mai', count: 1, parent: 11 },
      { id: 11, taxonomy: 'location', name: 'Bangkok, Thailand', slug: 'bangkok', count: 2, parent: 0 },
      { id: 12, taxonomy: 'location', name: 'Pune, India', slug: 'conflicting-pune', count: 1, parent: 11 },
      { id: 13, taxonomy: 'location', name: 'Bengaluru', slug: 'bengaluru', count: 1, parent: 8 },
      { id: 14, taxonomy: 'location', name: 'Unresolved Office', slug: 'unresolved', count: 1, parent: 14 },
    ],
})

function config() {
  const native = createSourceConfig({ now: () => '2026-12-30T00:00:00Z' })
  native.handoffs[0].verify(corporatePage)
  native.handoffs[1].verify(indiaPage)
  native.handoffs[2].verify(terms)
  assert.equal(native.handoffs[0].url, CORPORATE)
  return native
}

function listing(native, text = description, taxonomy = [], renderedTitle = title, contract = {}) {
  return native.parseListing(JSON.stringify({
    status: 200, headers: { Allow: 'GET', 'X-WP-Total': 1, 'X-WP-TotalPages': 1 },
    body: [{ id, status: 'publish', type: 'job-offer', title: { rendered: renderedTitle }, date_gmt: date,
      slug: 'senior-accounting-analyst', link: roleUrl, location: taxonomy, content: { rendered: text, protected: false },
      ...contract }],
  }), listingURL(1))
}

function detail(text = description, sidebar = '', renderedTitle = title) {
  const webpage = JSON.stringify({
    '@type': 'WebPage', '@id': roleUrl, url: roleUrl, datePublished: date + '+00:00', isPartOf: { '@id': ORIGIN + '/#website' },
  })
  return '<link rel="canonical" href="' + roleUrl + '"><h1 class="white">' + renderedTitle + '</h1>'
    + '<div class="job-offer-content__content"><div class="wysiwyg-editor">' + text + '</div></div>' + sidebar
    + '<button data-apply-button data-job-id="' + id + '" data-job-title="' + renderedTitle + '">Apply now</button>'
    + '<script type="application/ld+json">' + webpage + '</script>'
}

test('Forvis verifies the authored worksite in the roster and the matching role detail', () => {
  const native = config(), page = listing(native), [row] = page.records
  assert.deepEqual(page.errors, [])
  assert.equal(native.candidateForIndia(row), true)
  const role = native.parseDetail(detail(), row)
  assert.equal(role.nativeDescriptionWorksite.authoredLabel, 'Location: Pune (Hybrid)')
  assert.equal(role.nativeDescriptionWorksite.workArrangement, 'Hybrid')
  assert.deepEqual(role.nativeCountryAddresses, [{
    raw: { addressLocality: 'Pune' }, country: 'India', nativeCountryRaw: null,
    countryEvidence: 'authored-location-field-with-explicit-India-city-or-region',
  }])
  assert.equal(role.nativePostedDate.raw, date + 'Z')
  assert.equal(role.nativePostedDate.iso, date + '.000Z')
  assert.equal(role.nativeApplicationEntry.jobId, String(id))
})

test('Forvis holds a location with missing country even when the same job has a foreign taxonomy term', () => {
  const [row] = listing(config(), '<p>Conduct due diligence and prepare reports.</p>', [6, 9]).records
  assert.deepEqual(row.countries, ['Malaysia'])
  assert.equal(row.countryScopeUnresolved, true)
})

test('Forvis resolves published taxonomy parents and holds conflicting or cyclic term chains', () => {
  const native = config()
  const duties = '<p>Review monthly financial statements, prepare statutory reports and consult colleagues across assurance teams.</p>'
  const foreign = listing(native, duties, [10, 11]).records[0]
  assert.deepEqual(foreign.countries, ['Thailand'])
  assert.equal(foreign.countryScopeUnresolved, false)
  assert.equal(native.candidateForIndia(foreign), false)

  const india = listing(native, duties, [13]).records[0]
  assert.deepEqual(india.countries, ['India'])
  const role = native.parseDetail(detail(duties, '<div class="job-offer-content__location"><p>Bengaluru</p></div>'), india)
  assert.deepEqual(role.nativeCountryAddresses, [{ raw: { addressLocality: 'Bengaluru' }, country: 'India',
    nativeCountryRaw: null, countryEvidence: 'native-location-taxonomy-parent-country' }])

  for (const id of [12, 14]) {
    const unresolved = listing(native, duties, [id]).records[0]
    assert.deepEqual(unresolved.countries, [])
    assert.equal(unresolved.countryScopeUnresolved, true)
  }
})

const contractSidebar = label => '<div class="job-offer-content__contract-type"><p class="h5">Type of contract</p><p>'
  + label + '</p></div>'
const contractTerms = (ids, slugs) => ({ 'contract-type': ids,
  class_list: ['post-' + id, ...slugs.map(slug => 'contract-type-' + slug)] })

function pagedRoster({ changeClosingPage = false, changeClosingTerms = false, contract = {}, contractLabel } = {}) {
  const rows = Array.from({ length: 101 }, (_, index) => {
    const slug = index === 0 ? 'senior-accounting-analyst' : 'advisory-role-' + index
    return { id: index === 0 ? id : 2000 + index, status: 'publish', type: 'job-offer', slug,
      title: { rendered: index === 0 ? title : 'Advisory Associate ' + index }, date_gmt: date,
      link: ORIGIN + '/job-offer/' + slug + '/', location: [index === 0 ? 5 : 6],
      content: { rendered: index === 0 ? description : '<p>Prepare reports for the advisory team.</p>', protected: false },
      ...(index === 0 ? contract : {}) }
  })
  const page = (body, link) => JSON.stringify({ status: 200, body,
    headers: { Allow: 'GET', 'X-WP-Total': rows.length, 'X-WP-TotalPages': 2, Link: link } })
  const reads = new Map()
  const transport = async url => {
    reads.set(url, (reads.get(url) ?? 0) + 1)
    const changed = { ...rows[100], title: { rendered: 'Updated advisory role' } }
    const second = changeClosingPage && reads.get(url) === 2 ? changed : rows[100]
    const taxonomy = changeClosingTerms && reads.get(TERMS) === 2 ? terms.replace('"parent":11', '"parent":8') : terms
    const documents = new Map([
      [CORPORATE, corporatePage], [INDIA, indiaPage], [TERMS, taxonomy],
      [listingURL(1), page(rows.slice(0, 100), '<' + listingURL(2) + '>; rel="next"')],
      [listingURL(2), page([second], '<' + listingURL(1) + '>; rel="prev"')],
      [roleUrl, detail(description, '<div class="job-offer-content__location"><p>Pune (Delivery Platform), India</p></div>'
        + (contractLabel ? contractSidebar(contractLabel) : ''))],
    ])
    assert.ok(documents.has(url), 'Unexpected public read ' + url)
    return { url, status: 200, headers: { 'content-type': url.includes('/wp-json/') ? 'application/json' : 'text/html' },
      body: Buffer.from(documents.get(url)), bodyComplete: true }
  }
  return { transport, reads }
}

test('Forvis verifies the India inventory when both regional pages reconcile and all worksites qualify', async () => {
  const { transport, reads } = pagedRoster()
  const jobs = await run({ transport, now: () => '2026-12-30T00:00:00Z' })
  assert.equal(reads.get(listingURL(2)), 2)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceListingComplete, true)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 101)
  assert.equal(evidence.indiaFacetCount, 1)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('Forvis carries corroborated fixed-term and full-time terms through the registered job output', async () => {
  const { transport } = pagedRoster({
    contract: contractTerms([157, 154], ['fixed-term', 'full-time']), contractLabel: 'Fixed-term',
  })
  const [job] = await run({ transport, now: () => '2026-12-30T00:00:00Z' })
  assert.equal(job.sourceEmploymentType, 'Fixed-term / Full Time')
  assert.equal(job.employmentType, 'Contract')
  assert.deepEqual(job.nativeContractType.nativeTermIds, [157, 154])
  assert.equal(job.nativeContractType.visibleLabel, 'Fixed-term')
  assert.equal(normalizeScrapedJob(job).employmentType, 'Contract')
})

test('Forvis retains permanent terms and recognizes a fixed-term internship alongside its displayed contract label', () => {
  const native = config()
  const fullTime = listing(native, description, [], title, contractTerms([154, 156], ['full-time', 'permanent'])).records[0]
  const fullTimeType = native.parseDetail(detail(description, contractSidebar('Full Time')), fullTime).nativeContractType
  assert.equal(fullTimeType.sourceEmploymentType, 'Full Time / Permanent')
  assert.equal(fullTimeType.employmentType, 'Full-time')

  const internship = listing(native, description, [], title, contractTerms([157, 153], ['fixed-term', 'internship'])).records[0]
  const internshipType = native.parseDetail(detail(description, contractSidebar('Fixed-term')), internship).nativeContractType
  assert.equal(internshipType.sourceEmploymentType, 'Fixed-term / Internship')
  assert.equal(internshipType.employmentType, 'Internship')
})

test('Forvis retains the vacancy and avoids a full-time default when contract evidence is missing or inconsistent', async () => {
  for (const [contract, contractLabel, status] of [
    [contractTerms([], []), undefined, 'unpublished'],
    [contractTerms([154], ['full-time']), 'Internship', 'unresolved'],
    [contractTerms([154, 155], ['full-time', 'part-time']), 'Full Time', 'unresolved'],
  ]) {
    const { transport } = pagedRoster({ contract, contractLabel })
    const [job] = await run({ transport, now: () => '2026-12-30T00:00:00Z' })
    assert.equal(job.sourceDetailComplete, true)
    assert.equal(job.nativeContractType.status, status)
    assert.equal(job.sourceEmploymentType, null)
    assert.equal(job.sourceEmploymentTypeUnresolved, true)
    assert.equal(normalizeScrapedJob(job).employmentType, null)
  }
})

test('Forvis retains verified India roles and holds inventory completeness when the last regional page changes', async () => {
  const { transport, reads } = pagedRoster({ changeClosingPage: true })
  const jobs = await run({ transport, now: () => '2026-12-30T00:00:00Z' })
  assert.equal(reads.get(listingURL(2)), 2)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(jobs[0].nativeCollectionEvidence.closingInventoryMatches, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Forvis downgrades coverage when the closing location taxonomy changes', async () => {
  const { transport, reads } = pagedRoster({ changeClosingTerms: true })
  const jobs = await run({ transport, now: () => '2026-12-30T00:00:00Z' })
  assert.equal(reads.get(TERMS), 2)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].nativeCollectionEvidence.closingInventoryMatches, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Forvis keeps an empty regional envelope unverified', async () => {
  const { transport } = pagedRoster()
  const jobs = await run({ now: () => '2026-12-30T00:00:00Z', transport: async url => {
    const response = await transport(url)
    if (url !== listingURL(1)) return response
    const body = JSON.stringify({ status: 200, body: [], headers: { Allow: 'GET', 'X-WP-Total': 0, 'X-WP-TotalPages': 0 } })
    return { ...response, body: Buffer.from(body) }
  } })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Forvis propagates cancellation during the final roster read', async () => {
  const { transport, reads } = pagedRoster()
  const controller = new AbortController()
  const reason = Error('Cancelled at the closing roster')
  await assert.rejects(run({ signal: controller.signal, now: () => '2026-12-30T00:00:00Z', transport: async url => {
    const response = await transport(url)
    if (url === listingURL(2) && reads.get(url) === 2) controller.abort(reason)
    return response
  } }), error => error === reason)
})

test('Forvis keeps grouped cities and an explicitly named India region', () => {
  const grouped = readDescriptionWorksite('<p>Location: Gurgaon / Jaipur</p>')
  assert.deepEqual(grouped.addresses, [{ addressLocality: 'Gurugram' }, { addressLocality: 'Jaipur' }])
  assert.deepEqual(readDescriptionWorksite('<p>Location: Gurgaon and Pune</p>').addresses,
    [{ addressLocality: 'Gurugram' }, { addressLocality: 'Pune' }])
  const regional = readDescriptionWorksite('<p>Location- Delhi/NCR location</p>')
  assert.deepEqual(regional.addresses, [{ addressLocality: null, addressRegion: 'Delhi NCR' }])
})

test('Forvis refuses incidental geography, mixed worksites and conflicting public worksite fields', () => {
  assert.equal(readDescriptionWorksite('<p>We serve clients in Mumbai and abroad.</p>'), null)
  assert.equal(readDescriptionWorksite('<p>Location: Mumbai / Singapore</p>'), null)
  assert.equal(readDescriptionWorksite('<p>Location: Mumbai</p><p>Location: Pune</p>'), null)

  const native = config(), [row] = listing(native).records
  assert.throws(() => native.parseDetail(detail(description, '<div class="job-offer-content__location"><p>Singapore</p></div>'), row),
    /authored India worksite and public role location disagree/)
  const tagged = listing(native, description, [5]).records[0]
  const role = native.parseDetail(detail(description, '<div class="job-offer-content__location"><p>Pune (Delivery Platform), India</p></div>'), tagged)
  assert.equal(role.nativeDescriptionWorksite.workArrangement, 'Hybrid')
  assert.equal(role.nativeCountryAddresses[0].raw.addressLocality, 'Pune')
})

test('Forvis adds a corroborated secondary worksite and rejects conflicting city assignments', () => {
  const native = config()
  const sidebar = '<div class="job-offer-content__location"><p>Gurugram, India</p></div>'
  const grouped = description.replace('Pune (Hybrid)', 'Gurugram/ Jaipur')
  const role = native.parseDetail(detail(grouped, sidebar), listing(native, grouped, [8]).records[0])
  assert.deepEqual(role.nativeCountryAddresses.map(address => address.raw.addressLocality), ['Gurugram', 'Jaipur'])
  assert.equal(role.nativeCountryAddresses[1].countryEvidence, 'authored-location-field-with-explicit-India-city-or-region')
  const conflict = description.replace('Pune (Hybrid)', 'Jaipur')
  assert.throws(() => native.parseDetail(detail(conflict, sidebar), listing(native, conflict, [8]).records[0]),
    /authored India worksite contradicts the native location taxonomy/)
})

test('Forvis excludes the general talent pool while preserving a job that works on it', () => {
  const native = config()
  const sidebar = '<div class="job-offer-content__location"><p>Pune (Delivery Platform), India</p></div>'
  const pool = '<p>Please register in our talent pool to share your career interests with the recruiting team.</p>'
    + '<p>We will contact you when a suitable position becomes available.</p>'
  const poolTitle = 'Talent Pool – India Delivery Platform'
  const [poolRow] = listing(native, pool, [5], poolTitle).records
  assert.equal(native.parseDetail(detail(pool, sidebar, poolTitle), poolRow).exclusionReason,
    'native-talent-pool-for-future-openings')
  const openingTitle = 'Talent Pool Coordinator'
  const opening = description + '<p>Manage the applicant pipeline and coordinate with hiring managers.</p>'
  const [openingRow] = listing(native, opening, [5], openingTitle).records
  assert.equal(native.parseDetail(detail(opening, sidebar, openingTitle), openingRow).excluded, undefined)
})

test('Forvis verifies an explicit job assignment to the Gurgaon office in both employer descriptions', () => {
  const assignment = '<p>We are seeking an analyst to join our Assurance team in our Gurgaon office.</p>'
  const duties = description.replace(/<p><strong>[^<]+<\/strong><\/p>/, '')
  const native = config()
  const [row] = listing(native, assignment + duties).records
  assert.equal(native.candidateForIndia(row), true)
  const role = native.parseDetail(detail(assignment + duties), row)
  assert.equal(role.nativeDescriptionWorksite.workArrangement, null)
  assert.deepEqual(role.nativeCountryAddresses, [{
    raw: { addressLocality: 'Gurugram' }, country: 'India', nativeCountryRaw: null,
    countryEvidence: 'authored-office-assignment',
  }])
  assert.equal(role.nativePostedDate.raw, date + 'Z')
  assert.throws(() => native.parseDetail(detail(assignment.replace('Gurgaon', 'Pune') + duties), row),
    /REST\/public description mismatch/)
  assert.equal(readDescriptionWorksite(assignment + '<p>Location: Pune</p>'), null)
  assert.equal(readDescriptionWorksite('<p hidden>' + assignment.slice(3)), null)
  assert.equal(readDescriptionWorksite('<p>We advise teams in our Gurgaon office.</p>'), null)
})

test('Forvis resolves explicit foreign title assignments using its location taxonomy', () => {
  const native = config()
  const duties = '<p>Review monthly accounts.</p>'
  for (const [where, country] of [['the Philippines', 'Philippines'], ['Kuching', 'Malaysia']]) {
    const page = listing(native, duties, [], title + ' (Based in ' + where + ')')
    assert.deepEqual(page.errors, [])
    assert.deepEqual(page.records[0].countries, [country])
    assert.equal(native.candidateForIndia(page.records[0]), false)
  }
  for (const [role, body] of [
    [title + ' in Kuching', duties],
    [title + ' (Based in Unknown City)', duties],
    [title + ' (Based in Kuching)', description],
    [title + ' (Based in Kuching)', duties + '<p>Location: Pune / Singapore</p>'],
  ]) {
    const page = listing(native, body, [], role)
    assert.equal(page.errors.length, 1)
    assert.deepEqual(page.records[0].countries, [])
  }
})
