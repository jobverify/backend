import assert from 'node:assert/strict'
import test from 'node:test'

const VERIFIED_CAREERS_HTML = `
<!doctype html>
<html lang="en">
  <head>
    <title>Lloyds Technology Centre | Careers</title>
  </head>
  <body>
    <h1>Careers at Lloyds Technology Centre</h1>
    <p>We're Lloyds Technology Centre*, a tech and data company located in Hyderabad, India.</p>
    <a href="https://lbg.wd3.myworkdayjobs.com/Lloyds_Technology_Centre">Search and apply</a>
    <a href="https://lbg.wd3.myworkdayjobs.com/Lloyds_Technology_Centre">Search and apply for jobs</a>
  </body>
</html>
`

const WORKDAY_BOARD_HTML = `
<!doctype html>
<html lang="en">
  <head>
    <link rel="canonical" href="https://lbg.wd3.myworkdayjobs.com/Lloyds_Technology_Centre" />
    <meta property="og:url" content="https://lbg.wd3.myworkdayjobs.com/Lloyds_Technology_Centre">
  </head>
  <script>tenant: "lbg", siteId: "Lloyds_Technology_Centre"</script>
</html>
`

const loadModule = async () => {
  try {
    return await import('../../scraper/lloydstechnologycentre/script.js')
  } catch {
    assert.fail('Expected Lloyds Technology Centre scraper module at ../../scraper/lloydstechnologycentre/script.js')
  }
}

test('Lloyds Technology Centre helpers stay pinned to the verified careers page, recovered Workday shell, and jobs API', async () => {
  const lloyds = await loadModule()

  assert.equal(lloyds.SOURCE, 'lloydstechnologycentre')
  assert.equal(lloyds.COMPANY, 'Lloyds Technology Centre')
  assert.equal(lloyds.CAREERS_URL, 'https://lloydstechnologycentre.com/')
  assert.equal(
    lloyds.WORKDAY_BOARD_URL,
    'https://lbg.wd3.myworkdayjobs.com/Lloyds_Technology_Centre',
  )
  assert.equal(
    lloyds.JOBS_API_URL,
    'https://lbg.wd3.myworkdayjobs.com/wday/cxs/lbg/Lloyds_Technology_Centre/jobs',
  )
  assert.equal(lloyds.hasOfficialCareersSignal(VERIFIED_CAREERS_HTML), true)
  assert.equal(
    lloyds.extractVerifiedWorkdayBoardUrl(VERIFIED_CAREERS_HTML),
    lloyds.WORKDAY_BOARD_URL,
  )
  assert.equal(lloyds.hasOfficialWorkdayBoardSignal(WORKDAY_BOARD_HTML), true)
  assert.deepEqual(lloyds.buildJobsApiRequest(20, 10), {
    appliedFacets: {},
    limit: 10,
    offset: 20,
    searchText: '',
  })
})

test('Lloyds Technology Centre rejects legacy listing-only authority instead of inventing India, criteria or apply URLs', async () => {
  const lloyds = await loadModule()
  const requestedUrls = []
  let listingRequests = 0
  await assert.rejects(lloyds.createLloydsTechnologyCentreScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      if (url === lloyds.CAREERS_URL) return VERIFIED_CAREERS_HTML
      if (url === lloyds.WORKDAY_BOARD_URL) return WORKDAY_BOARD_HTML
      throw new Error('Unexpected native read: ' + url)
    },
    fetchJson: async () => { listingRequests++; throw new Error('Unreviewed listing request') },
  }), /current native contract/i)
  assert.deepEqual(requestedUrls, [lloyds.CAREERS_URL, lloyds.WORKDAY_BOARD_URL])
  assert.equal(listingRequests, 0)
})

test('Lloyds Technology Centre fails closed when its careers handoff or Workday board identity drifts', async () => {
  const lloyds = await loadModule()

  await assert.rejects(
    lloyds.createLloydsTechnologyCentreScraper().run({
      fetchText: async () => '<html><body><h1>Unexpected</h1></body></html>',
    }),
    /verified Lloyds Technology Centre careers page/i,
  )

  await assert.rejects(
    lloyds.createLloydsTechnologyCentreScraper().run({
      fetchText: async (url) => {
        if (url === lloyds.CAREERS_URL) return VERIFIED_CAREERS_HTML
        return '<html><body>Unexpected board</body></html>'
      },
    }),
    /verified Workday board/i,
  )
})
