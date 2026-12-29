import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL, HOMEPAGE_URL, run } from './script.js'

const missingCareers = '<title>Page not found - Qubole</title><meta property="og:site_name" content="Qubole">'
  + '<a class="navbar-brand" href="/">Qubole</a><h1>Page Not Found</h1>'
const publisher = '<title>The Cost Efficient Data Lake | Qubole</title>'
  + '<link rel="canonical" href="https://www.qubole.com/">'
  + '<meta property="og:site_name" content="Qubole"><meta property="og:url" content="https://www.qubole.com/">'
  + '<p>Data Lake</p><a href="/about">About Us</a>'
const fetchedAt = '2026-12-28T22:09:26.755Z'

function publicPages({ careers = missingCareers, home = publisher, careersStatus = 404 } = {}) {
  const calls = []
  const fetchPage = async (url) => {
    calls.push(url)
    if (url === CAREERS_URL) return { url, status: careersStatus, html: careers, fetchedAt }
    if (url === HOMEPAGE_URL) return { url, status: 200, html: home, fetchedAt }
    assert.fail('Unexpected Qubole public request')
  }
  return { fetchPage, calls }
}

test('Qubole India records the branded missing careers page and confirmed publisher as a coverage gap', async () => {
  const { fetchPage, calls } = publicPages()
  const jobs = await run({ fetchPage })
  assert.deepEqual(calls, [CAREERS_URL, HOMEPAGE_URL])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, HOMEPAGE_URL)
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(evidence.pagesFetched, 2)
  assert.equal(evidence.verifiedAt, fetchedAt)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
})

test('Qubole India holds newly declared recruitment and first-party identity or budget failures', async () => {
  const newHandoff = publicPages({ home: publisher + '<iframe src="https://gsudoers.example/careers" title="Careers"></iframe>' })
  await assert.rejects(run({ fetchPage: newHandoff.fetchPage }), /public recruiting navigation/)
  assert.deepEqual(newHandoff.calls, [CAREERS_URL, HOMEPAGE_URL])

  const newCareersLink = publicPages({ careers: missingCareers + '<a href="/careers">Careers</a>' })
  await assert.rejects(run({ fetchPage: newCareersLink.fetchPage }), /missing careers page now exposes/)
  assert.deepEqual(newCareersLink.calls, [CAREERS_URL])

  const unrelated = publicPages({ home: publisher.replace('The Cost Efficient Data Lake | Qubole', 'Unrelated publisher') })
  await assert.rejects(run({ fetchPage: unrelated.fetchPage }), /known first-party publisher/)
  assert.deepEqual(unrelated.calls, [CAREERS_URL, HOMEPAGE_URL])

  const capped = publicPages()
  await assert.rejects(run({ fetchPage: capped.fetchPage, maxPages: 1 }), /configured request or page limit/)
  assert.deepEqual(capped.calls, [CAREERS_URL])
})

test('Qubole India stops before publisher confirmation on a bare or restricted careers response', async () => {
  const unqualified = publicPages({ careers: '<title>Unrelated missing resource</title>' })
  await assert.rejects(run({ fetchPage: unqualified.fetchPage }), /known public surface/)
  assert.deepEqual(unqualified.calls, [CAREERS_URL])

  for (const response of [{ careersStatus: 403 }, { careers: '<title>Just a Moment</title>', careersStatus: 200 }]) {
    const restricted = publicPages(response)
    await assert.rejects(run({ fetchPage: restricted.fetchPage }),
      error => error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
    assert.deepEqual(restricted.calls, [CAREERS_URL])
  }
})

test('Qubole India retains the historical self-loop contract with unknown native counts', async () => {
  const historic = publicPages({ careersStatus: 200,
    careers: '<title>Careers | Open Job Opportunities at Qubole</title>'
      + '<h1>Careers: Check out our open career opportunities.</h1>'
      + '<p>We are always hiring opportunistically for the best engineers at all of our locations.</p>'
      + '<a href="https://www.qubole.com/company/careers">View Open Positions</a>' })
  const jobs = await run({ fetchPage: historic.fetchPage })
  assert.deepEqual(historic.calls, [CAREERS_URL])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'discovery-only')
  assert.equal(evidence.reportedTotal, null)
})
