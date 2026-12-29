import assert from 'node:assert/strict'
import test from 'node:test'

const homepageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Ionic - Trading Solutions API</title>
  </head>
  <body>
    <nav>
      <a href="/about">About</a>
      <a href="https://dev.api.ionic.trade/docs">View Documentation</a>
      <a href="/demo">Live Demo</a>
      <a href="https://t.me/ionictrade">Contact Us</a>
    </nav>
    <p>Solana Trading Infrastructure</p>
    <h1>Real-time Trading Data for Solana</h1>
    <p>
      Access live market data, historical charts, holder analytics, and trader insights through our
      high-performance API.
    </p>
  </body>
</html>
`

const loadIonicTradingModule = async () => {
  try {
    return await import('../../scraper/ionictrading/script.js')
  } catch {
    assert.fail('Expected Ionic Trading scraper module at ../../scraper/ionictrading/script.js')
  }
}

test('Ionic Trading scraper helpers stay pinned to the verified homepage-only first-party surface', async () => {
  const ionicTrading = await loadIonicTradingModule()

  assert.equal(ionicTrading.SOURCE, 'ionictrading')
  assert.equal(ionicTrading.COMPANY, 'Ionic Trading')
  assert.equal(ionicTrading.COMPANY_DOMAIN, 'ionic.trade')
  assert.equal(ionicTrading.HOMEPAGE_URL, 'https://ionic.trade/')
  assert.equal(ionicTrading.DOCUMENTATION_URL, 'https://dev.api.ionic.trade/docs')
  assert.equal(ionicTrading.VERIFIED_AT, '2026-12-28')
  assert.deepEqual(ionicTrading.ADJACENT_ROUTE_URLS, [
    'https://ionic.trade/about',
    'https://ionic.trade/careers',
    'https://ionic.trade/jobs',
    'https://ionic.trade/contact',
  ])
  assert.equal(ionicTrading.hasOfficialHomepageSignal(homepageHtml), true)
  assert.equal(ionicTrading.hasLinkedPublicJobsSurface(homepageHtml), false)
  assert.equal(
    ionicTrading.isExpectedUnavailableSurface({ errorKind: 'dns', status: null, html: null }),
    true,
  )
  assert.equal(
    ionicTrading.isUnexpectedReachableSurface({
      status: 200,
      html: '<html><body><h1>Careers</h1><a href="/apply">Apply now</a></body></html>',
    }),
    true,
  )
})

test('Ionic Trading holds changed identity or a newly declared recruiting surface for review', async () => {
  const ionicTrading = await loadIonicTradingModule()
  const pages = [
    '<html><title>Unexpected</title></html>',
    homepageHtml.replace('</nav>', '<a href="https://ionic.trade/careers">Careers</a></nav>'),
  ]
  for (const html of pages) {
    const calls = []
    await assert.rejects(ionicTrading.run({ probeUrl: async url => {
      calls.push(url)
      return { url, finalUrl: url, status: 200, html }
    } }), error => error.failureKind === 'source_identity_unverified' && error.abortRetries === true)
    assert.deepEqual(calls, [ionicTrading.HOMEPAGE_URL])
  }
})

test('Ionic Trading ignores a product documentation link inside inactive markup', async () => {
  const ionicTrading = await loadIonicTradingModule()
  const html = homepageHtml.replace(/<a ([^>]*dev\.api\.ionic\.trade[^>]*)>([^<]*)<\/a>/, '<template><a $1>$2</a></template>')
  assert.notEqual(html, homepageHtml)
  assert.equal(ionicTrading.hasOfficialHomepageSignal(html), false)
})
