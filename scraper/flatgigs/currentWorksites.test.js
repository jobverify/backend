import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { run } from './script.js'

const board = 'https://apply.workable.com/flatgigs/'
const origin = new URL(board).origin
const accountUid = '533b83d2-079b-4b89-89fa-069a189e0a6d'
const posted = '2026-12-01'
const duties = 'Design product improvements, review requirements with stakeholders, and verify delivery against the acceptance criteria.'
const india = { country: 'India', countryCode: 'IN', city: 'Pune', hidden: false }
const pakistan = { country: 'Pakistan', countryCode: 'PK', city: 'Lahore', hidden: false }
const canada = { country: 'Canada', countryCode: 'CA', city: 'Toronto', hidden: false }

function portal({ corruptWorksite = false, includesIndia = true, empty = false } = {}) {
  const pages = new Map()
  const html = (url, title, body = '') => pages.set(url, ['text/html', `<title>${title}</title>${body}`])
  const json = (url, model) => pages.set(url, ['application/json', JSON.stringify(model)])
  html('https://flatgigs.com/', 'Flatgigs · Talent for technology-first companies', `<a href="${board}">Workable Apply now</a>`)
  html(board, 'Flatgigs - Current Openings')
  json(origin + '/api/v1/accounts/flatgigs', { id: 542477, uid: accountUid, subdomain: 'flatgigs', name: 'Flatgigs', url: 'https://flatgigs.com/' })

  const postings = empty ? [] : [
    { id: 1, shortcode: 'PUBLIC0001', title: 'Product Engineer', listing: pakistan, locations: includesIndia ? [pakistan, india] : [pakistan] },
    { id: 2, shortcode: 'PUBLIC0002', title: 'Product Designer', listing: canada, locations: [canada] },
  ]
  const cards = postings.map(({ shortcode, title, listing }) => {
    const url = origin + '/j/' + shortcode
    return { shortcode, title, url, shortlink: url, application_url: url + '/apply', description: '<p>' + duties + '</p>',
      published_on: posted, locations: [listing], country: listing.country, employment_type: 'Full-time',
      department: 'Product', telecommuting: true }
  })
  json(origin + '/api/v1/widget/accounts/flatgigs?details=true', { name: 'Flatgigs', jobs: cards })

  for (const { id, shortcode, title, locations } of postings) {
    const url = board + 'j/' + shortcode
    const markdown = board + 'jobs/view/' + shortcode + '.md'
    const detailUrl = origin + '/api/v2/accounts/flatgigs/jobs/' + shortcode
    json(detailUrl, { id, shortcode, title, locations, accountUid: corruptWorksite && id === 2 ? 'other-account' : accountUid,
      published: posted + 'T00:00:00.000Z', state: 'published', isInternal: false, approvalStatus: 'approved',
      type: 'full', description: '<p>' + duties + '</p>', remote: true, department: ['Product'] })
    html(url, title + ' - Flatgigs', `<link rel="canonical" href="${url}">`
      + `<link rel="alternate" type="text/markdown" href="${markdown}"><script>window.careers = {};</script>`)
    pages.set(markdown, ['text/markdown', `# ${title}\n\n> Flatgigs · Remote · Posted ${posted}\n\n## Description\n\n${duties}\n\n## Apply\n\n[Apply at Flatgigs](${url}/apply)\n`])
  }

  return async url => {
    assert.ok(pages.has(url), 'Unexpected public read: ' + url)
    const [type, body] = pages.get(url)
    return { url, status: 200, headers: { 'content-type': type }, body }
  }
}

test('Flatgigs reconciles the whole board and recovers India from the published job detail', async () => {
  const scraper = buildScrapers().find(candidate => candidate.name === 'flatgigs')
  const jobs = await scraper.run({ fetchPage: portal(), now: '2026-12-30T00:00:00Z' })
  assert.deepEqual(jobs.map(job => [job.jobId, job.country, job.location]), [['PUBLIC0001', 'India', 'Pune, India']])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 2)
  assert.equal(evidence.indiaFacetCount, 1)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardComplete, true)
  assert.deepEqual(jobs.nativeCollectionEvidence.worksites.map(role => role.countries), [['Pakistan', 'India'], ['Canada']])
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('an unverified worksite preserves other matched roles and keeps the Flatgigs inventory partial', async () => {
  const jobs = await run({ fetchPage: portal({ corruptWorksite: true }), now: '2026-12-30T00:00:00Z' })
  assert.deepEqual(jobs.map(job => job.jobId), ['PUBLIC0001'])
  assert.equal(jobs.sourceAudit.configuredBoardComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Flatgigs verifies a complete foreign roster with zero India roles', async () => {
  const jobs = await run({ fetchPage: portal({ includesIndia: false }), now: '2026-12-30T00:00:00Z' })
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'complete-inventory')
  assert.equal(evidence.reportedTotal, 2)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Flatgigs keeps an empty widget unverified', async () => {
  const jobs = await run({ fetchPage: portal({ empty: true }), now: '2026-12-30T00:00:00Z' })
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
