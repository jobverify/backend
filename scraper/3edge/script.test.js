import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CAREER_PAGE_URL,
  create3EdgeScraper,
  hasCareersSignal,
  hasOfficialSiteSignal,
  isMissingCareerRoute,
} from './script.js'

const homepageHtml = `
  <html>
    <head>
      <title>3Edge Institute: Software Training in Chennai</title>
      <script type="application/ld+json">{
        "@type":"EducationalOrganization", "name":"3Edge Solutions", "url":"https://www.3edge.in",
        "address":{"addressLocality":"Chennai", "addressCountry":"IN"}
      }</script>
    </head>
    <body>
      <h1>3Edge Solutions</h1>
      <p>Training and career preparation for students.</p>
    </body>
  </html>
`

const notFoundHtml = `
  <html>
    <head>
      <title>404 Not Found</title>
    </head>
    <body>
      <h1>Not Found</h1>
    </body>
  </html>
`

test('site signal helpers detect the official homepage and missing career routes', () => {
  assert.equal(hasOfficialSiteSignal(homepageHtml), true)
  assert.equal(hasOfficialSiteSignal(homepageHtml.replace('www.3edge.in', '3edge.com')), false)
  assert.equal(hasCareersSignal(homepageHtml), false)
  assert.equal(isMissingCareerRoute(notFoundHtml), true)
})

test('legacy homepage discovery returns no projected jobs without reading guessed career routes', async () => {
  const requestedUrls = []
  const jobs = await create3EdgeScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)

      if (url === CAREER_PAGE_URL) return homepageHtml
      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [CAREER_PAGE_URL])
  assert.deepEqual(jobs, [])
})
