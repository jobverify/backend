import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD, CAREERS } from './currentBoard.js'

const india = { id: 'a0V1H00000TEST1UAH', title: 'Database Consultant', country: 'India', city: 'Hyderabad' }
const foreign = { id: 'a0V1H00000TEST2UAH', title: 'Cloud Consultant', country: 'USA', city: 'Irving, Texas' }
const url = (row, path) => BOARD + path + '?jobId=' + row.id + '&tSource='
const details = row => url(row, 'ts2__JobDetails')
const application = row => url(row, 'ts2__Register')
const columns = ['Job Title', 'Department', 'Organizational competency', 'Location (Country)', 'Location (City/State)']
const publisher = `<head><title>Careers - IT Convergence</title><link rel="canonical" href="${CAREERS}">
  <script type="application/ld+json">{"@type":"Organization","name":"IT Convergence","url":"https://www.itconvergence.com/"}</script></head>`
const header = `<head><title>Build a Career with IT Convergence</title></head>
  <header><a href="http://www.itconvergence.com/careers">Careers</a></header>`
const registered = () => createCatalogScraper(getScraperCatalog().find(item => item.source === 'itconvergence'))
const now = () => '2026-12-30T10:00:00.000Z'

function transport({ count = 2, closingApplication = application(india) } = {}) {
  const calls = []
  let detailsSeen = 0
  return { calls, now, async fetchImpl(address, init) {
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    calls.push(address)
    let html
    if (address === CAREERS) html = publisher
    else if (address === BOARD) {
      const rows = [india, foreign].map(row => `<tr><td><a href="${details(row)}">${row.title}</a></td>
        <td>Consulting Services</td><td>Database Administration</td><td>${row.country}</td><td>${row.city}</td></tr>`).join('')
      html = `${header}<div id="atsSearchResultsText">${count} job(s) found</div><table class="atsSearchResultsTable">
        <thead><tr>${columns.map(column => `<th>${column}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`
    } else if (address === details(india)) {
      const fieldValues = [india.title, 'Consulting Services', 'Database Administration', india.country, india.city]
      const fields = fieldValues.map((value, i) =>
        `<tr><td class="atsJobDetailsTdLeft">${columns[i]}:</td><td class="atsJobDetailsTdRight">${value}</td></tr>`).join('')
      const apply = detailsSeen++ ? closingApplication : application(india)
      html = `${header}<table class="atsJobDetailsTable"><tbody>${fields}<tr><td class="atsJobDetailsTdTwoColumn" colspan="2">
        Maintain Oracle databases and coordinate backup recovery for production environments.</td></tr></tbody></table>
        <a href="${apply}">Apply for the ${india.title} position</a>`
    }
    assert.ok(html, `Unexpected public read ${address}`)
    const response = new Response(html, { headers: { 'content-type': 'text/html; charset=UTF-8' } })
    Object.defineProperty(response, 'url', { value: address })
    return response
  } }
}

test('registered IT Convergence reconciles the public board and returns matching India details', async () => {
  const replay = transport()
  const jobs = await registered().run(replay)
  assert.deepEqual(replay.calls, [CAREERS, BOARD, details(india), CAREERS, BOARD, details(india)])
  assert.deepEqual(jobs.map(job => job.jobId), [india.id])
  assert.equal(jobs[0].location, 'Hyderabad, India')
  assert.equal(jobs[0].applicationUrlIsGeneric, undefined)
  assert.equal(jobs[0].applyUrl, application(india))
  assert.match(jobs[0].jobDescription, /Maintain Oracle databases/)
  assert.equal(jobs[0].postingDate, null)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 2)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('IT Convergence holds a role whose application link changes to a different job', async () => {
  const replay = transport({ closingApplication: application(foreign) })
  const jobs = await registered().run(replay)
  assert.deepEqual(replay.calls, [CAREERS, BOARD, details(india), CAREERS, BOARD, details(india)])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs.nativeCollectionEvidence.holds[0].id, india.id)
})

test('IT Convergence stops before details when the published count exceeds the returned roster', async () => {
  const replay = transport({ count: 3 })
  await assert.rejects(registered().run(replay), /visible vacancy rows do not reconcile/)
  assert.deepEqual(replay.calls, [CAREERS, BOARD])
})
