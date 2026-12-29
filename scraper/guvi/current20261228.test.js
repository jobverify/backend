import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
import { HOMEPAGE_URL, JOBS_URL } from './script.js'

const snapshot = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'guvi')
const scraper = createCatalogScraper(provider)

function transport(change = value => value) {
  const requested = []
  return {
    requested,
    fetchPage: async url => {
      const index = requested.push(url) - 1
      assert.equal(url, snapshot[index]?.url)
      return change({ status: 200, url, html: snapshot[index].html })
    },
  }
}

test('GUVI recognizes the current publisher and keeps marketplace inventory outside employer totals', async () => {
  const { requested, fetchPage } = transport()
  const jobs = await scraper.run({ fetchPage, emptyOnlyRecovery: { fetchPage: () => assert.fail('Unexpected marketplace recovery') } })
  assert.deepEqual(requested, [HOMEPAGE_URL, JOBS_URL])
  assert.deepEqual(jobs, [])
  assert.equal(jobs.emptyOnlyRecruitmentRecovery, undefined)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, JOBS_URL)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  const assessment = assessSoftFailureAcquisition(provider, jobs)
  assert.equal(assessment.zeroJobEvidence, 'coverage-gap')
  assert.equal(assessment.runnerOutcome.success, false)
})

test('GUVI rejects a changed or inactive publisher identity before reading jobs', async () => {
  const variants = [html => html.replace('HCL GUVI | Learn Coding in Your Native Language Online', 'Unrelated publisher'),
    html => html.replace('"name":"HCL GUVI"', '"name":"Unrelated publisher"'),
    html => html.replace(/(<script type="application\/ld\+json"[^>]*>[^<]*"@type":"Organization"[^<]*<\/script>)/, '<template>$1</template>')]
  for (const change of variants) {
    const { requested, fetchPage } = transport(page => ({ ...page, html: change(page.html) }))
    await assert.rejects(scraper.run({ fetchPage }), /verified official homepage/)
    assert.deepEqual(requested, [HOMEPAGE_URL])
  }
})

test('GUVI preserves a terminal jobs response and rejects a changed route', async () => {
  const denied = transport(page => page.url === JOBS_URL ? { ...page, status: 429 } : page)
  await assert.rejects(scraper.run(denied), { status: 429, abortRetries: true })
  assert.deepEqual(denied.requested, [HOMEPAGE_URL, JOBS_URL])
  const changed = transport(page => page.url === JOBS_URL ? { ...page, url: 'https://www.guvi.in/career' } : page)
  await assert.rejects(scraper.run(changed), /changed authority/)
  assert.deepEqual(changed.requested, [HOMEPAGE_URL, JOBS_URL])
})
