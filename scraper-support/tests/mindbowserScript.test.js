import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const directBoardUrl =
  'https://career.hrone.cloud/career-portal?appId=D4IM8Pter1tGpvCi9qWp3h0li63WVYC-4Cbl_BKzuTL2vSHSOUvAJ4TORFt2EHbhhfmB9gSFEb8yxNeD80N5uO44aEac23GQDGWsG3B0ja3vDYvD5hSh4A9ODQxbmKVE&dc=mindbowser&rqt=UVozgs-AUV1ILPLBxDlf7A&cc=RmRTOEP811ZQ7X23qWFemnOjjDO74eWSy-tIBe7xALk'

const officialCareersHtml = `
<!doctype html>
<html lang="en">
  <head>
    <title>Careers - Mindbowser</title>
  </head>
  <body>
    <main>
      <h2>Current Openings</h2>
      <p>Ready to reignite your career in an inclusive and supportive environment? Explore opportunities and apply today!</p>
      <p>Send your CVs/Portfolio at ta@mindbowser.com</p>
      <a href="https://hr-1.in/829c17">Current Openings</a>
      <a href="https://hr-1.in/829c17">Apply Now</a>
      <a href="/careers/">Careers</a>
      <a href="/careers/">Apply Now</a>
    </main>
  </body>
</html>
`

const opaqueHrOneShellHtml = `
<!doctype html>
<html lang="en">
  <head>
    <base href="/">
    <script src="runtime.240d3da4db6a643e.js"></script>
    <script src="polyfills.901bc6604034dbf7.js"></script>
    <script src="scripts.fe458ead96b0e413.js"></script>
    <script src="main.5ee26396bff13996.js"></script>
  </head>
  <body>
    <app-root></app-root>
  </body>
</html>
`

const renderedCards = [
  {
    title: 'Senior Business Analyst - US Healthcare Domain (4-7 Years)',
    requisitionId: 'JO00115',
    applyUrl:
      'https://career.hrone.cloud/apply-job?appId=D4IM8Pter1tGpvCi9qWp3h0li63WVYC-4Cbl_BKzuTL2vSHSOUvAJ4TORFt2EHbhhfmB9gSFEb8yxNeD80N5uO44aEac23GQDGWsG3B0ja3vDYvD5hSh4A9ODQxbmKVE&dc=mindbowser&rqt=UVozgs-AUV1ILPLBxDlf7A&cc=RmRTOEP811ZQ7X23qWFemnOjjDO74eWSy-tIBe7xALk&pid=job-115',
  },
  {
    title: 'Associate Business Consultant',
    requisitionId: 'JO00088',
    applyUrl: null,
  },
]

const loadMindbowserModule = async () => {
  try {
    return await import('../../scraper/mindbowser/script.js')
  } catch {
    assert.fail('Expected Mindbowser scraper module at ../../scraper/mindbowser/script.js')
  }
}

