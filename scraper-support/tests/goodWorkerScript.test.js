import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const loadModule = async () => {
  try {
    return await import('../../scraper/goodworker/script.js')
  } catch {
    assert.fail('Expected GoodWorker scraper module at ../../scraper/goodworker/script.js')
  }
}

test('GoodWorker helpers still recognize historically verified timeout responses', async () => {
  const goodWorker = await loadModule()

  assert.equal(goodWorker.SOURCE, 'goodworker')
  assert.equal(goodWorker.COMPANY, 'GoodWorker')
  assert.equal(goodWorker.COMPANY_DOMAIN, 'goodworker.in')
  assert.equal(goodWorker.VERIFIED_AT, '2026-12-29')
  assert.deepEqual(goodWorker.FIRST_PARTY_TIMEOUT_URLS, [
    'https://goodworker.in/',
    'https://goodworker.in/careers',
  ])
  assert.equal(goodWorker.isExpectedTimedOutSurface({ errorKind: 'timeout', status: null, html: null }), true)
  assert.equal(goodWorker.isExpectedTimedOutSurface({ errorKind: 'dns' }), false)
  assert.equal(
    goodWorker.isUnexpectedReachableSurface({
      status: 200,
      html: '<html><body><h1>Careers</h1><a href="/apply">Apply now</a></body></html>',
    }),
    true,
  )
  assert.equal(goodWorker.isUnexpectedReachableSurface({ errorKind: 'timeout' }), false)
})

const home = 'https://goodworker.in/'
const careers = 'https://goodworker.in/careers'
const lander = 'https://goodworker.in/lander'
const entry = '<!DOCTYPE html><html><head><script>window.onload=function(){window.location.href="/lander"}</script></head></html>'
const parking = '<script>window.LANDER_SYSTEM="PW";window._trfd=window._trfd||[];window._signalsDataLayer=window._signalsDataLayer||[]</script>'
  + '<script src="https://img1.wsimg.com/signals/js/clients/scc-c2/scc-c2.min.js"></script>'
  + '<script src="https://img1.wsimg.com/parking-lander/static/js/test.js"></script>'
  + '<link href="https://img1.wsimg.com/parking-lander/static/css/test.css"><div id="root"></div>'

function closedWorld(pages) {
  let index = 0
  return {
    async fetchImpl(url, options) {
      const [expected, body, status = 200, headers = {}] = pages[index++] ?? []
      assert.equal(url, expected)
      assert.equal(options.method, 'GET')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      assert.equal(options.body, undefined)
      const response = new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })
      Object.defineProperty(response, 'url', { value: expected })
      return response
    },
    assertComplete() { assert.equal(index, pages.length) },
  }
}

test('GoodWorker verifies both exact entries and keeps parked-domain vacancy quantities unknown', async () => {
  const goodWorker = await loadModule()
  const transport = closedWorld([[home, entry], [careers, entry], [lander, parking]])
  const jobs = await goodWorker.run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.firstParty, false)
  assert.equal(evidence.pagesFetched, 3)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(jobs.length, 0)
})

test('GoodWorker requires both active entry pages to declare the reviewed landing path', async () => {
  const goodWorker = await loadModule()
  const transport = closedWorld([[home, entry], [careers, entry.replace('/lander', '/jobs')]])
  await assert.rejects(goodWorker.run({ fetchImpl: transport.fetchImpl }), /configured entry pages no longer declare/)
  transport.assertComplete()
})

test('GoodWorker holds an active unrelated landing shell as changed coverage', async () => {
  const goodWorker = await loadModule()
  const transport = closedWorld([[home, entry], [careers, entry], [lander, '<h1>New publisher</h1><div id="root"></div>']])
  await assert.rejects(goodWorker.run({ fetchImpl: transport.fetchImpl }), error => error.failureKind === 'coverage_gap'
    && error.lifecycleCleanupAllowed === false && /parking provider/.test(error.message))
  transport.assertComplete()
})

test('GoodWorker stops at the first actual origin access boundary', async () => {
  const goodWorker = await loadModule()
  const denied = closedWorld([[home, '<title>Access Denied</title>', 403]])
  await assert.rejects(goodWorker.run({ fetchImpl: denied.fetchImpl }), error => error.status === 403
    && error.abortRetries === true && error.failureKind === 'blocked_or_access_denied')
  denied.assertComplete()

  const interstitial = closedWorld([[home, entry], [careers, '<title>Just a moment</title>']])
  await assert.rejects(goodWorker.run({ fetchImpl: interstitial.fetchImpl }), error => error.status === 200
    && error.accessChallenge === true && error.abortRetries === true)
  interstitial.assertComplete()
})

test('GoodWorker preserves an unfamiliar redirect without following it', async () => {
  const goodWorker = await loadModule()
  const transport = closedWorld([[home, '', 302, { location: 'https://example.invalid/careers' }]])
  await assert.rejects(goodWorker.run({ fetchImpl: transport.fetchImpl }), error => error.status === 302 && error.abortRetries)
  transport.assertComplete()
})

test('GoodWorker run verifies the exact-name first-party routes before returning []', async () => {
  const goodWorker = await loadModule()
  const requestedUrls = []

  const jobs = await goodWorker.createGoodWorkerScraper().run({
    probeUrl: async (url) => {
      requestedUrls.push(url)

      if (goodWorker.FIRST_PARTY_TIMEOUT_URLS.includes(url)) {
        return {
          url,
          finalUrl: url,
          status: null,
          html: null,
          errorKind: 'timeout',
        }
      }

      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, goodWorker.FIRST_PARTY_TIMEOUT_URLS)
  assert.deepEqual(jobs, [])
})

test('GoodWorker fails closed when a first-party route becomes reachable or changes away from the verified timeout state', async () => {
  const goodWorker = await loadModule()

  await assert.rejects(
    goodWorker.createGoodWorkerScraper().run({
      probeUrl: async (url) => {
        if (url === 'https://goodworker.in/') {
          return {
            url,
            finalUrl: url,
            status: 200,
            html: '<html><title>GoodWorker</title><body>Homepage now responds.</body></html>',
            errorKind: null,
          }
        }

        return {
          url,
          finalUrl: url,
          status: null,
          html: null,
          errorKind: 'timeout',
        }
      },
    }),
    /official first-party route/i,
  )

  await assert.rejects(
    goodWorker.createGoodWorkerScraper().run({
      probeUrl: async (url) => {
        if (url === 'https://goodworker.in/careers') {
          return {
            url,
            finalUrl: url,
            status: 200,
            html: '<html><body><h1>Current openings</h1><a href="/apply">Apply now</a></body></html>',
            errorKind: null,
          }
        }

        return {
          url,
          finalUrl: url,
          status: null,
          html: null,
          errorKind: 'timeout',
        }
      },
    }),
    /public jobs surface/i,
  )

  await assert.rejects(
    goodWorker.createGoodWorkerScraper().run({
      probeUrl: async (url) => ({
        url,
        finalUrl: url,
        status: null,
        html: null,
        errorKind: 'dns',
      }),
    }),
    /verified timed-out surface changed materially/i,
  )
})
