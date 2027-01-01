import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../providers/index.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const clock = () => '2026-12-30T00:00:00.000Z'
const receipt = (url, body, type = 'text/html') => Object.defineProperty(new Response(body, { headers: { 'content-type': type } }), 'url', { value: url })
const redcliffePage = 'https://redcliffelabs.com/career'
const redcliffeClient = '/_next/static/chunks/pages/career-fa1ce.js'
const redcliffeRecord = {
  id: 1054, headline: 'Process Trainer', company_name: 'Redcliffe Labs', location: 'Gurugram', no_of_vacancy: 1,
  created_at: '2025-12-10T16:49:02.252587+05:30', updated_at: '2026-12-10T16:49:02.252587+05:30',
  job_description: 'Create training plans and lead workshops for operations staff.', job_responsibility: 'Maintain training schedules.',
}
const displayedClient = `()=>{L(e?.data?.getJobList);g?.results?.map(e=>[{children:"Apply For This Job"},
  {children:"Posted on: "},{children:l()(e.created_at).format("Do MMM  YYYY")}])}`

function redcliffeReplay({ client = displayedClient, closingRows = [redcliffeRecord] } = {}) {
  let pages = 0
  return { now: clock, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    if (url === new URL(redcliffeClient, redcliffePage).href) return receipt(url, client, 'application/javascript')
    assert.equal(url, redcliffePage)
    const results = pages++ === 0 ? [redcliffeRecord] : closingRows
    const getJobList = { count: results.length, page_size: 20, links: { next: null, previous: null }, results }
    const model = { page: '/career', props: { pageProps: { data: { getJobList } } } }
    return receipt(url, `<h2>Opportunities @ Redcliffe</h2><h2>Current Job Openings</h2>
      <script type="application/json" id="__NEXT_DATA__">${JSON.stringify(model)}</script><script src="${redcliffeClient}"></script>`)
  } }
}

test('registered Redcliffe preserves the posting day shown by its deployed careers client', async () => {
  const scraper = buildScrapers().find(item => item.name === 'redcliffelabs')
  const jobs = await scraper.run(redcliffeReplay())
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].postingDate, '2025-12-10T00:00:00.000Z')
  assert.equal(jobs[0].nativePostingDate, redcliffeRecord.created_at)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].sourceListingComplete, true)
  assert.match(jobs[0].jobDescription, /Create training plans/)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Redcliffe rejects an altered display date field or a drifting source roster', async () => {
  const scraper = buildScrapers().find(item => item.name === 'redcliffelabs')
  await assert.rejects(scraper.run(redcliffeReplay({ client: displayedClient.replace('created_at', 'updated_at') })), /posting date contract changed|publication date contract changed/)
  await assert.rejects(scraper.run(redcliffeReplay({ closingRows: [] })), /list or deployed client changed/)
})

const slangHome = 'https://www.slanglabs.in/'

test('registered Slang Labs never treats the English-learning company widget as its own roster', async () => {
  const scraper = buildScrapers().find(item => item.name === 'slanglabs')
  const requests = []
  const jobs = await scraper.run({ fetchImpl: async (url, options) => {
    requests.push(url)
    assert.equal(options.credentials, 'omit')
    return receipt(url, '<title>Careers at Slang | Join Our Team</title><a href="https://slangapp.com/careers">Careers</a>')
  } })
  assert.deepEqual(requests, [slangHome])
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).firstParty, false)
})

test('Slang Labs retains a publisher-declared careers link without inferring an empty roster', async () => {
  const scraper = buildScrapers().find(item => item.name === 'slanglabs')
  const jobs = await scraper.run({ fetchImpl: async url => {
    assert.equal(url, slangHome)
    return receipt(url, '<title>Slang Labs | Voice Assistants</title><a href="/careers">Careers</a>')
  } })
  assert.deepEqual(jobs, [])
  assert.deepEqual(jobs.nativeCollectionEvidence.publishedCareerLinks, [slangHome + 'careers'])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.firstParty, true)
  assert.equal(evidence.indiaFacetCount, null)
})
