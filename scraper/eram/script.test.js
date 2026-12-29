import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

import {
  CAREER_PAGE_URL,
  CURRENT_CAREER_PAGE_URL,
  CURRENT_HOMEPAGE_URL,
  HOMEPAGE_URL,
  createEramScraper,
  validateCareerHomepage,
  validateNoOpeningsPage,
} from './script.js'

const homepageHtml = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Eram Holdings</title>
    </head>
    <body>
      <header>
        <nav>
          <a href="index.php">Home</a>
          <a href="aboutus.php">Profile</a>
          <a href="career.php">Careers</a>
        </nav>
      </header>
      <main>
        <h1>Construction &amp; Industrial Solutions</h1>
        <p>Eram Holdings has its global headquarters in Al Khobar, Saudi Arabia.</p>
      </main>
    </body>
  </html>
`

const careerPageHtml = `
  <!doctype html>
  <html lang="en">
    <head>
      <title>Eram Holdings</title>
    </head>
    <body>
      <header>
        <nav>
          <a href="career.php">Careers</a>
        </nav>
      </header>
      <section class="career-intro">
        <h3>Reason To Join Eram Holdings</h3>
        <p>Guaranteed career progress</p>
        <h3>We Work Together</h3>
        <p>Foster a spirit of responsibility, teamwork and excellence in the organization.</p>
      </section>
      <form id="career-form">
        <input id="Name" name="Name" />
        <input id="Email" name="Email" />
        <input id="Phone" name="Phone" />
        <input id="captcha" name="captcha" />
        <button type="submit" onClick="ajax_contact(event);">Submit</button>
      </form>
      <script>
        $.ajax({
          url:'php_functionCarrier.php',
          type: 'POST'
        });
      </script>
    </body>
  </html>
`

test('validates the official ERAM homepage and application-only career page', async () => {
  const requestedUrls = []
  const scraper = createEramScraper()

  assert.equal(HOMEPAGE_URL, 'https://eramholdings.com/')
  assert.equal(CAREER_PAGE_URL, 'https://eramholdings.com/career.php')
  assert.equal(validateCareerHomepage(homepageHtml), true)
  assert.equal(validateNoOpeningsPage(careerPageHtml), true)

  const jobs = await scraper.run({
    fetchText: async (url) => {
      requestedUrls.push(url)

      if (url === HOMEPAGE_URL) return homepageHtml
      if (url === CAREER_PAGE_URL) return careerPageHtml

      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [HOMEPAGE_URL, CAREER_PAGE_URL])
  assert.deepEqual(jobs, [])
})

test('fails closed when the official ERAM homepage signal changes', async () => {
  await assert.rejects(
    createEramScraper().run({
      fetchText: async (url) => {
        if (url === HOMEPAGE_URL) {
          return '<html><head><title>Placeholder</title></head><body>No careers link</body></html>'
        }

        return careerPageHtml
      },
    }),
    /ERAM homepage no longer matches the verified official careers surface/i,
  )
})

test('fails closed when the ERAM application-only career page shape changes', async () => {
  await assert.rejects(
    createEramScraper().run({
      fetchText: async (url) => {
        if (url === HOMEPAGE_URL) return homepageHtml
        if (url === CAREER_PAGE_URL) return '<html><body><h1>Open Positions</h1></body></html>'

        throw new Error(`Unexpected URL: ${url}`)
      },
    }),
    /ERAM careers page no longer exposes the expected no-openings page shape/i,
  )
})

const currentHomepage = `
  <html><head><title>ERAM Holdings | Diversified Group, Saudi Arabia, GCC &amp; India</title>
  <link rel="canonical" href="https://www.eramholdings.com"></head>
  <body><nav><a href="/careers">Careers</a></nav></body></html>
`
const currentCareers = `
  <html><head><title>Careers | ERAM Holdings</title>
  <link rel="canonical" href="https://www.eramholdings.com/careers"></head><body>
  <section id="openings">
    <span>Open roles</span>
    <h2>Job openings</h2>
    <p>Current vacancies across ERAM Holdings and our operating companies.</p>
    <div role="status">
      <p>No posts available</p>
      <p>Please visit this section later. In the meantime, you can send your CV and we will keep you in mind for roles that match.</p>
      <a href="#apply">Send your CV</a>
    </div>
  </section>
  <section id="apply"><form><input type="file" name="cv"></form></section>
  </body></html>
`
const currentReads = [HOMEPAGE_URL, CURRENT_HOMEPAGE_URL, CURRENT_CAREER_PAGE_URL,
  CURRENT_HOMEPAGE_URL, CURRENT_CAREER_PAGE_URL]

const currentFetch = (seen, { closingCareers = currentCareers, redirect = CURRENT_HOMEPAGE_URL } = {}) =>
  async (url, init) => {
    assert.equal(url, currentReads[seen.length])
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    seen.push(url)

    const html = url === CURRENT_HOMEPAGE_URL ? currentHomepage
      : seen.length === 3 ? currentCareers : closingCareers
    const response = url === HOMEPAGE_URL
      ? new Response(null, { status: 308, headers: { location: redirect } })
      : new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }

test('ERAM verifies the configured openings section when both snapshots explicitly report no posts', async () => {
  const seen = []
  const jobs = await createEramScraper().run({ fetchImpl: currentFetch(seen) })
  const evidence = readInventoryEvidence(jobs)
  assert.deepEqual(seen, currentReads)
  assert.deepEqual(jobs, [])
  assert.equal(evidence.status, 'verified-empty')
  assert.equal(evidence.surface, CURRENT_CAREER_PAGE_URL)
  assert.equal(evidence.reportedTotal, 0)
  assert.equal(evidence.pagesFetched, 2)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('ERAM withholds empty evidence if the closing openings section gains a role', async () => {
  const seen = []
  const closingCareers = currentCareers.replace(
    '    <div role="status">', '    <a href="/careers/engineer">Engineer</a><div role="status">',
  )
  await assert.rejects(
    createEramScraper().run({ fetchImpl: currentFetch(seen, { closingCareers }) }),
    /closing careers page did not confirm an empty configured openings section/,
  )
  assert.deepEqual(seen, currentReads)
})

test('ERAM does not follow a different redirect from the configured homepage', async () => {
  const seen = []
  await assert.rejects(
    createEramScraper().run({ fetchImpl: currentFetch(seen, { redirect: 'https://example.org/' }) }),
    /did not confirm the configured corporate redirect/,
  )
  assert.deepEqual(seen, [HOMEPAGE_URL])
})
