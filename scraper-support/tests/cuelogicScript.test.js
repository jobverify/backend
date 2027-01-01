import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { buildSearchUrl, CAREERS_URL, createCuelogicScraper, SEARCH_TERM } from '../../scraper/cuelogic/script.js'

const checkedAt = '2026-12-30T00:00:00.000Z'
const token = 'published-india-board'
const html = '<title>Join LTM | LTM Careers</title><link rel="canonical" href="' + CAREERS_URL + '">'
  + '<a href="https://ltm.ripplehire.com/candidate/?token=' + token
  + '&amp;lang=en&amp;source=CAREERSITE#list/geo=India"><span>01</span> India</a>'

const page = (total) => '<JobPageVO><startJobIndex>0</startJobIndex><maxJobSize>10</maxJobSize><totalJobCount>'
  + total + '</totalJobCount>' + (total ? '<jobVoList><jobSeq>898694</jobSeq></jobVoList>' : '<jobVoList/>') + '</JobPageVO>'

function fixture({ careerPage = html, responses = [page(1), page(0), page(0), page(1)] } = {}) {
  const searches = []
  let reads = 0
  return {
    searches,
    get reads() { return reads },
    async fetchText(url, options) {
      reads += 1
      if (options.method === 'GET') {
        assert.equal(url, CAREERS_URL)
        return careerPage
      }
      assert.equal(url, buildSearchUrl())
      const form = new URLSearchParams(options.body)
      assert.equal(form.get('lang'), 'en')
      const payload = JSON.parse(form.get('careerSiteUrlParams'))
      assert.deepEqual(payload, { page: 0, search: payload.search, token, source: 'CAREERSITE', pagesize: 10, geo: 'India' })
      searches.push([payload.search, options.fresh])
      return responses[searches.length - 1]
    },
  }
}

test('Cuelogic verifies the former employer scope against the current LTM board twice', async () => {
  const source = fixture()
  const jobs = await createCuelogicScraper({ now: () => checkedAt }).run(source)
  assert.equal(buildSearchUrl(), 'https://ltm.ripplehire.com/candidate/candidatejobsearch')
  assert.deepEqual(source.searches, [['*:*', false], [SEARCH_TERM, false], [SEARCH_TERM, true], ['*:*', true]])
  assert.deepEqual(jobs, [])
  assert.deepEqual(readInventoryEvidence(jobs), {
    status: 'verified-empty',
    surface: buildSearchUrl(),
    firstParty: true,
    listingComplete: true,
    lifecycleCleanupAllowed: false,
    pagesFetched: 2,
    reportedTotal: 0,
    indiaFacetCount: 0,
    verifiedAt: checkedAt,
    reason: 'former-cuelogic-employer-merged-with-ltm-and-no-successor-name-matches',
  })
  assert.equal(jobs.nativeCollectionEvidence.successorSource, 'ltimindtree')
  assert.equal(jobs.nativeCollectionEvidence.parentIndia, 1)
  assert.equal(jobs.nativeCollectionEvidence.closingParentIndia, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Cuelogic retains uncertainty if a successor search returns a reference to the legacy name', async () => {
  const jobs = await createCuelogicScraper().run(fixture({ responses: [page(1), page(0), page(1), page(1)] }))
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.closingMatches, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Cuelogic requires the current official handoff and functioning opening and closing controls', async () => {
  for (const [source, error] of [
    [fixture({ careerPage: html.replace('ltm.ripplehire.com', 'other.ripplehire.com') }), /handoff/i],
    [fixture({ responses: ['<html>Maintenance</html>'] }), /response changed/i],
    [fixture({ responses: [page(0)] }), /no control results/i],
    [fixture({ responses: [page(1), page(0), page(0), page(0)] }), /no closing control results/i],
    [fixture({ responses: [page(1), page(0).replace('<totalJobCount>0</totalJobCount>', '')] }), /response changed/i],
  ]) {
    await assert.rejects(createCuelogicScraper().run(source), error)
  }
})
