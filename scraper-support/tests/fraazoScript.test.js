import assert from 'node:assert/strict'
import test from 'node:test'

const verifiedAbortTimeoutResult = (url) => ({
  ok: false,
  url,
  errorName: 'AbortError',
  errorMessage: 'This operation was aborted',
  causeName: null,
  causeMessage: null,
})

const connectTimeoutResult = (url) => ({
  ok: false,
  url,
  errorName: 'TypeError',
  errorMessage: 'fetch failed',
  causeName: 'ConnectTimeoutError',
  causeMessage: 'Connect Timeout Error',
})

const reachableHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Fraazo</title>
  </head>
  <body>
    <main>
      <h1>Fraazo</h1>
      <a href="/careers">Careers</a>
    </main>
  </body>
</html>
`

const loadFraazoModule = async () => {
  try {
    return await import('../../scraper/fraazo/script.js')
  } catch {
    assert.fail('Expected Fraazo scraper module at ../../scraper/fraazo/script.js')
  }
}

test('Fraazo retains its publisher URLs and historical timeout diagnostics', async () => {
  const fraazo = await loadFraazoModule()

  assert.equal(fraazo.SOURCE, 'fraazo')
  assert.equal(fraazo.COMPANY, 'Fraazo')
  assert.equal(fraazo.OFFICIAL_BRAND_NAME, 'Fraazo')
  assert.equal(fraazo.VERIFIED_ON, '2026-12-28')
  assert.equal(fraazo.HOMEPAGE_URL, 'https://fraazo.com/')
  assert.equal(fraazo.LANDING_URL, 'https://fraazo.com/lander')
  assert.equal(fraazo.WWW_HOMEPAGE_URL, 'https://www.fraazo.com/')
  assert.equal(fraazo.CAREERS_URL, 'https://fraazo.com/careers')
  assert.equal(fraazo.WWW_CAREERS_URL, 'https://www.fraazo.com/careers')
  assert.equal(fraazo.JOBS_URL, 'https://fraazo.com/jobs')
  assert.equal(fraazo.WWW_JOBS_URL, 'https://www.fraazo.com/jobs')
  assert.equal(fraazo.ROBOTS_URL, 'https://fraazo.com/robots.txt')
  assert.equal(fraazo.WWW_ROBOTS_URL, 'https://www.fraazo.com/robots.txt')
  assert.equal(fraazo.SITEMAP_URL, 'https://fraazo.com/sitemap.xml')
  assert.equal(fraazo.WWW_SITEMAP_URL, 'https://www.fraazo.com/sitemap.xml')
  assert.deepEqual(fraazo.TIMEOUT_PROBE_URLS, [
    'https://fraazo.com/',
    'https://www.fraazo.com/',
    'https://fraazo.com/careers',
    'https://www.fraazo.com/careers',
    'https://fraazo.com/career',
    'https://www.fraazo.com/career',
    'https://fraazo.com/jobs',
    'https://www.fraazo.com/jobs',
    'https://fraazo.com/join-us',
    'https://www.fraazo.com/join-us',
    'https://fraazo.com/openings',
    'https://www.fraazo.com/openings',
    'https://fraazo.com/work-with-us',
    'https://www.fraazo.com/work-with-us',
    'https://fraazo.com/robots.txt',
    'https://www.fraazo.com/robots.txt',
    'https://fraazo.com/sitemap.xml',
    'https://www.fraazo.com/sitemap.xml',
  ])
  assert.match(fraazo.VERIFIED_SURFACE_SUMMARY, /parking shell/i)
  assert.match(fraazo.VERIFIED_SURFACE_SUMMARY, /vacancy totals remain unknown/i)
  assert.equal(
    fraazo.isVerifiedTimeoutResult(verifiedAbortTimeoutResult(fraazo.HOMEPAGE_URL), fraazo.HOMEPAGE_URL),
    true,
  )
  assert.equal(
    fraazo.isVerifiedTimeoutResult(connectTimeoutResult(fraazo.HOMEPAGE_URL), fraazo.HOMEPAGE_URL),
    true,
  )
  assert.equal(
    fraazo.isVerifiedTimeoutResult(
      {
        ok: true,
        status: 200,
        url: fraazo.HOMEPAGE_URL,
        html: reachableHtml,
      },
      fraazo.HOMEPAGE_URL,
    ),
    false,
  )
})

test('Fraazo holds vacancy inventory after a homepage timeout', async () => {
  const fraazo = await loadFraazoModule()
  const requestedUrls = []

  await assert.rejects(fraazo.run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      return verifiedAbortTimeoutResult(url)
    },
  }), error => error.failureKind === 'network_or_timeout' && error.inventoryEvidence.reportedTotal === null)

  assert.deepEqual(requestedUrls, [fraazo.HOMEPAGE_URL])
})

test('Fraazo requires publisher review for a changed homepage before following a route', async () => {
  const fraazo = await loadFraazoModule()
  const requestedUrls = []

  await assert.rejects(fraazo.run({ fetchPage: async url => {
    requestedUrls.push(url)
    return { ok: true, status: 200, url, html: reachableHtml }
  } }), error => error.failureKind === 'source_identity_unverified' && error.abortRetries === true)
  assert.deepEqual(requestedUrls, [fraazo.HOMEPAGE_URL])
})

test('Fraazo stops on a terminal homepage response', async () => {
  const fraazo = await loadFraazoModule()
  const requestedUrls = []
  await assert.rejects(fraazo.run({ fetchPage: async url => {
    requestedUrls.push(url)
    return { ok: false, status: 403, url, html: '' }
  } }), error => error.status === 403 && error.failureKind === 'blocked_or_access_denied' && error.abortRetries === true)
  assert.deepEqual(requestedUrls, [fraazo.HOMEPAGE_URL])
})
