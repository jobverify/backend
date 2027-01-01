import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARD, CAREERS, WIDGET, runNative } from './native.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const brand = '<h1 class="brand-text">Openprise</h1>'
const india = { url: BOARD + '/1234567890/Remote-Analyst', title: 'Remote Analyst', location: 'Remote' }
const abroad = { url: BOARD + '/9876543210/Operations-Analyst', title: 'Operations Analyst', location: 'San Mateo, CA' }
const roleDescription = '<p>The analyst will maintain operational reports, work with regional stakeholders, '
  + 'document requirements, and identify ways to improve data quality. Responsibilities include reviewing workflows '
  + 'and preparing recommendations for the operations team.</p>'

function transport({ locationRequirement = { '@type': 'Country', name: 'IN' }, omitForeignWidgetLink = false, closingDrift = false } = {}) {
  const pages = [india, abroad]
  const widget = pages.filter(job => !omitForeignWidgetLink || job === india)
    .map(job => `<a class="resumator-job-link" href="${job.url}?source=Our Career Page Widget">View role</a>`).join('')
  const listing = jobs => brand + '<h2>Current Openings</h2><ul>' + jobs.map(job => `<li class="list-group-item">
    <h3 class="list-group-item-heading"><a href="${job.url}">${job.title}</a></h3>
    <ul class="list-group-item-text"><li>${job.location}</li></ul></li>`).join('') + '</ul>'
  return async (url, { fresh } = {}) => {
    let html
    if (url === CAREERS) html = `<h2>Open positions</h2><script src="${WIDGET}"></script>`
    else if (url === WIDGET) html = 'const markup = ' + JSON.stringify(widget)
    else if (url === BOARD) html = listing(fresh && closingDrift ? [india] : pages)
    else {
      const job = pages.find(job => job.url === url)
      assert.ok(job, url)
      const address = job === india
        ? { addressLocality: 'Hyderabad', addressRegion: 'Telangana', postalCode: '500073' }
        : { addressLocality: 'San Mateo', addressRegion: 'CA', postalCode: '94404' }
      const posting = {
        '@type': 'JobPosting', title: job.title, url, description: roleDescription, datePosted: '2026-12-20',
        hiringOrganization: { name: 'Openprise' },
        jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', ...address } },
        ...(job === india ? { jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: locationRequirement } : {}),
      }
      html = `<link rel="canonical" href="${url}">${brand}<div id="job-description">${roleDescription}</div>
        <script type="application/ld+json">${JSON.stringify(posting)}</script>`
    }
    return { url, status: 200, bodyComplete: true, body: Buffer.from(html),
      headers: { 'content-type': url === WIDGET ? 'text/javascript' : 'text/html' } }
  }
}

const now = () => '2026-12-30T06:00:00Z'

test('the employer widget and native JazzHR board verify India-specific remote eligibility', async () => {
  const jobs = await runNative({ transport: transport(), now })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].location, 'Remote, India')
  assert.equal(jobs[0].postingDate, '2026-12-20')
  assert.equal(jobs[0].sourceDescription, roleDescription)
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 2)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('a remote posting without a native country cannot establish an India result', async () => {
  await assert.rejects(runNative({ transport: transport({ locationRequirement: null }), now }),
    error => error.nativeEvidence?.failures[0]?.message.includes('country eligibility'))
})

test('a mismatch between the corporate widget and native board prevents a qualified roster', async () => {
  await assert.rejects(runNative({ transport: transport({ omitForeignWidgetLink: true }), now }),
    error => error.nativeEvidence?.failures[0]?.message.includes('official widget roster'))
})

test('closing roster drift keeps proven job details with a coverage hold', async () => {
  const jobs = await runNative({ transport: transport({ closingDrift: true }), now })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceListingComplete, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})
