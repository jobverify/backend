import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createManatecElectronicsScraper, CURRENT_CAREERS_URL, CURRENT_HOMEPAGE_URL, HOMEPAGE_URL, SOURCE } from './script.js'

const home = `
  <html><head>
    <title>Manatec - Aligned To Excellence | Automotive service equipment</title>
    <link rel="canonical" href="https://manatecelectronics.com/in/">
  </head><body><footer><a href="/in/career/">Career</a></footer></body></html>
`
const careers = `
  <html><head>
    <title>Career | Work at Manatec, Pondicherry</title>
    <link rel="canonical" href="https://manatecelectronics.com/in/career/">
  </head><body><main><section id="apply">
    <h2>Find your team</h2><h2>Apply to Manatec</h2>
    <form>
      <input name="email" type="email">
      <select name="department"><option>Finance</option></select>
      <input name="resume" type="file">
    </form>
  </section></main></body></html>
`
const stamp = '2026-12-28T20:00:00.000Z'
const makeFetchPage = (calls, homeHtml = home, careersHtml = careers) => async url => {
  calls.push(url)
  if (url === HOMEPAGE_URL) return { status: 200, url: CURRENT_HOMEPAGE_URL, html: homeHtml }
  assert.equal(url, CURRENT_CAREERS_URL)
  return { status: 200, url: CURRENT_CAREERS_URL, html: careersHtml }
}

test('Manatec admits the current India careers migration as general CV intake', async () => {
  const calls = []
  const jobs = await createManatecElectronicsScraper({ now: () => stamp }).run({ fetchPage: makeFetchPage(calls) })
  assert.deepEqual(calls, [HOMEPAGE_URL, CURRENT_CAREERS_URL])
  assert.deepEqual(jobs, [])
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.surface, CURRENT_CAREERS_URL)
  assert.equal(inventory.pagesFetched, 2)
  assert.equal(inventory.reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(readSourceObservationEvidence(jobs, SOURCE)?.recordKind, 'hiring-signals')
})

test('Manatec requires an active link from its new publisher and the typed resume field', async () => {
  const hiddenCalls = []
  await assert.rejects(createManatecElectronicsScraper().run({
    fetchPage: makeFetchPage(hiddenCalls, home.replace('<a href=', '<a hidden href=')),
  }), /current official publisher or careers link changed/)
  assert.deepEqual(hiddenCalls, [HOMEPAGE_URL])

  const changedCalls = []
  await assert.rejects(createManatecElectronicsScraper().run({
    fetchPage: makeFetchPage(changedCalls, home, careers.replace('type="file"', 'type="text"')),
  }), /current public department intake changed/)
  assert.deepEqual(changedCalls, [HOMEPAGE_URL, CURRENT_CAREERS_URL])
})
