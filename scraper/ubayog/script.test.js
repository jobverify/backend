import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const homepageHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Ubayog | AI-Native Asset Marketplace</title>
  </head>
  <body>
    <header>
      <a href="/about">About Us</a>
      <a href="/contact">Contact Us</a>
      <a href="/how-it-works">How Ubayog Works</a>
    </header>
    <main>
      <h1>Turn your unused things into income</h1>
      <p>Find what you need. List what you don't. The autonomous AI ecosystem that works 24/7.</p>
      <p>Hi! I'm Yogu, your AI marketplace guide.</p>
      <p>From professional expertise to heavy machinery - every idle asset has a home on Ubayog.</p>
      <p>Yogu helps you earn more.</p>
    </main>
    <footer>
      <p>India's AI-native asset marketplace. List what you don't use. Find what you need.</p>
      <p>© 2026 Ubayog · Loveall Innovations Pvt Ltd · All rights reserved.</p>
    </footer>
  </body>
</html>
`

const aboutHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Ubayog | AI-Native Asset Marketplace</title>
  </head>
  <body>
    <main>
      <h1>Understanding Ubayog</h1>
      <h2>What is Ubayog?</h2>
      <p>Ubayog is India's first AI-native asset marketplace - a living ecosystem where idle assets meet intelligent automation.</p>
      <p>Think of it as your personal AI broker, lawyer, negotiator, and logistics manager, all in one.</p>
      <p>Verified users and secure communication make every interaction safer.</p>
      <p>Multiple business models support rentals, leases, and more.</p>
      <p>Aadhaar-linked KYC, Ubayog secure payments, and real-time Trust Scores keep every deal safe.</p>
      <p>Every rental or lease is a step toward circular economy - less waste, more wealth.</p>
    </main>
  </body>
</html>
`

const contactHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Ubayog | AI-Native Asset Marketplace</title>
  </head>
  <body>
    <main>
      <h1>Let's Connect</h1>
      <p>Have questions about Ubayog? Need help setting up an AI agent?</p>
      <p>Our team is ready to help you turn your idle assets into active income.</p>
      <p>Call Us Mon-Fri from 9am to 6pm</p>
      <p>+91 8050850580</p>
      <p>Email Us</p>
      <p>support@ubayog.com</p>
      <p>Need quick answers? Check out our FAQs or ask our AI chatbot directly from the bottom right corner.</p>
    </main>
    <footer>
      <p>© 2026 Ubayog · Loveall Innovations Pvt Ltd · All rights reserved.</p>
    </footer>
  </body>
</html>
`

const route404Html = `
<!doctype html>
<html lang="en">
  <head>
    <title>Ubayog | AI-Native Asset Marketplace</title>
  </head>
  <body>
    <main>
      <p>404</p>
      <h1>Oops! Page not found</h1>
      <p>Yogu searched everywhere but couldn't find this page.</p>
      <p>Let's get you back on track.</p>
      <a href="/">Go Home</a>
      <a href="/browse">Explore Marketplace</a>
    </main>
  </body>
</html>
`

const liveJobsHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Ubayog Careers</title>
  </head>
  <body>
    <main>
      <h1>Current Openings</h1>
      <a href="https://jobs.lever.co/ubayog/software-engineer">Apply now</a>
    </main>
  </body>
</html>
`

const currentHomepageHtml = homepageHtml.replace('Turn your unused things into income', "Turn what's idle into income")
const currentAboutHtml = `<head><title>About Ubayog | Ubayog</title><link rel="canonical" href="https://ubayog.com/about"></head><body>
  <h1>India's <span>AI-Powered Resource Marketplace</span>.</h1>
  <p>Ubayog is operated by Loveall Innovations Pvt Ltd, building in India.</p></body>`
const currentContactHtml = `<head><title>Contact Us | Ubayog</title><link rel="canonical" href="https://ubayog.com/contact"></head><body>
  <h1>Let's <span>Connect</span></h1><a href="mailto:support@ubayog.com">support@ubayog.com</a>
  <footer>Loveall Innovations Pvt Ltd</footer></body>`

const loadModule = async () => {
  try {
    return await import('./script.js')
  } catch {
    assert.fail('Expected Ubayog scraper module at ./script.js')
  }
}

