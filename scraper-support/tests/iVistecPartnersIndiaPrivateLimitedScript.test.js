import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const homepageHtml = `
<!doctype html>
<html lang="en">
  <body>
    <nav>
      <a href="/Index.html">Home</a>
      <a href="/Solutions.html">Solutions</a>
      <a href="/About.html">About</a>
      <a href="/Contact-Us.html">Contact Us</a>
    </nav>
    <h1>Transforming Healthcare with AI-Powered Solutions</h1>
    <p>Bringing automation, efficiency, and patient-centered care across the healthcare continuum.</p>
    <p>Operations Team</p>
  </body>
</html>
`

const aboutHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>About Vistec Partners</h1>
    <p>At Vistec Partners, we are reimagining the future of healthcare.</p>
    <p>Schedule a Consultation</p>
  </body>
</html>
`

const contactHtml = `
<!doctype html>
<html lang="en">
  <body>
    <h1>Contact Us</h1>
    <p>Vistec Partners</p>
    <p>Noida, India</p>
    <p>contact@vistecpartners.com</p>
    <nav>
      <a href="/Solutions.html">Solutions</a>
      <a href="/About.html">About</a>
      <a href="/Contact-Us.html">Contact Us</a>
    </nav>
  </body>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/ivistecpartnersindiaprivatelimited/script.js')
  } catch {
    assert.fail(
      'Expected iVistec Partners India Private Limited scraper module at ../../scraper/ivistecpartnersindiaprivatelimited/script.js',
    )
  }
}

test('iVistec Partners India Private Limited keeps the verified no-careers sentinel checks pinned', async () => {
  const ivistec = await loadModule()

  assert.equal(ivistec.HOMEPAGE_URL, 'https://vistecpartners.com/Index.html')
  assert.equal(ivistec.ABOUT_URL, 'https://vistecpartners.com/About.html')
  assert.equal(ivistec.CONTACT_URL, 'https://vistecpartners.com/Contact-Us.html')
  assert.equal(ivistec.hasOfficialHomepageSignal(homepageHtml), true)
  assert.equal(ivistec.hasOfficialAboutSignal(aboutHtml), true)
  assert.equal(ivistec.hasOfficialContactSignal(contactHtml), true)
  assert.equal(ivistec.hasNoPublicCareersSignal(homepageHtml), true)
  assert.equal(ivistec.hasNoPublicCareersSignal(contactHtml), true)
})

test('iVistec Partners India Private Limited run stays fail-closed while the official site exposes no careers surface', async () => {
  const ivistec = await loadModule()
  const requestedUrls = []

  const jobs = await ivistec.createIvistecPartnersIndiaPrivateLimitedScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === ivistec.HOMEPAGE_URL) return homepageHtml
      if (url === ivistec.ABOUT_URL) return aboutHtml
      if (url === ivistec.CONTACT_URL) return contactHtml
      throw new Error(`Unexpected iVistec URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [ivistec.HOMEPAGE_URL, ivistec.ABOUT_URL, ivistec.CONTACT_URL])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('iVistec Partners India Private Limited fails closed when a public careers route appears', async () => {
  const ivistec = await loadModule()

  await assert.rejects(
    ivistec.createIvistecPartnersIndiaPrivateLimitedScraper().run({
      fetchText: async (url) => {
        if (url === ivistec.HOMEPAGE_URL) {
          return homepageHtml.replace(
            '</nav>',
            '<a href="/Careers.html">Careers</a></nav>',
          )
        }
        if (url === ivistec.ABOUT_URL) return aboutHtml
        return contactHtml
      },
    }),
    /public careers surface/i,
  )
})

test('iVistec scopes the exact current Noida contact card to the Vistec Partners brand', async () => {
  const ivistec = await loadModule()
  const page = (title, heading, content = '') => `<title>${title}</title><h1>${heading}</h1>
    <nav><a href="/Index.html">Home</a><a href="/About.html">About</a><a href="/Contact-Us.html">Contact Us</a></nav>${content}`
  const home = page('Vistec Partners | AI-Powered Revenue Cycle &amp; Care Management',
    'A Smarter Revenue Cycle Strategy for Your Practice Vistec Partners')
  const about = page('About | Vistec Partners', 'About Vistec Partners', '<template><a href="/jobs">Jobs</a></template>')
  const contact = page('Contact Us | Vistec Partners', 'Contact Us',
    '<div class="office"><h3>Vistec Partners</h3><address>A-43, Ground Floor<br>Sector-63, NOIDA<br>UP 201301</address></div>')
  const pages = new Map([[ivistec.HOMEPAGE_URL, home], [ivistec.ABOUT_URL, about], [ivistec.CONTACT_URL, contact]])
  const jobs = await ivistec.run({ fetchText: async url => {
    assert.ok(pages.has(url))
    return pages.get(url)
  } })
  assert.equal(jobs.nativeCollectionEvidence.brandOfficeLocation, 'Noida, India')
  assert.equal(jobs.nativeCollectionEvidence.legalEmployerVerified, false)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(ivistec.hasOfficialContactSignal(contact.replace('<h3>Vistec Partners</h3>', '<h3>Other Employer</h3>')), false)
})

test('iVistec cancels a header-declared challenge before reading the body or following navigation', async () => {
  const ivistec = await loadModule()
  const requests = []
  let pulls = 0
  let canceled = false
  await assert.rejects(ivistec.run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    const body = new ReadableStream({
      pull() { pulls += 1 },
      cancel() { canceled = true },
    }, { highWaterMark: 0 })
    return Object.defineProperty(new Response(body, { status: 200, headers: { 'cf-mitigated': 'challenge' } }),
      'url', { value: url })
  } }), { failureKind: 'blocked_or_access_denied', abortRetries: true, status: 200, requestedUrl: ivistec.HOMEPAGE_URL })
  assert.deepEqual(requests, [ivistec.HOMEPAGE_URL])
  assert.equal(pulls, 0)
  assert.equal(canceled, true)
})
