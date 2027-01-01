import assert from 'node:assert/strict'
import test from 'node:test'
import { models } from './models.js'
import { listedCountryScope, parseDetail, resolveStandardisedIndiaWorksite } from './parser.js'
import { verifyPublicRoleMetadata } from './publicRoleMetadata.js'

const title = 'Senior Software Engineer'
const category = 'Engineering & Technology'
const location = 'Ahmedabad, Gujarat, India'
const canonical = 'https://careers.arrow.com/us/en/job/R123/Senior-Software-Engineer'
const publishedAt = '2026-12-28T00:00:00.000+0000'
const row = {
  reqId: 'R123', jobId: 'R123', jobSeqNo: 'ARELUSR123ENUS', title, country: 'India', location,
  siteType: 'external', jobVisibility: ['external'], postedDate: publishedAt,
}
const duties = 'Lead implementation of software features for connected devices and review technical designs with the team. '
  + 'Write unit and integration tests, maintain engineering documentation, and collaborate with product teams to plan releases. '
  + 'Investigate customer-reported issues and deliver maintainable fixes.'
const publicTitle = title + ' job in ' + location + ' | ' + category + ' jobs at Arrow Electronics'
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')

test('Arrow qualifies a blank primary worksite only when native and authored India locations agree', () => {
  const listing = { ...row, country: '', location: '' }
  const detail = {
    ...listing, description: '<p>Role duties</p><h1><b>Location:</b></h1>IN-MH-Pune, India-Site B',
    standardised_multi_location: [{ isLocationStandardized: true, standardisedCountry: 'India',
      standardisedCity: 'Pune', standardisedState: 'Maharashtra', standardisedStateCode: 'MH',
      standardisedMapQueryLocation: 'Pune,Maharashtra,India' }],
  }
  const posting = { jobLocation: { address: { addressCountry: '', addressLocality: '', addressRegion: '' } } }
  assert.equal(listedCountryScope(listing), 'unresolved')
  assert.equal(listedCountryScope({ country: 'United States of America' }), 'foreign')
  assert.equal(listedCountryScope({ country: 'Hong Kong', multi_location: ['New Territories, Hong Kong', 'Shenzhen, China'] }), 'foreign')
  assert.equal(listedCountryScope({ country: 'Hong Kong', multi_location_array: [{}] }), 'unresolved')
  assert.deepEqual(resolveStandardisedIndiaWorksite(listing, detail, posting), {
    city: 'Pune', state: 'Maharashtra', country: 'India', location: 'Pune, Maharashtra, India',
    authoredLocation: 'Location: IN-MH-Pune, India',
  })
  assert.equal(resolveStandardisedIndiaWorksite(listing, { ...detail,
    description: detail.description.replace('IN-MH-Pune', 'IN-KA-Bengaluru') }, posting), null)
  assert.equal(resolveStandardisedIndiaWorksite(listing, { ...detail,
    description: '<div hidden>' + detail.description + '</div>' }, posting), null)
  assert.equal(resolveStandardisedIndiaWorksite({ ...listing, country: 'United Kingdom' }, detail, posting), null)
  assert.equal(resolveStandardisedIndiaWorksite(listing, detail, { jobLocation: { address: { addressCountry: 'US' } } }), null)
})

function fixture({
  detail = {},
  page = {},
  breadcrumb = {},
  metadata = '',
  additionalStructuredData = [],
} = {}) {
  const job = {
    ...row, refNum: 'ARELUS', companyName: 'Arrow Electronics', organization: 'Arrow Electronics', category,
    description: '<h1><b>Job Description:</b></h1><p>' + duties + '</p><h1><b>Location:</b></h1><p>' + location + '</p>',
    ...detail,
  }
  const structuredData = [
    { '@type': 'WebPage', name: 'Job', url: canonical, datePublished: '2022-01-01', ...page },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', name: title, item: canonical, ...breadcrumb }] },
    ...additionalStructuredData,
  ]
  return '<!doctype html><html><head><title>' + escape(publicTitle) + '</title>'
    + '<link rel="canonical" href="' + canonical + '">'
    + '<meta property="og:url" content="' + canonical + '">'
    + '<meta property="og:site_name" content="Arrow Electronics">'
    + '<meta property="og:title" content="' + escape(publicTitle) + '">'
    + metadata
    + structuredData.map(record => '<script type="application/ld+json">' + JSON.stringify(record) + '</script>').join('')
    + '</head><body><script>var phApp = phApp || {"refNum":"ARELUS"};phApp.ddo = '
    + JSON.stringify({ jobDetail: { status: 200, data: { job } } }) + ';</script></body></html>'
}

function verify(html) {
  return verifyPublicRoleMetadata(html, models(html), row, parseDetail(row, html))
}

test('Arrow accepts matching public role metadata and preserves the original native posting date', () => {
  const html = fixture()
  assert.equal(models(html).posting, null)
  assert.deepEqual(verify(html), { canonical, title: publicTitle, employer: 'Arrow Electronics', worksite: location })
  const detail = parseDetail(row, html)
  assert.equal(detail.publication.sourcePostedDate, publishedAt)
  assert.equal(detail.publication.firstEverPublishedAt, null)
  assert.match(detail.jobDescription, /customer-reported issues/)
})

test('Arrow requires the same posting and employer in public page metadata', () => {
  assert.throws(() => verify(fixture({ breadcrumb: { item: canonical.replace('R123', 'R124') } })), /role breadcrumb/)
  assert.throws(() => verify(fixture({ page: { url: canonical.replace('R123', 'R124') } })), /public page/)
  const duplicate = '<meta property="og:site_name" content="Another Employer">'
  assert.throws(() => verify(fixture({ metadata: duplicate })), /public title, employer or worksite/)
})

test('Arrow holds unpublished and conflicting native worksites', () => {
  assert.throws(() => verify(fixture({ detail: { jobVisibility: ['internal'] } })), /native India worksite/)
  assert.throws(() => verify(fixture({ detail: { location: 'Mumbai, India' } })), /native India worksite/)
  const multi_location = [{ country: 'United States', location: 'Austin, Texas, United States' }]
  assert.throws(() => verify(fixture({ detail: { multi_location } })), /native India worksite/)
})

test('Arrow requires authored duties and holds an unqualified nested JobPosting', () => {
  const description = '<h1><b>Job Description:</b></h1><div hidden>' + duties + '</div><h1><b>Location:</b></h1>'
  assert.throws(() => verify(fixture({ detail: { description } })), /lacks authored criteria/)
  const additionalStructuredData = [{ '@graph': [{ '@type': ['JobPosting'], identifier: 'R124' }] }]
  assert.throws(() => verify(fixture({ additionalStructuredData })), /unqualified JobPosting/)
})
