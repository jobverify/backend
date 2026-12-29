import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const careersHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>CAREERS</h1>
    <h2>CAREERS AT SMARTDRIVE</h2>
    <p>WE'RE HIRING</p>
    <h2>VIEW ALL OPEN POSITIONS</h2>
    <p>FIND YOUR JOB</p>
    <p>SmartDrive Systems, Inc. endeavors to make SmartDrive.net accessible to any and all users.</p>
  </body>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/smartdrivesystems/script.js')
  } catch {
    assert.fail('Expected Smart Drive Systems scraper module at ../../scraper/smartdrivesystems/script.js')
  }
}

test('Smart Drive Systems validates the verified legacy careers shell state', async () => {
  const smartdrive = await loadModule()

  assert.equal(smartdrive.SOURCE, 'smartdrivesystems')
  assert.equal(smartdrive.COMPANY, 'Smart Drive Systems')
  assert.equal(smartdrive.CAREERS_PAGE_URL, 'https://www.smartdrive.net/careers/')
  assert.equal(smartdrive.VERIFIED_ON, '2026-07-18')
  assert.equal(smartdrive.hasOfficialCareersSignal(careersHtml), true)
  assert.equal(smartdrive.pageExposesTrustworthyPublicJobs(careersHtml), false)
})

test('Smart Drive Systems run verifies the exact first-party careers shell before returning []', async () => {
  const smartdrive = await loadModule()
  const requestedUrls = []

  const jobs = await smartdrive.createSmartDriveSystemsScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      return {
        status: 200,
        url,
        html: careersHtml,
      }
    },
  })

  assert.deepEqual(requestedUrls, ['https://www.smartdrive.net/careers/'])
  assert.deepEqual(jobs, [])
})

test('Smart Drive Systems fails closed when the legacy shell starts exposing public job links', async () => {
  const smartdrive = await loadModule()

  await assert.rejects(
    smartdrive.createSmartDriveSystemsScraper().run({
      fetchPage: async (url) => ({
        status: 200,
        url,
        html: `${careersHtml}<a href="https://www.smartdrive.net/careers/software-engineer/">Software Engineer</a>`,
      }),
    }),
    /public jobs surface/i,
  )
})

const allJobsUrl = 'https://api.greenhouse.io/v1/boards/smartdrivesystems/jobs'
const currentCareers = careersHtml
  .replace('<body>', `<head><title>SmartDrive - A company that is a leader in its market.</title>
    <link rel="canonical" href="https://www.smartdrive.net/careers/"></head><body>`)
  .replace('VIEW ALL OPEN POSITIONS</h2>', '<a class="all" href="#all">VIEW ALL OPEN POSITIONS</a></h2>')
  .replace('</body>', `<div class="all-jobs"></div><script type="text/javascript">
    jQuery("a.all").click(function() {
      jQuery('.all-jobs').empty();
      jQuery.ajax({ type: 'GET', url: '${allJobsUrl}', success: function(orders) {
        jQuery.each(orders.jobs, function(i, order) { show(order.absolute_url, order.title, order.location.name); });
      } });
    });
  </script></body>`)

const originalResponse = (url, status, contentType, body) => Object.defineProperty(
  new Response(body, { status, headers: { 'content-type': contentType } }), 'url', { value: url },
)

for (const status of [404, 403]) {
  test(`Smart Drive Systems retains the exact declared All Jobs HTTP ${status} without reading the entity`, async () => {
    const smartdrive = await loadModule()
    const calls = []
    let pulls = 0
    let cancels = 0
    const body = new ReadableStream({ pull() { pulls++ }, cancel() { cancels++ } }, { highWaterMark: 0 })
    const run = () => smartdrive.run({ fetchImpl: async (url, init) => {
      calls.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      if (url === smartdrive.CAREERS_PAGE_URL) return originalResponse(url, 200, 'text/html', currentCareers)
      assert.equal(url, allJobsUrl)
      return originalResponse(url, status, 'application/json', body)
    } })
    if (status === 404) {
      const jobs = await run()
      assert.equal(jobs.length, 0)
      assert.equal(jobs.nativeCollectionEvidence.responses[1].status, 404)
      assert.equal(jobs.nativeCollectionEvidence.responses[1].bodyComplete, false)
      const inventory = readInventoryEvidence(jobs)
      assert.equal(inventory.reportedTotal, null)
      assert.equal(inventory.indiaFacetCount, null)
      assert.equal(inventory.lifecycleCleanupAllowed, false)
    } else {
      await assert.rejects(run(), error => error.httpStatus === 403 && error.abortRetries === true
        && error.failureKind === 'blocked_or_access_denied')
    }
    assert.deepEqual(calls, [smartdrive.CAREERS_PAGE_URL, allJobsUrl])
    assert.equal(pulls, 0)
    assert.equal(cancels, 1)
  })
}

test('Smart Drive Systems rejects a changed Careers declaration before reading any inventory', async () => {
  const smartdrive = await loadModule()
  const changed = currentCareers.replace(allJobsUrl, 'https://other.invalid/board/jobs')
  const calls = []
  await assert.rejects(smartdrive.run({ fetchImpl: async (url) => {
    calls.push(url)
    return originalResponse(url, 200, 'text/html', changed)
  } }), error => error.failureKind === 'coverage_gap' && error.abortRetries === true)
  assert.deepEqual(calls, [smartdrive.CAREERS_PAGE_URL])
})
