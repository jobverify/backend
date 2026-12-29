import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
import { CAREER_PAGE_URL, HOMEPAGE_URL } from './script.js'

const pages = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'iskillbox')
const scraper = createCatalogScraper(provider)

function replay(change = page => page) {
  const requests = []
  return { requests, fetchPage: async url => {
    const index = requests.push(url) - 1
    assert.equal(pages[index]?.url, url)
    return change(pages[index], index)
  } }
}

test('iSkillBox binds both current publisher URLs to the exact training client and records unknown vacancy totals', async () => {
  const options = replay()
  const jobs = await scraper.run({ ...options,
    emptyOnlyRecovery: { fetchPage: () => assert.fail('Unexpected corporate enquiry recovery') } })
  assert.deepEqual(options.requests, pages.map(page => page.url))
  assert.deepEqual(jobs, [])
  assert.equal(jobs.emptyOnlyRecruitmentRecovery, undefined)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, CAREER_PAGE_URL)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  const result = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(result.runnerOutcome.success, false)
  assert.equal(result.cleanupOptions.replaceExisting, false)
})

test('iSkillBox rejects a changed career entry and a changed corporate client', async () => {
  const career = replay((page, index) => index === 1 ? {
    ...page, html: page.html.replace('/assets/index-CJ2WpnTG.js', '/assets/unrelated.js'),
  } : page)
  await assert.rejects(scraper.run(career), /career application shell changed/)
  assert.deepEqual(career.requests, [HOMEPAGE_URL, CAREER_PAGE_URL])

  const client = replay((page, index) => index === 2 ? { ...page, html: page.html + ' ' } : page)
  await assert.rejects(scraper.run(client), /corporate training client changed/)
  assert.deepEqual(client.requests, pages.map(page => page.url))
})

test('iSkillBox stops on a genuine terminal response and holds a changed hiring declaration', async () => {
  const denied = replay((page, index) => index === 1 ? { ...page, status: 429 } : page)
  await assert.rejects(scraper.run(denied), { status: 429, abortRetries: true })
  assert.deepEqual(denied.requests, [HOMEPAGE_URL, CAREER_PAGE_URL])

  const hiring = replay((page, index) => index === 1 ? {
    ...page, html: page.html.replace('</body>', '<a href="/jobs/some-role">Apply now</a></body>'),
  } : page)
  await assert.rejects(scraper.run(hiring), /career shell now appears to expose public jobs/)
  assert.deepEqual(hiring.requests, [HOMEPAGE_URL, CAREER_PAGE_URL])
})
