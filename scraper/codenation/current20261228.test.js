import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
import { HOMEPAGE_URL, SITEMAP_URL } from './script.js'

const pages = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'codenation')
const scraper = createCatalogScraper(provider)

function replay(change = page => page) {
  const requests = []
  return { requests, fetchPage: async url => {
    const index = requests.push(url) - 1
    assert.equal(pages[index]?.url, url)
    return change(pages[index], index)
  } }
}

test('Code Nation recognizes the current Australian agency and records unknown employer scope', async () => {
  const options = replay()
  const jobs = await scraper.run({ ...options,
    emptyOnlyRecovery: { fetchPage: () => assert.fail('Unexpected publisher recovery') } })
  assert.deepEqual(options.requests, [HOMEPAGE_URL, SITEMAP_URL])
  assert.deepEqual(jobs, [])
  assert.equal(jobs.emptyOnlyRecruitmentRecovery, undefined)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.runnerOutcome.success, false)
  assert.equal(assessment.cleanupOptions.replaceExisting, false)
})

test('Code Nation closes on changed publisher identity or a new hiring declaration', async () => {
  const replaceName = html => html.replace('property="og:site_name" content="Code Nation"', 'property="og:site_name" content="Other employer"')
  const foreign = replay(page => ({ ...page, html: replaceName(page.html) }))
  await assert.rejects(scraper.run(foreign), /verified official homepage/)
  assert.deepEqual(foreign.requests, [HOMEPAGE_URL])

  const hiring = replay(page => ({ ...page, html: page.html.replace('</body>', '<a href="/careers">Our team</a></body>') }))
  await assert.rejects(scraper.run(hiring), /expose a public jobs surface/)
  assert.deepEqual(hiring.requests, [HOMEPAGE_URL])
})

test('Code Nation closes on a sitemap that adds a first-party vacancy or another authority', async () => {
  for (const url of [HOMEPAGE_URL + 'careers/role', 'https://wearecodenation.com/about-us/']) {
    const options = replay((page, index) => index === 1 ? {
      ...page, html: page.html.replace('</urlset>', '<url><loc>' + url + '</loc></url></urlset>'),
    } : page)
    await assert.rejects(scraper.run(options), /verified sitemap/)
    assert.deepEqual(options.requests, [HOMEPAGE_URL, SITEMAP_URL])
  }
})

test('Code Nation preserves terminal status and interstitial responses', async () => {
  const limited = replay((page, index) => index === 1 ? { ...page, status: 429 } : page)
  await assert.rejects(scraper.run(limited), { status: 429, abortRetries: true })
  assert.deepEqual(limited.requests, [HOMEPAGE_URL, SITEMAP_URL])

  const challenged = replay(page => ({ ...page, headers: new Headers({ 'cf-mitigated': 'challenge' }) }))
  await assert.rejects(scraper.run(challenged), { status: 200, accessChallenge: true, abortRetries: true })
  assert.deepEqual(challenged.requests, [HOMEPAGE_URL])
})
