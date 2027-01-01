import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD, HOME } from './parser.js'
import { run } from './script.js'

const maintenancePage = `<!doctype html><html><head><title>Cvent Careers</title></head><body>
<main><h1>We&rsquo;re currently experiencing technical difficulties.</h1>
<p>We apologize for the inconvenience.</p></main></body></html>`

function source(home) {
  const calls = []
  const transport = async url => {
    calls.push(url)
    const isHome = url === HOME
    if (!isHome) assert.equal(url, BOARD)
    return {
      url, status: 200, bodyComplete: true,
      headers: { 'content-type': isHome ? 'text/html' : 'application/json' },
      body: Buffer.from(isHome ? home : JSON.stringify({ jobs: [], count: 0, totalCount: 0 })),
    }
  }
  return { calls, transport }
}

test('Cvent reports its public maintenance page as a publisher outage', async () => {
  const { calls, transport } = source(maintenancePage)
  await assert.rejects(run({ transport }), error => {
    assert.equal(error.code, 'CVENT_MAINTENANCE')
    assert.equal(error.abortRetries, true)
    assert.deepEqual(classifyScraperError(error), {
      softFailure: true, upstreamOutage: true, failureKind: 'upstream_maintenance',
    })
    assert.equal(error.nativeEvidence.verifiedZeroInventory, false)
    assert.equal(error.nativeEvidence.cleanupAllowed, false)
    assert.equal(error.nativeEvidence.nativeReportedTotal, null)
    assert.equal(error.nativeEvidence.retainedResponses.length, 1)
    return true
  })
  assert.deepEqual(calls, [HOME])
})

test('Cvent still rejects an unrecognized careers shell', async () => {
  const { transport } = source(maintenancePage.replace('Cvent Careers', 'Other Careers'))
  await assert.rejects(run({ transport }), error => {
    assert.equal(error.code, 'NATIVE_HTML_INCOMPLETE')
    assert.match(error.nativeEvidence.failures[0].message, /Official careers brand changed/)
    return true
  })
})

test('Cvent resumes the normal Jibe listing reads when careers returns', async () => {
  const { calls, transport } = source(`<main><h1>Join our Cvent Team</h1><a href="/jobs">Jobs</a></main>
<script>window._jibe = {"cid":"cvent"};</script>`)
  const jobs = await run({ transport })
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 0)
  assert.deepEqual(calls, [HOME, BOARD, BOARD])
})
