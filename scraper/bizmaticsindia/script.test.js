import assert from 'node:assert/strict'
import test from 'node:test'

const loadBizmaticsModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    assert.fail('Expected Bizmatics India scraper module at ./script.js')
  }
}

const redirectShellHtml = `
<!doctype html>
<html>
  <head>
    <script>window.onload=function(){window.location.href="/lander"}</script>
  </head>
  <body></body>
</html>
`

const soldDomainHtml = `
<!doctype html>
<html>
  <body>
    <h1>bizmatics.com is for sale</h1>
    <p>Powered by GoDaddy</p>
    <a href="https://forsale.godaddy.com/">forsale.godaddy.com</a>
  </body>
</html>
`

const connectTimeoutError = () => {
  const error = new TypeError('fetch failed')
  error.cause = { code: 'UND_ERR_CONNECT_TIMEOUT' }
  return error
}

test('Bizmatics India validators and metadata reflect the Friday, August 7, 2026 sold-domain-or-unreachable contract', async () => {
  const bizmatics = await loadBizmaticsModule()

  assert.equal(bizmatics.VERIFIED_ON, '2026-08-07')
  assert.equal(bizmatics.hasRedirectShellSignal(redirectShellHtml), true)
  assert.equal(bizmatics.extractRedirectTarget(redirectShellHtml), '/lander')
  assert.equal(bizmatics.hasForSaleLanderSignal(soldDomainHtml), true)
  assert.equal(bizmatics.isUnreachableError(connectTimeoutError()), true)
  assert.equal(bizmatics.isUnavailableSurface({ status: null, errorKind: 'unreachable' }), true)
})

test('Bizmatics India reports inventory unavailable for sold-domain and unreachable surfaces', async () => {
  const bizmatics = await loadBizmaticsModule()

  await assert.rejects(bizmatics.createBizmaticsIndiaScraper().run({
    fetchPage: async (url) => {
      if (url === bizmatics.SOLD_DOMAIN_URL) return { status: 200, url, html: soldDomainHtml }
      return { status: 200, url, html: redirectShellHtml }
    },
  }), error => error.failureKind === 'source_inventory_unavailable' && error.lifecycleCleanupAllowed === false)

  await assert.rejects(bizmatics.createBizmaticsIndiaScraper().run({
    fetchPage: async () => {
      throw connectTimeoutError()
    },
  }), error => error.failureKind === 'source_inventory_unavailable' && error.lifecycleCleanupAllowed === false)
})
