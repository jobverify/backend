import assert from 'node:assert/strict'
import test from 'node:test'

const loadModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    assert.fail('Expected Value Health Inc. scraper module at ./script.js')
  }
}

const redirectShellHtml = `
  <!DOCTYPE html>
  <html>
    <head>
      <script>window.onload=function(){window.location.href="/lander"}</script>
    </head>
  </html>
`

const parkedLanderHtml = `
  <!doctype html>
  <html lang="en">
    <head>
      <meta charset="UTF-8"/>
      <meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"/>
      <link rel="icon" href="data:,"/>
      <script>window.LANDER_SYSTEM="PW"</script>
      <script>window._trfd=window._trfd||[],window._trfd.push({ap:"parking"})</script>
      <script>window._signalsDataLayer=window._signalsDataLayer||[]</script>
      <script async src="https://img1.wsimg.com/signals/js/clients/scc-c2/scc-c2.min.js"></script>
      <script defer="defer" src="https://img1.wsimg.com/parking-lander/static/js/main.98fc5cd3.js"></script>
      <link href="https://img1.wsimg.com/parking-lander/static/css/main.1a427d5f.css" rel="stylesheet">
    </head>
    <body>
      <div id="root"></div>
    </body>
  </html>
`

const sitemapXml = `
  <?xml version="1.0" encoding="UTF-8"?>
  <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
      <loc>https://valuehealth.com/lander</loc>
    </url>
  </urlset>
`

const publicJobsHtml = `
  <html>
    <body>
      <h1>Current Openings</h1>
      <a href="https://jobs.lever.co/valuehealth/software-engineer">Apply now</a>
    </body>
  </html>
`

test('Value Health Inc. sentinel pins the verified first-party parked-domain surface', async () => {
  const scraper = await loadModule()

  assert.equal(scraper.SOURCE, 'valuehealthinc')
  assert.equal(scraper.COMPANY, 'Value Health Inc.')
  assert.equal(scraper.VERIFIED_AT, '2026-07-13')
  assert.equal(scraper.HOMEPAGE_URL, 'https://valuehealth.com/')
  assert.equal(scraper.LANDER_URL, 'https://valuehealth.com/lander')
  assert.equal(scraper.SITEMAP_URL, 'https://valuehealth.com/sitemap.xml')
  assert.deepEqual(scraper.CHECKED_ROUTE_URLS, [
    'https://valuehealth.com/careers',
    'https://valuehealth.com/jobs',
  ])

  assert.equal(scraper.hasRedirectShellSignal(redirectShellHtml), true)
  assert.equal(scraper.extractRedirectTarget(redirectShellHtml), '/lander')
  assert.equal(scraper.hasParkedLanderSignal(parkedLanderHtml), true)
  assert.equal(scraper.hasKnownSitemapSignal(sitemapXml), true)
  assert.equal(scraper.hasPublicJobsSignal(redirectShellHtml), false)
  assert.equal(scraper.hasPublicJobsSignal(parkedLanderHtml), false)
  assert.equal(scraper.hasPublicJobsSignal(publicJobsHtml), true)
})

test('Value Health Inc. verifies the declared parked lander and preserves unknown vacancy totals', async () => {
  const scraper = await loadModule()
  const requestedUrls = []
  const jobs = await scraper.createValueHealthIncScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      if (url === scraper.HOMEPAGE_URL) return { status: 200, url, html: redirectShellHtml }
      if (url === scraper.LANDER_URL) return { status: 200, url, html: parkedLanderHtml }
      throw Error('Unexpected Value Health request: ' + url)
    },
  })
  assert.deepEqual(requestedUrls, [scraper.HOMEPAGE_URL, scraper.LANDER_URL])
  assert.deepEqual(jobs, [])
})

test('Value Health Inc. holds an unrecognized start page or a changed lander', async () => {
  const scraper = await loadModule()
  await assert.rejects(scraper.run({ fetchPage: async url => ({ status: 200, url, html: publicJobsHtml }) }),
    /verified redirect shell no longer matches/i)
  await assert.rejects(scraper.run({ fetchPage: async url => ({
    status: 200, url, html: url === scraper.HOMEPAGE_URL ? redirectShellHtml : publicJobsHtml,
  }) }), /verified parked lander surface changed/i)
})
