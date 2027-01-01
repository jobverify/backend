import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const careers = 'https://doctorc.in/jobs/'
const roleUrl = careers + 'lab-operations-analyst/'
const title = 'Lab Operations Analyst'
const description = 'Monitor daily diagnostic sample workflows, check instrument calibration records, reconcile quality-control reports, and work with laboratory teams to investigate and correct operational issues.'
const listing = '<title>Current Openings at DoctorC</title><h1>Current Openings at DoctorC</h1>'
const role = {
  '@context': 'https://schema.org', '@type': 'JobPosting',
  identifier: { value: 'LAB-11' }, title, url: roleUrl, description, employmentType: 'FULL_TIME',
  hiringOrganization: { '@type': 'Organization', name: 'DoctorC' },
  jobLocation: {
    '@type': 'Place',
    address: { '@type': 'PostalAddress', addressLocality: 'Hyderabad', addressRegion: 'Telangana', addressCountry: 'IN' },
  },
}

const provider = getScraperCatalog().find(entry => entry.source === 'doctorc')
const scraper = createCatalogScraper(provider)

function mockPages(pages, status = 200) {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push(url)
    assert.equal(options.method, 'GET')
    assert.ok(pages.has(url), `Unexpected careers read ${url}`)
    const response = new Response(pages.get(url), { status, headers: { 'content-type': 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { calls, fetchImpl }
}

test('DoctorC verifies a role declared by its current careers page', async () => {
  const { calls, fetchImpl } = mockPages(new Map([
    [careers, listing + `<a href="${roleUrl}">${title}</a>`],
    [roleUrl, `<title>${title} | DoctorC</title><h1>${title}</h1><p>${description}</p>`
      + `<script type="application/ld+json">${JSON.stringify(role)}</script>`],
  ]))
  const jobs = await scraper.run({ fetchImpl })
  assert.deepEqual(calls, [careers, roleUrl])
  assert.deepEqual(jobs.map(job => [job.jobId, job.country, job.title]), [['LAB-11', 'India', title]])
  assert.equal(jobs[0].sourceDescription, description)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('DoctorC keeps current counts unknown when the site presents only a careers heading', async () => {
  const { calls, fetchImpl } = mockPages(new Map([[careers, listing]]))
  await assert.rejects(scraper.run({ fetchImpl }), /Current verified recruitment inventory is unavailable/i)
  assert.deepEqual(calls, [careers])
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
})

test('DoctorC reports an access denial on the registered careers page without retrying', async () => {
  const { calls, fetchImpl } = mockPages(new Map([[careers, 'Access denied']]), 403)
  await assert.rejects(scraper.run({ fetchImpl }), error => {
    assert.equal(error.httpStatus ?? error.status, 403)
    assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
    return true
  })
  assert.deepEqual(calls, [careers])
})