test('Ubayog sentinel recognizes the verified first-party non-listing surfaces', async () => {
  const ubayog = await loadModule()

  assert.equal(ubayog.SOURCE, 'ubayog')
  assert.equal(ubayog.COMPANY, 'Ubayog')
  assert.equal(ubayog.HOMEPAGE_URL, 'https://ubayog.com/')
  assert.equal(ubayog.ABOUT_URL, 'https://ubayog.com/about')
  assert.equal(ubayog.CONTACT_URL, 'https://ubayog.com/contact')
  assert.equal(ubayog.hasOfficialHomepageSignal(homepageHtml), true)
  assert.equal(ubayog.hasOfficialHomepageSignal(currentHomepageHtml), true)
  assert.equal(ubayog.hasOfficialAboutSignal(aboutHtml), true)
  assert.equal(ubayog.hasOfficialAboutSignal(currentAboutHtml), true)
  assert.equal(ubayog.hasOfficialContactSignal(contactHtml), true)
  assert.equal(ubayog.hasOfficialContactSignal(currentContactHtml), true)
  assert.equal(ubayog.hasVerifiedNotFoundSignal(route404Html), true)
  assert.equal(ubayog.hasUnexpectedPublicJobsSignal(homepageHtml), false)
  assert.equal(ubayog.hasUnexpectedPublicJobsSignal(aboutHtml), false)
  assert.equal(ubayog.hasUnexpectedPublicJobsSignal(contactHtml), false)
  assert.equal(ubayog.hasUnexpectedPublicJobsSignal(route404Html), false)
})

test('Ubayog verifies declared company pages and keeps vacancy coverage unknown', async () => {
  const ubayog = await loadModule()
  const requestedUrls = []

  const jobs = await ubayog.createUbayogScraper().run({
    fetchImpl: async (url, init) => {
      requestedUrls.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.credentials, 'omit')
      const pages = { [ubayog.HOMEPAGE_URL]: currentHomepageHtml, [ubayog.ABOUT_URL]: currentAboutHtml, [ubayog.CONTACT_URL]: currentContactHtml }
      assert.ok(Object.hasOwn(pages, url))
      return Object.defineProperty(new Response(pages[url]), 'url', { value: url })
    },
  })

  assert.deepEqual(requestedUrls, [
    ubayog.HOMEPAGE_URL,
    ubayog.ABOUT_URL,
    ubayog.CONTACT_URL,
  ])
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
})

test('Ubayog sentinel fails closed when the verified non-listing surface drifts', async () => {
  const ubayog = await loadModule()

  await assert.rejects(
    ubayog.createUbayogScraper().run({
      fetchPage: async (url) => {
        if (url === ubayog.HOMEPAGE_URL) {
          return { status: 200, url, html: '<html><body><h1>Placeholder</h1></body></html>' }
        }

        throw new Error(`Unexpected page URL: ${url}`)
      },
    }),
    /verified official homepage/i,
  )

  await assert.rejects(
    ubayog.createUbayogScraper().run({
      fetchPage: async (url) => {
        if (url === ubayog.HOMEPAGE_URL) {
          return { status: 200, url, html: homepageHtml }
        }

        if (url === ubayog.ABOUT_URL) {
          return { status: 200, url, html: liveJobsHtml }
        }

        throw new Error(`Unexpected page URL: ${url}`)
      },
    }),
    /verified official about page/i,
  )

  await assert.rejects(
    ubayog.createUbayogScraper().run({
      fetchPage: async (url) => {
        if (url === ubayog.HOMEPAGE_URL) {
          return { status: 200, url, html: homepageHtml }
        }

        if (url === ubayog.ABOUT_URL) {
          return {
            status: 200,
            url,
            html: aboutHtml.replace(
              'What is Ubayog?',
              'What jobs are open right now?',
            ),
          }
        }

        throw new Error(`Unexpected page URL: ${url}`)
      },
    }),
    /about page|public jobs/i,
  )
})

test('Ubayog follows only active company information links on the verified publisher', async () => {
  const ubayog = await loadModule()
  const masked = currentHomepageHtml.replace('<a href="/contact">', '<a hidden href="/contact">')
  const urls = []
  const jobs = await ubayog.run({ fetchPage: async url => {
    urls.push(url)
    return { status: 200, url, html: url === ubayog.HOMEPAGE_URL ? masked : currentAboutHtml }
  } })
  assert.deepEqual(urls, [ubayog.HOMEPAGE_URL, ubayog.ABOUT_URL])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Ubayog stops its declared route chain at a real challenge or redirect', async () => {
  const ubayog = await loadModule()
  for (const page of [{ status: 403 }, { status: 200, accessChallenge: true }, { status: 301 }]) {
    const urls = []
    await assert.rejects(ubayog.run({ fetchPage: async url => {
      urls.push(url)
      if (url === ubayog.HOMEPAGE_URL) return { status: 200, url, html: currentHomepageHtml }
      return { ...page, url, html: currentAboutHtml }
    } }), error => error.abortRetries === true && error.lifecycleCleanupAllowed === false
      && error.failureKind === (page.status === 301 ? 'surface_drift_or_fail_closed' : 'blocked_or_access_denied'))
    assert.deepEqual(urls, [ubayog.HOMEPAGE_URL, ubayog.ABOUT_URL])
  }
})