test('Mindbowser helpers retain the historical careers handoff and opaque HROne shell fixture contract', async () => {
  const mindbowser = await loadMindbowserModule()

  assert.equal(mindbowser.SOURCE, 'mindbowser')
  assert.equal(mindbowser.COMPANY, 'Mindbowser')
  assert.equal(mindbowser.CAREERS_URL, 'https://www.mindbowser.com/careers/')
  assert.equal(mindbowser.HRONE_SHORT_URL, 'https://hr-1.in/829c17')
  assert.equal(mindbowser.VERIFIED_DIRECT_BOARD_URL, directBoardUrl)
  assert.equal(mindbowser.hasOfficialCareersSignal(officialCareersHtml), true)
  assert.equal(mindbowser.extractVacanciesBoardUrl(officialCareersHtml), mindbowser.HRONE_SHORT_URL)
  assert.equal(mindbowser.isTrustedBoardPageUrl(directBoardUrl), true)
  assert.equal(mindbowser.hasOpaqueHrOneShellSignal(opaqueHrOneShellHtml), true)
  assert.equal(
    mindbowser.toTrustedApplyUrl(
      'https://career.hrone.cloud/apply-job?appId=D4IM8Pter1tGpvCi9qWp3h0li63WVYC-4Cbl_BKzuTL2vSHSOUvAJ4TORFt2EHbhhfmB9gSFEb8yxNeD80N5uO44aEac23GQDGWsG3B0ja3vDYvD5hSh4A9ODQxbmKVE&dc=mindbowser&rqt=UVozgs-AUV1ILPLBxDlf7A&cc=RmRTOEP811ZQ7X23qWFemnOjjDO74eWSy-tIBe7xALk&pid=job-115',
    ),
    'https://career.hrone.cloud/apply-job?appId=D4IM8Pter1tGpvCi9qWp3h0li63WVYC-4Cbl_BKzuTL2vSHSOUvAJ4TORFt2EHbhhfmB9gSFEb8yxNeD80N5uO44aEac23GQDGWsG3B0ja3vDYvD5hSh4A9ODQxbmKVE&dc=mindbowser&rqt=UVozgs-AUV1ILPLBxDlf7A&cc=RmRTOEP811ZQ7X23qWFemnOjjDO74eWSy-tIBe7xALk&pid=job-115',
  )
  assert.equal(mindbowser.toTrustedApplyUrl('https://example.com/apply'), null)

  assert.deepEqual(mindbowser.extractMindbowserJobs(renderedCards, { boardUrl: directBoardUrl }), [
    {
      title: 'Senior Business Analyst - US Healthcare Domain (4-7 Years)',
      company: 'Mindbowser',
      department: null,
      location: null,
      city: null,
      country: 'India',
      jobId: 'JO00115',
      requisitionId: 'JO00115',
      sourceUrl:
        'https://career.hrone.cloud/apply-job?appId=D4IM8Pter1tGpvCi9qWp3h0li63WVYC-4Cbl_BKzuTL2vSHSOUvAJ4TORFt2EHbhhfmB9gSFEb8yxNeD80N5uO44aEac23GQDGWsG3B0ja3vDYvD5hSh4A9ODQxbmKVE&dc=mindbowser&rqt=UVozgs-AUV1ILPLBxDlf7A&cc=RmRTOEP811ZQ7X23qWFemnOjjDO74eWSy-tIBe7xALk&pid=job-115',
      applyUrl:
        'https://career.hrone.cloud/apply-job?appId=D4IM8Pter1tGpvCi9qWp3h0li63WVYC-4Cbl_BKzuTL2vSHSOUvAJ4TORFt2EHbhhfmB9gSFEb8yxNeD80N5uO44aEac23GQDGWsG3B0ja3vDYvD5hSh4A9ODQxbmKVE&dc=mindbowser&rqt=UVozgs-AUV1ILPLBxDlf7A&cc=RmRTOEP811ZQ7X23qWFemnOjjDO74eWSy-tIBe7xALk&pid=job-115',
      employmentType: null,
      experienceRequired: '4-7 Years',
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: null,
    },
    {
      title: 'Associate Business Consultant',
      company: 'Mindbowser',
      department: null,
      location: null,
      city: null,
      country: 'India',
      jobId: 'JO00088',
      requisitionId: 'JO00088',
      sourceUrl: directBoardUrl,
      applyUrl: directBoardUrl,
      employmentType: null,
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: null,
    },
  ])
})

test('the current Mindbowser path records the public HROne redirect without opening its body or destination', async () => {
  const current = await import('../../scraper/mindbowser/currentHandoff20261229.js')
  const script = await import('../../scraper/mindbowser/script.js')
  const { CAREERS_URL, HRONE_SHORT_URL, HRONE_PORTAL_PATH } = current
  const calls = []
  let opened = 0
  let cancelled = 0
  const fixture = `<html><head><title>Careers - Healthcare Solutions | Mindbowser</title>
    <link rel="canonical" href="${CAREERS_URL}"><meta property="og:url" content="${CAREERS_URL}"></head><body>
    <a href="${HRONE_SHORT_URL}">Current Openings ↗</a><a href="mailto:ta@mindbowser.com">Talent Acquisition</a>
    <script>const marker='/cdn-cgi/challenge-platform/scripts/jsd/main.js';</script></body></html>`
  const jobs = await script.run({ async fetchImpl(url, init) {
    calls.push(url)
    assert.deepEqual([init.method, init.redirect, init.credentials, init.body], ['GET', 'manual', 'omit', undefined])
    if (url === CAREERS_URL) {
      return Object.defineProperty(new Response(fixture, { headers: { 'content-type': 'text/html' } }), 'url', { value: url })
    }
    assert.equal(url, HRONE_SHORT_URL)
    return { status: 302, url, headers: new Headers({ location: `${HRONE_PORTAL_PATH}?appId=fixture-app&dc=mindbowser&rqt=fixture-request&cc=fixture-context` }), body: {
      getReader() { opened++; throw Error('Routing response opened') },
      cancel() { cancelled++ },
    } }
  } })
  assert.deepEqual(calls, [CAREERS_URL, HRONE_SHORT_URL])
  assert.deepEqual([opened, cancelled], [0, 1])
  assert.equal(jobs.length, 0)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.receipts[1].status, 302)
  assert.equal(audit.receipts[1].bodyComplete, false)
  assert.deepEqual(audit.handoff, { portal: HRONE_PORTAL_PATH, namedTenant: 'mindbowser', queryParameterNames: ['appId', 'cc', 'dc', 'rqt'], destinationRequestSent: false })
  assert(!JSON.stringify(audit).includes('fixture-request'))
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.lifecycleCleanupAllowed, false)
})

