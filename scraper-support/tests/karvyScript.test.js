import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const parkedHomepageHtml = `
<html>
  <head><title>403 Forbidden</title></head>
  <body>
    <center><h1>403 Forbidden</h1></center>
  </body>
</html>
`

const officialLegacyRootHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Karvy Online - Leading Stock Broking Company in India</title>
  </head>
  <body>
    <main>
      <h1>Leading Stock Broking Company in India</h1>
      <p>Mutual Funds</p>
      <p>Open Demat Account Online in 15 Mins</p>
      <a href="/join-us/career">Careers</a>
      <a href="/join-us/career.html"><img alt="Join us" src="/assets/images/join-us-mbanner.jpg" /></a>
    </main>
  </body>
</html>
`

const staleCareerPageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Career</title>
  </head>
  <body>
    <main>
      <h1>Have a Zest to grow in Your Career?</h1>
      <h1>Interested to Join Us?</h1>
      <p>Apply</p>
      <h4>
        email resume to<br />
        <a href="/cdn-cgi/l/email-protection#example" class="text-white eakarvy pT5">
          <span class="__cf_email__" data-cfemail="example">[email&#160;protected]</span>
        </a>
      </h4>
      <p>SEBI rejoinder</p>
    </main>
  </body>
</html>
`

const publicJobsHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Karvy Careers</title>
  </head>
  <body>
    <main>
      <h1>Current Openings</h1>
      <a href="https://jobs.example.com/karvy/apply">Apply now</a>
    </main>
  </body>
</html>
`

const cloudflareTimeoutHtml = `
<!DOCTYPE html>
<html lang="en-US">
  <head>
    <title>karvyonline.com | 522: Connection timed out</title>
  </head>
  <body>
    <h1>Connection timed out</h1>
    <p>Cloudflare is unable to establish an SSL connection to the origin server.</p>
  </body>
</html>
`

const compromisedLegacyRootHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>KEMBANGTOTO - Totalitas Situs Toto 4D Prediksi Karvy Online Bandar Toto Togel Macau</title>
  </head>
  <body>
    <h1>KEMBANGTOTO</h1>
    <nav>KEMBANGTOTO LOGIN KEMBANGTOTO ALTERNATIF SITUS KEMBANGTOTO</nav>
    <p>Bandar Toto Togel Macau</p>
  </body>
</html>
`

const loadKarvyModule = async () => {
  try {
    return await import('../../scraper/karvy/script.js')
  } catch {
    assert.fail('Expected Karvy scraper module at ../../scraper/karvy/script.js')
  }
}

test('Karvy recognizes the historical publisher and resume-only signals', async () => {
  const karvy = await loadKarvyModule()

  assert.equal(karvy.SOURCE, 'karvy')
  assert.equal(karvy.COMPANY, 'Karvy')
  assert.equal(karvy.HOMEPAGE_URL, 'https://www.karvy.com/')
  assert.equal(karvy.LANDER_URL, 'https://www.karvyonline.com/lander')
  assert.deepEqual(karvy.PARKED_HOMEPAGE_URLS, [
    'https://karvy.com/',
    'https://www.karvy.com/',
  ])
  assert.equal(karvy.LEGACY_HOMEPAGE_URL, 'https://www.karvyonline.com/')
  assert.equal(karvy.CAREERS_URL, 'https://www.karvyonline.com/join-us/career/')
  assert.equal(karvy.hasParkedHomepageSignal(parkedHomepageHtml), false)
  assert.equal(karvy.hasOfficialLegacyRootSignal(officialLegacyRootHtml), true)
  assert.equal(karvy.hasStaleCareerPageSignal(staleCareerPageHtml), true)
  assert.equal(karvy.hasCloudflareTimeoutSignal(cloudflareTimeoutHtml), true)
  assert.equal(karvy.hasCompromisedLegacyHomepageSignal(compromisedLegacyRootHtml), true)
  assert.equal(karvy.hasPublicJobsSignal(staleCareerPageHtml), false)
  assert.equal(karvy.hasPublicJobsSignal(publicJobsHtml), true)
})

const redirectShellHtml = `
<!DOCTYPE html>
<html>
  <head>
    <script>
      window.onload = function () {
        window.location.href = "/lander"
      }
    </script>
  </head>
</html>
`

