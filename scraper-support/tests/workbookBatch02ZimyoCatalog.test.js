import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const careers = 'https://www.zimyo.com/about/career/'
const widget = 'https://ats.zimyo.work/jobwidget.js'
const recruit = 'https://zimyo.work/recruit/'
const assets = recruit + 'assets/'
const board = recruit + 'careerJoblist/MQ=='
const roster = 'https://ats.zimyo.work/ats/ats/widget/joblist2?id=1&per_page=20&page=1&search_text='
const asResponse = (url, body, init) => Object.defineProperty(new Response(body, init), 'url', { value: url })

function replay({ closingTotal = 0, migrationTarget = recruit + 'jobwidget.js' } = {}) {
  const requests = []
  const publisher = `<title>Career at Zimyo</title><div id="job-listing"></div><script>var USERID=1</script><script src=${widget}></script>`
  const pages = new Map([
    [careers, publisher],
    [recruit + 'jobwidget.js', `var SITE_URL = '${recruit}'; var orgId = window.USERID;
      var el = document.getElementById('job-listing'); iframe.src = SITE_URL + 'careerJoblist/' + btoa(String(orgId));`],
    [board, '<script type="module" src="/recruit/assets/index-replay.js"></script>'],
    [assets + 'index-replay.js', 'const baseURL$1="https://ats.zimyo.work/ats/ats/", WIDGET_JOB_LIST="widget/joblist2", CareerJoblist=wrap(()=>import("./CareerJoblist-replay.js"));'],
    [assets + 'CareerJoblist-replay.js', 'import{a}from"./CareerPage-replay.js";const{orgId:n}=read(),s=atob(n);'],
    [assets + 'CareerPage-replay.js', 'const a=s.useState(20);function page(){return{id:E,per_page:W,page:A,search_text:O}} read({token:null,url:null==(f=t)?void 0:f.WIDGET_JOB_LIST,params:$});'],
  ])
  return { requests, now: () => '2026-12-30T00:00:00.000Z', fetch: async (url, init) => {
    requests.push([url, init.cache])
    assert.equal(init.redirect, 'manual')
    if (url === widget) return asResponse(url, null, { status: 301, headers: { location: migrationTarget } })
    if (url === roster) {
      const totalCount = init.cache === 'no-store' ? closingTotal : 0
      return asResponse(url, JSON.stringify({ code: 200, error: false, data: { page: 1, totalCount, result: totalCount ? [{ id: 10 }] : [] } }))
    }
    assert.ok(pages.has(url), 'Unexpected request ' + url)
    return asResponse(url, pages.get(url))
  } }
}

test('registered Zimyo verifies an empty roster using the official publisher widget', async () => {
  const provider = getScraperCatalog().find((item) => item.source === 'zimyo')
  const scraper = buildScrapers().find((item) => item.name === 'zimyo')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'Zimyo')
  assert.equal(provider.companyCareerPage, 'https://www.zimyo.com/about/career/')
  assert.equal(provider.companyDomain, 'zimyo.com')
  assert.equal(provider.atsPlatform, 'zimyo-recruit-public-widget')
  assert.equal(provider.paginationStrategy, 'paired-public-widget-first-page-reads')
  assert.equal(provider.extractionStrategy, 'publisher-bound-widget-live-roster-check')
  assert.equal(provider.verifiedOn, '2026-12-30')
  assert.equal(provider.verifiedPublicJobCount, 0)
  assert.equal(provider.verifiedIndiaJobCount, 0)
  assert.match(provider.modulePath, new RegExp(`[\\\\/]${provider.source}[\\\\/]script\\.js$`, 'i'))

  assert.equal(scraper.provider.modulePath, provider.modulePath)
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  const fixture = replay()
  const jobs = await scraper.run(fixture)
  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.deepEqual(fixture.requests.slice(-3), [[roster, undefined], [roster, 'no-store'], [careers, 'no-store']])
})

test('Zimyo keeps a changed roster or widget destination from verifying zero', async () => {
  const scraper = buildScrapers().find(item => item.name === 'zimyo')
  const jobs = await scraper.run(replay({ closingTotal: 1 }))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  const drift = replay({ migrationTarget: 'https://zimyo.work/recruit/careerJoblist/MTIz' })
  await assert.rejects(scraper.run(drift), /widget migration changed/)
  assert.deepEqual(drift.requests.map(([url]) => url), [careers, widget])
})
