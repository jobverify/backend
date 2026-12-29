import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const loadIonicModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    assert.fail('Expected Ionic Trading scraper module at ./script.js')
  }
}

const homepageHtml = `
<!doctype html>
<html lang="en">
  <head><title>Ionic - Trading Solutions API</title></head>
  <body>
    <h1>Solana Trading Infrastructure</h1>
    <p>Real-time Trading Data for Solana</p>
    <p>Access live market data, historical charts, holder analytics, and trader insights</p>
    <a href="https://dev.api.ionic.trade/docs">View Documentation</a>
  </body>
</html>
`

test('Ionic Trading records the exact first-party product map and holds vacancy coverage', async () => {
  const ionic = await loadIonicModule()
  const calls = []
  const jobs = await ionic.run({ probeUrl: async url => {
    calls.push(url)
    return { url, finalUrl: url, status: 200, html: homepageHtml }
  } })
  assert.equal(ionic.VERIFIED_AT, '2026-12-28')
  assert.equal(ionic.hasOfficialHomepageSignal(homepageHtml), true)
  assert.equal(ionic.hasLinkedPublicJobsSurface(homepageHtml), false)
  assert.deepEqual(calls, [ionic.HOMEPAGE_URL])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.declaredDocumentationUrl, ionic.DOCUMENTATION_URL)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed, false)
})

test('Ionic Trading homepage network failure is retryable and leaves vacancy inventory unknown', async () => {
  const ionic = await loadIonicModule()
  const calls = []
  await assert.rejects(ionic.run({ probeUrl: async url => {
    calls.push(url)
    return { url, finalUrl: url, status: null, html: null, errorKind: 'timeout' }
  } }), error => error.failureKind === 'network_or_timeout' && error.upstreamOutage === true
    && error.abortRetries !== true && error.inventoryEvidence.reportedTotal === null)
  assert.deepEqual(calls, [ionic.HOMEPAGE_URL])
})