test('Mindbowser historical replay validates the passed opaque shell fixture', async () => {
  const mindbowser = await loadMindbowserModule()
  const requestedUrls = []

  const jobs = await mindbowser.createMindbowserScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === mindbowser.CAREERS_URL) return officialCareersHtml
      if (url === mindbowser.VERIFIED_DIRECT_BOARD_URL) return opaqueHrOneShellHtml
      throw new Error(`Unexpected fetchText URL: ${url}`)
    },
  })

  assert.deepEqual(requestedUrls, [
    mindbowser.CAREERS_URL,
    mindbowser.VERIFIED_DIRECT_BOARD_URL,
  ])
  assert.deepEqual(jobs, [])
})

test('Mindbowser run can still normalize injected trusted HROne cards without launching a browser', async () => {
  const mindbowser = await loadMindbowserModule()
  const events = []

  const jobs = await mindbowser.createMindbowserScraper({
    maxJobs: 1,
    now: () => '2026-08-08T20:15:00.000Z',
  }).run({
    fetchText: async (url) => {
      events.push(`text:${url}`)
      return officialCareersHtml
    },
    fetchBoardCards: async (url) => {
      events.push(`cards:${url}`)
      return renderedCards
    },
  })

  assert.deepEqual(events, [
    `text:${mindbowser.CAREERS_URL}`,
    `cards:${mindbowser.VERIFIED_DIRECT_BOARD_URL}`,
  ])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].company, 'Mindbowser')
  assert.equal(jobs[0].source, 'mindbowser')
  assert.equal(
    jobs[0].link,
    'https://career.hrone.cloud/apply-job?appId=D4IM8Pter1tGpvCi9qWp3h0li63WVYC-4Cbl_BKzuTL2vSHSOUvAJ4TORFt2EHbhhfmB9gSFEb8yxNeD80N5uO44aEac23GQDGWsG3B0ja3vDYvD5hSh4A9ODQxbmKVE&dc=mindbowser&rqt=UVozgs-AUV1ILPLBxDlf7A&cc=RmRTOEP811ZQ7X23qWFemnOjjDO74eWSy-tIBe7xALk&pid=job-115',
  )
  assert.equal(jobs[0].scrapedAt, '2026-08-08T20:15:00.000Z')
})

test('Mindbowser readRenderedHrOneCards swallows late popup timeouts after a click failure', async () => {
  const mindbowser = await loadMindbowserModule()
  let unhandledReason = null
  const onUnhandledRejection = (reason) => {
    unhandledReason = reason
  }
  const popupTimeoutError = new Error('Timed out after waiting 5000ms')
  popupTimeoutError.name = 'TimeoutError'

  process.once('unhandledRejection', onUnhandledRejection)

  try {
    const page = {
      async waitForFunction() {},
      async $$eval(selector) {
        if (selector === mindbowser.HRONE_CARD_SELECTOR) {
          return renderedCards.map(({ applyUrl, ...card }) => card)
        }
        throw new Error(`Unexpected selector: ${selector}`)
      },
      async $$(selector) {
        assert.equal(selector, `${mindbowser.HRONE_CARD_SELECTOR} .cls-apply-btn`)
        return [{
          async click() {
            throw new Error('Popup click failed')
          },
        }]
      },
      async bringToFront() {},
      browser() {
        return {
          targets: () => [],
          waitForTarget: async () => new Promise((_, reject) => {
            setTimeout(() => reject(popupTimeoutError), 0)
          }),
        }
      },
      target() {
        return { id: 'main-target' }
      },
    }

    const cards = await mindbowser.readRenderedHrOneCards(page)
    assert.deepEqual(cards, renderedCards.map(({ title, requisitionId }) => ({
      title,
      requisitionId,
      applyUrl: null,
    })))
    await new Promise((resolve) => setTimeout(resolve, 25))
    assert.equal(unhandledReason, null)
  } finally {
    process.removeListener('unhandledRejection', onUnhandledRejection)
  }
})

test('Mindbowser fails closed when the careers page drifts, the HROne handoff changes, or the opaque shell disappears', async () => {
  const mindbowser = await loadMindbowserModule()

  await assert.rejects(
    mindbowser.createMindbowserScraper().run({
      fetchText: async () => '<html><body><h1>Unexpected</h1></body></html>',
    }),
    /verified official careers surface/i,
  )

  await assert.rejects(
    mindbowser.createMindbowserScraper().run({
      fetchText: async () => officialCareersHtml.replaceAll('https://hr-1.in/829c17', 'https://example.com/jobs'),
    }),
    /verified public hrone vacancies surface/i,
  )

  await assert.rejects(
    mindbowser.createMindbowserScraper().run({
      fetchText: async (url) => {
        if (url === mindbowser.CAREERS_URL) return officialCareersHtml
        return '<html><body><main>Unexpected board output</main></body></html>'
      },
    }),
    /opaque public shell/i,
  )
})