const parkedLanderHtml = `
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no" />
    <script>window.LANDER_SYSTEM="PW"</script>
    <script>window._trfd=window._trfd||[],window._trfd.push({ap:"parking"})</script>
    <script async src="https://img1.wsimg.com/signals/js/clients/scc-c2/scc-c2.min.js"></script>
    <script defer src="https://img1.wsimg.com/parking-lander/static/js/main.16375edd.js"></script>
    <link href="https://img1.wsimg.com/parking-lander/static/css/main.1a427d5f.css" rel="stylesheet" />
  </head>
  <body><div id="root"></div></body>
</html>
`

test('Karvy recognizes the historical redirect shell and parking lander', async () => {
  const karvy = await loadKarvyModule()

  assert.equal(karvy.PROVIDER_METADATA.verifiedOn, '2026-12-28')
  assert.equal(karvy.hasRedirectToLanderSignal(redirectShellHtml), true)
  assert.equal(karvy.hasParkedLanderSignal(parkedLanderHtml), true)
})

const replay = (karvy, pages) => {
  const calls = []
  const acquire = () => karvy.run({ fetchPage: async url => {
    calls.push(url)
    assert.ok(pages.has(url))
    return { url, finalUrl: url, ...pages.get(url) }
  } })
  return { calls, acquire }
}

test('Karvy reports parking after the known homepage declaration and lander', async () => {
  const karvy = await loadKarvyModule()
  const { calls, acquire } = replay(karvy, new Map([
    [karvy.LEGACY_HOMEPAGE_URL, { status: 200, html: redirectShellHtml }],
    [karvy.LANDER_URL, { status: 200, html: parkedLanderHtml }],
  ]))
  await assert.rejects(acquire(), error => error.failureKind === 'upstream_unavailable'
    && error.abortRetries === true && error.inventoryEvidence.reportedTotal === null)
  assert.deepEqual(calls, [karvy.LEGACY_HOMEPAGE_URL, karvy.LANDER_URL])
})

test('Karvy reports a Cloudflare timeout as an unavailable publisher', async () => {
  const karvy = await loadKarvyModule()
  const { calls, acquire } = replay(karvy, new Map([[karvy.LEGACY_HOMEPAGE_URL, { status: 522, html: cloudflareTimeoutHtml }]]))
  await assert.rejects(acquire(), error => error.status === 522
    && error.failureKind === 'network_or_timeout' && error.inventoryEvidence.reportedTotal === null)
  assert.deepEqual(calls, [karvy.LEGACY_HOMEPAGE_URL])
})

test('Karvy holds a compromised legacy homepage', async () => {
  const karvy = await loadKarvyModule()
  const { calls, acquire } = replay(karvy, new Map([
    [karvy.LEGACY_HOMEPAGE_URL, { status: 200, html: compromisedLegacyRootHtml }],
  ]))
  await assert.rejects(acquire(), error => error.failureKind === 'upstream_unavailable'
    && /legacy homepage appears compromised/i.test(error.message))
  assert.deepEqual(calls, [karvy.LEGACY_HOMEPAGE_URL])
})

test('Karvy preserves the declared resume-only intake as an unknown vacancy inventory', async () => {
  const karvy = await loadKarvyModule()
  const declaredUrl = 'https://www.karvyonline.com/join-us/career'
  const { calls, acquire } = replay(karvy, new Map([
    [karvy.LEGACY_HOMEPAGE_URL, { status: 200, html: officialLegacyRootHtml }],
    [declaredUrl, { status: 200, html: staleCareerPageHtml }],
  ]))
  const jobs = await acquire()
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual(calls, [karvy.LEGACY_HOMEPAGE_URL, declaredUrl])
  assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.surface, declaredUrl)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
})

test('Karvy holds an unfamiliar homepage or changed employer careers page for review', async () => {
  const karvy = await loadKarvyModule()
  const homeReview = replay(karvy, new Map([
    [karvy.LEGACY_HOMEPAGE_URL, { status: 200, html: '<html><title>Karvy</title><h1>Unreviewed site</h1></html>' }],
  ]))
  await assert.rejects(homeReview.acquire(), error => error.failureKind === 'source_identity_unverified')
  assert.deepEqual(homeReview.calls, [karvy.LEGACY_HOMEPAGE_URL])
  const declaredUrl = 'https://www.karvyonline.com/join-us/career'
  const careerReview = replay(karvy, new Map([
    [karvy.LEGACY_HOMEPAGE_URL, { status: 200, html: officialLegacyRootHtml }],
    [declaredUrl, { status: 200, html: publicJobsHtml }],
  ]))
  await assert.rejects(careerReview.acquire(), error => error.failureKind === 'source_identity_unverified')
  assert.deepEqual(careerReview.calls, [karvy.LEGACY_HOMEPAGE_URL, declaredUrl])
})
