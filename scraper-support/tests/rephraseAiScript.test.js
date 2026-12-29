import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const homepageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Rephrase AI | Free AI Rephraser for Better Writing</title>
  </head>
  <body>
    <header>
      <a href="https://www.rephraseai.com/tools">Tools</a>
      <a href="https://www.rephraseai.com/features">Features</a>
      <a href="https://www.rephraseai.com/pricing">Pricing</a>
      <a href="mailto:support@rephraseai.com">support@rephraseai.com</a>
    </header>
    <main>
      <h1>Rephrase smarter with AI</h1>
      <p>AI writing assistant for rewriting, summarizing, and editing.</p>
    </main>
  </body>
</html>
`

const notFoundHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Rephrase AI | Free AI Rephraser for Better Writing</title>
  </head>
  <body>
    <main>
      <h1>404</h1>
      <p>Oops! The page you're looking for doesn't exist.</p>
    </main>
  </body>
</html>
`

const publicJobsHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Rephrase AI Careers</title>
  </head>
  <body>
    <main>
      <h1>Current Openings</h1>
      <a href="https://jobs.lever.co/rephraseai/software-engineer">Apply now</a>
    </main>
  </body>
</html>
`

const vercelSecurityCheckpointHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Vercel Security Checkpoint</title>
  </head>
  <body>
    <main>
      <h1>Vercel Security Checkpoint</h1>
      <p>Your request has been flagged by Vercel.</p>
    </main>
  </body>
</html>
`

const currentHomepage = `<html><head><title>Rephrase AI | Free AI Rephraser for Better Writing</title>
  <link rel="canonical" href="https://www.rephraseai.com"><meta property="og:site_name" content="Rephrase AI">
</head><body><main><h1>Rephrase AI</h1></main><footer><a href="/careers">Careers</a></footer></body></html>`

const currentCareers = `<html><head><title>Careers at Rephrase AI</title>
  <link rel="canonical" href="https://www.rephraseai.com/careers"><meta property="og:site_name" content="Rephrase AI">
</head><body><main id="main-content"><h1>Careers at Rephrase AI</h1><p>No open roles right now.</p>
  <p>General inquiries <a href="mailto:careers@rephraseai.com">careers@rephraseai.com</a></p>
</main></body></html>`

const loadModule = async () => {
  try {
    return await import('../../scraper/rephraseai/script.js')
  } catch {
    assert.fail('Expected Rephrase.ai scraper module at ../../scraper/rephraseai/script.js')
  }
}

test('Rephrase.ai retains the current exact-name registration and historical page validators', async () => {
  const rephraseAi = await loadModule()

  assert.equal(rephraseAi.SOURCE, 'rephraseai')
  assert.equal(rephraseAi.COMPANY, 'Rephrase.ai')
  assert.equal(rephraseAi.OFFICIAL_BRAND_NAME, 'Rephrase AI')
  assert.equal(rephraseAi.VERIFIED_ON, '2026-12-29')
  assert.equal(rephraseAi.HOMEPAGE_URL, 'https://www.rephraseai.com/')
  assert.equal(rephraseAi.ABOUT_URL, 'https://www.rephraseai.com/about')
  assert.equal(rephraseAi.CAREERS_URL, 'https://www.rephraseai.com/careers')
  assert.equal(rephraseAi.JOBS_URL, 'https://www.rephraseai.com/jobs')
  assert.equal(rephraseAi.hasHomepageSignal(homepageHtml), true)
  assert.equal(rephraseAi.hasVercelSecurityCheckpointSignal(vercelSecurityCheckpointHtml), true)
  assert.equal(rephraseAi.hasHomepageSignal('<html><title>Other</title></html>'), false)
  assert.equal(rephraseAi.hasNotFoundSignal(notFoundHtml), true)
  assert.equal(rephraseAi.hasNotFoundSignal(publicJobsHtml), false)
  assert.deepEqual(rephraseAi.extractSuspiciousCareerLinks(homepageHtml), [])
  assert.deepEqual(
    rephraseAi.extractSuspiciousCareerLinks(publicJobsHtml),
    ['https://jobs.lever.co/rephraseai/software-engineer'],
  )
})

test('Rephrase.ai preserves unknown inventory for the historical homepage without a careers declaration', async () => {
  const rephraseAi = await loadModule()
  const requestedUrls = []

  const jobs = await rephraseAi.createRephraseAiScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      return url === rephraseAi.HOMEPAGE_URL ? homepageHtml : notFoundHtml
    },
  })

  assert.deepEqual(requestedUrls, [rephraseAi.HOMEPAGE_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
})

test('Rephrase.ai retains the first terminal Vercel response and its retry hint', async () => {
  const rephraseAi = await loadModule()
  const requestedUrls = []

  await assert.rejects(rephraseAi.createRephraseAiScraper().run({
    fetchPage: async (url) => {
      requestedUrls.push(url)
      return {
        status: 429,
        url,
        html: vercelSecurityCheckpointHtml, headers: { 'retry-after': '9' },
      }
    },
  }), { status: 429, failureKind: 'blocked_or_access_denied', retryDelayMs: 9000,
    accessChallenge: true, abortRetries: true, lifecycleCleanupAllowed: false })

  assert.deepEqual(requestedUrls, [rephraseAi.HOMEPAGE_URL])
})

test('Rephrase.ai verifies the explicit configured empty publisher with matching current reads', async () => {
  const rephraseAi = await loadModule()
  const requestedUrls = []
  const jobs = await rephraseAi.run({ fetchText: async url => {
    requestedUrls.push(url)
    return url === rephraseAi.HOMEPAGE_URL ? currentHomepage : currentCareers
  } })
  assert.deepEqual(requestedUrls, [rephraseAi.HOMEPAGE_URL, rephraseAi.CAREERS_URL, rephraseAi.CAREERS_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 0)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
})

test('Rephrase.ai holds an unverified identity or a changed visible vacancy declaration', async () => {
  const rephraseAi = await loadModule()

  await assert.rejects(
    rephraseAi.createRephraseAiScraper().run({
      fetchText: async () => '<html><title>Unexpected</title></html>',
    }),
    /publisher identity changed/i,
  )

  await assert.rejects(
    rephraseAi.createRephraseAiScraper().run({
      fetchText: async (url) => {
        if (url === rephraseAi.HOMEPAGE_URL) return currentHomepage
        if (url === rephraseAi.CAREERS_URL) return currentCareers.replace('</main>',
          '<a href="https://jobs.lever.co/rephraseai/software-engineer">Apply now</a></main>')
        return notFoundHtml
      },
    }),
    /vacancy declaration requires a new source review/i,
  )

  await assert.rejects(rephraseAi.run({ fetchText: async url => url === rephraseAi.HOMEPAGE_URL ? currentHomepage
    : currentCareers.replace('<p>No open roles', '<p hidden>No open roles') }), /vacancy declaration requires a new source review/i)
})

test('Rephrase.ai stops on a header-declared checkpoint before reading the entity', async () => {
  const rephraseAi = await loadModule()
  const calls = []
  await assert.rejects(rephraseAi.run({ fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    return { url, status: 200, headers: new Headers({ 'x-vercel-mitigated': 'challenge' }), body: {
      cancel() {}, getReader: () => assert.fail('Read a challenge body'),
    } }
  } }), { failureKind: 'blocked_or_access_denied', status: 200, accessChallenge: true, abortRetries: true })
  assert.deepEqual(calls, [rephraseAi.HOMEPAGE_URL])
})
