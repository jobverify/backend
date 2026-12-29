import assert from 'node:assert/strict'
import test from 'node:test'

import { createMayacardioScraper, HOMEPAGE_URL, NO_PUBLIC_CAREERS_ROUTE_URLS } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const marketingPage = `<!DOCTYPE html><html><head>
  <title>MayaCardio</title><meta name="author" content="MajaHealth">
  <link rel="canonical" href="https://mayacardio.com/">
  </head><body><nav class="s-header__nav-wrap">
  <a href="#hero">Home</a><a href="#about">About</a>
  <a href="#services">Solutions</a><a href="/blog">Blog</a>
  </nav><a href="mailto:buildwithus@mayacardio.io">Get In Touch</a>
  <footer><p>Proudly operating from New Jersey and New Delhi!!</p><span>MajaHealth</span></footer>
  </body></html>`

const oldHomepage = 'MayaCardio MajaHealth AI-Powered Cardiovascular Monitoring Empowering Health & Well Being. '
  + 'beats@majahealth.io New Jersey and New Delhi'

const capture = ({ html = marketingPage, status = 200, responseUrl = HOMEPAGE_URL } = {}) => {
  const seen = []
  return {
    seen,
    fetchPage: async url => {
      seen.push(url)
      return { html, status, url: responseUrl }
    },
  }
}

test('MayaCardio records the current marketing site as a coverage gap after one page', async () => {
  const { seen, fetchPage } = capture()
  const jobs = await createMayacardioScraper().run({ fetchPage })
  assert.deepEqual(seen, [HOMEPAGE_URL])
  assert.equal(jobs.length, 0)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
})

test('MayaCardio rejects a new active careers link on the redesigned homepage', async () => {
  const { seen, fetchPage } = capture({ html: marketingPage.replace('</nav>', '</nav><a href="/careers">Careers</a>') })
  await assert.rejects(createMayacardioScraper().run({ fetchPage }), /expose a public jobs surface/)
  assert.deepEqual(seen, [HOMEPAGE_URL])
})

test('MayaCardio rejects a different canonical, even with the reviewed active navigation', async () => {
  const { seen, fetchPage } = capture({ html: marketingPage.replace(HOMEPAGE_URL, 'https://other.example/') })
  await assert.rejects(createMayacardioScraper().run({ fetchPage }), /verified official homepage/)
  assert.deepEqual(seen, [HOMEPAGE_URL])
})

test('MayaCardio reports an access denial after one read', async () => {
  const { seen, fetchPage } = capture({ status: 403 })
  await assert.rejects(createMayacardioScraper().run({ fetchPage }), {
    failureKind: 'blocked_or_access_denied', abortRetries: true,
  })
  assert.deepEqual(seen, [HOMEPAGE_URL])
})

test('MayaCardio preserves the verified legacy response contract', async () => {
  const { seen, fetchPage } = capture({ html: oldHomepage })
  const jobs = await createMayacardioScraper().run({ fetchPage })
  assert.deepEqual(seen, [HOMEPAGE_URL, ...NO_PUBLIC_CAREERS_ROUTE_URLS])
  assert.deepEqual(jobs, [])
})
