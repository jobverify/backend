import assert from 'node:assert/strict'
import test from 'node:test'
import { HOONARTEK_CATALOG as provider } from '../../scraper/hoonartek/catalog.js'
import { run } from '../../scraper/hoonartek/script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'

const { companyCareerPage: careers, officialJobsApiUrl: embedded, publicJobBoardUrl: board, publicJobDetailBaseUrl: roleBase } = provider
const origin = new URL(board).origin
const assetPath = '/careers/_next/static/chunks/6893-abc123.js'
const org = { id: 262, name: 'Hoonartek', subdomain: 'hoonartek', career_page_subdomain: 'hoonartek', domain: 'sensehq.com' }
const activeScript = 'jQuery.getJSON("' + embedded + '",function(data){jQuery.each(data.content,function(e,v){jQuery(".job_listings").html(v.link)})})'
const publisher = '<title>Join Hoonartek | Careers</title><link rel="canonical" href="' + careers + '">'
  + '<section id="current_openings"><h2>Open Roles at Hoonartek</h2></section><script>' + activeScript + '</script>'
const pagination = [
  'department:N="",location:L="",page:D=0,pageSize:O=10,sortBy:B="",orderBy:J="ASC",minExp:H=0,maxExp:V=100,jobType:X="",workplaceType:G=""',
  'F.push({pathname:"/jobs",query:n})', 'changePage:e=>{et({page:e})}', '"/jobs/").concat(r)',
].join('\n')

const posting = (id, location, country = 'India') => ({ id, organization_id: 262, title: 'Data Engineer ' + id, code: 'HT' + id,
  job_status: 'OPEN', location, office: { city: 'Pune', country, state: 'Maharashtra' }, updated_on: 1798025888726,
  experience_start: 1, experience_end: 3,
})
const rows = [posting(10, 'Pune'), posting(11, 'Mumbai'), posting(12, 'US'), posting(13, 'Remote', 'Remote')]
const nextHtml = (page, props) => '<script id="__NEXT_DATA__" type="application/json">'
  + JSON.stringify({ page, query: {}, assetPrefix: '/careers', props: { pageProps: { ...props, organization: org } } }) + '</script>'
const boardHtml = records => nextHtml('/', { jobsData: { rows: records, count: records.length } })
  + '<script src="' + assetPath + '"></script>'
const roleHtml = (row, description = '<p>Build and maintain data pipelines and validate the delivered datasets.</p>') =>
  nextHtml('/job', { job: { ...row, office: { ...row.office, id: row.id + 100 }, is_active: true,
    is_published: true, is_deleted: false, description_external: description } })
  + '<a href="' + board + '">View All Jobs</a>'
const packet = (url, body, type = 'text/html', status = 200) => ({ url, body, type, status })
const embeddedPage = packet(embedded, JSON.stringify({ total: 4, content: rows.map(row => ({ ...row, link: roleBase + row.id })) }), 'application/json')
const open = [packet(careers, publisher), embeddedPage, packet(roleBase + '10', roleHtml(rows[0])),
  packet(board, boardHtml(rows)), packet(origin + assetPath, pagination, 'application/javascript')]
const details = [packet(roleBase + '11', roleHtml(rows[1], '')), packet(roleBase + '12', roleHtml(rows[2]))]

function closedWorld(receipts) {
  let reads = 0
  return {
    async fetchImpl(url, options) {
      const receipt = receipts[reads++]
      assert.equal(url, receipt?.url)
      assert.equal(options.method, 'GET')
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      assert.equal(options.body, undefined)
      const response = new Response(receipt.body, { status: receipt.status, headers: { 'content-type': receipt.type } })
      Object.defineProperty(response, 'url', { value: receipt.url })
      return response
    },
    assertComplete() { assert.equal(reads, receipts.length) },
  }
}

test('Hoonartek keeps blank descriptions, conflicting worksites and Remote-only roles as separate holds', async () => {
  const transport = closedWorld([...open, ...details, packet(board, boardHtml(rows))])
  const jobs = await run({ fetchImpl: transport.fetchImpl })
  transport.assertComplete()
  assert.deepEqual(jobs.map(job => job.jobId), ['10'])
  assert.equal(jobs[0].sourceCountryEvidence.country, 'India')
  assert.equal(jobs.nativeCollectionEvidence.configuredBoardTotal, 4)
  assert.equal(jobs.nativeCollectionEvidence.verifiedIndiaWorksites, 2)
  assert.deepEqual(jobs.nativeCollectionEvidence.holds.map(({ id, kind }) => [id, kind]), [
    [11, 'missing-native-description'], [12, 'native-worksite-country-conflict'], [13, 'unverified-office-country'],
  ])
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Hoonartek rejects changing closing worksite evidence after reading roles', async () => {
  const changed = [rows[0], { ...rows[1], location: 'Pune' }, ...rows.slice(2)]
  const transport = closedWorld([...open, ...details, packet(board, boardHtml(changed))])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), /board changed while verifying role details/)
  transport.assertComplete()
})

test('Hoonartek requires an active employer-script declaration for the public roster', async () => {
  const inert = publisher.replace('<script>', '<script type="application/json">')
  const transport = closedWorld([packet(careers, inert)])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), /current first-party careers delegation changed/)
  transport.assertComplete()
})

test('Hoonartek stops immediately when the declared public roster responds with a rate limit', async () => {
  const transport = closedWorld([packet(careers, publisher), packet(embedded, '{}', 'application/json', 429)])
  await assert.rejects(run({ fetchImpl: transport.fetchImpl }), error => error.status === 429 && error.abortRetries === true)
  transport.assertComplete()
})
