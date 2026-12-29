import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createDatagrokrAnalyticsScraper, HOMEPAGE_URL, INTERNSHIP_URL, SOURCE } from './script.js'

const home = [
  '<html><head><title>DataGrokr | Data Modernization, AI &amp; Cloud Engineering</title>',
  '<link rel="canonical" href="https://www.datagrokr.co/"></head><body>',
  '<footer><a href="/internship">Internship</a>',
  '<p>Engineering office: DataGrokr Analytics Private Limited</p></footer></body></html>',
].join('\n')
const internship = [
  '<html><head><title>Internship | DataGrokr</title></head>',
  '<body><main><h2>How the six months breaks down</h2><h2>How to apply</h2>',
  '<a href="mailto:hrteam@datagrokr.co?subject=Internship%20application">Apply now</a>',
  '</main></body></html>',
].join('\n')
const now = () => '2026-12-28T20:24:00.000Z'
const run = fetchPage => createDatagrokrAnalyticsScraper({ now }).run({ fetchPage })

test('follows DataGrokr’s current declared internship route and records an incomplete hiring scope', async () => {
  const seen = []
  const jobs = await run(async url => {
    seen.push(url)
    return { url, status: 200, html: url === HOMEPAGE_URL ? home : internship }
  })
  assert.deepEqual(seen, [HOMEPAGE_URL, INTERNSHIP_URL])
  assert.deepEqual(jobs, [])
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.surface, INTERNSHIP_URL)
  assert.equal(inventory.verifiedAt, now())
  assert.equal(readSourceObservationEvidence(jobs, SOURCE)?.recordKind, 'hiring-signals')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('holds a reply from the retired .com publisher before reading any recruitment route', async () => {
  const seen = []
  await assert.rejects(run(async url => {
    seen.push(url)
    return { url: 'https://datagrokr.com/', status: 200, html: home }
  }), /public page did not qualify/)
  assert.deepEqual(seen, [HOMEPAGE_URL])
})

test('requires the currently declared employer application contact', async () => {
  const changed = internship.replace('hrteam@datagrokr.co?', 'hrteam@datagrokr.com?')
  await assert.rejects(run(async url => ({ url, status: 200, html: url === HOMEPAGE_URL ? home : changed })),
    /current internship intake changed/)
})

test('stops at a terminal public homepage response', async () => {
  const seen = []
  await assert.rejects(run(async url => {
    seen.push(url)
    return { url, status: 403, html: 'Forbidden' }
  }), { failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(seen, [HOMEPAGE_URL])
})
