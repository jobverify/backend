import { emptyNativeOptions } from './fixtures/workableSourceOptions.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { publicURLs } from '../native-sources/publicWorkableSources/nativeData.js'
import { PUBLIC_WORKABLE_PROFILES } from '../native-sources/publicWorkableSources/nativeCareers.js'
import assert from 'node:assert/strict'
import test from 'node:test'

const CAREERS_PAGE_HTML = `
<!doctype html>
<html lang="en">
  <head>
    <title>Careers: Join our Team | Seeq</title>
  </head>
  <body>
    <h1>Work with us. Help change manufacturing for the better.</h1>
    <p>We’re a group of talented professionals who are passionate about redefining how process manufacturing organizations do business.</p>
    <a href="https://apply.workable.com/seeq/">See Openings</a>
    <h2>Company culture you’ll want to be a part of.</h2>
    <h3>Some job openings we’re hoping to close.</h3>
    <a href="https://apply.workable.com/seeq/">See Openings</a>
  </body>
</html>
`

const WORKABLE_BOARD_HTML = `
<!doctype html>
<html lang="en">
  <head>
    <title>Seeq - Current Openings</title>
    <link rel="canonical" href="https://apply.workable.com/seeq/" />
    <meta name="subdomain" content="seeq" />
  </head>
  <body>
    <script>
      window.careers = { account: "seeq" };
    </script>
  </body>
</html>
`

const CURRENT_NON_INDIA_JOBS_MARKDOWN = `# Seeq — All Open Positions

> Last updated: 2026-07-26

| Title | Department | Location | Type | Salary | Posted | Details |
|-------|-----------|----------|------|--------|--------|---------|
| Staff Software Engineer - Platform | Software Engineering | United States (Remote) | Full-time | USD 170,000–170,000 | 2026-06-25 | [View](https://apply.workable.com/seeq/jobs/view/FD4C7FD4F3.md) |
| Principal Customer Success Manager | Customer Success | United Kingdom (Remote) | Full-time | EUR 146,000–146,000 | 2026-04-13 | [View](https://apply.workable.com/seeq/jobs/view/DD468C75CA.md) |

Powered by [Workable](https://www.workable.com)
`

const FUTURE_INDIA_JOBS_MARKDOWN = `# Seeq — All Open Positions

> Last updated: 2026-07-26

| Title | Department | Location | Type | Salary | Posted | Details |
|-------|-----------|----------|------|--------|--------|---------|
| Solutions Engineer | Solutions Engineering | Bengaluru, Karnataka, India | Full-time | INR 3,000,000–3,000,000 | 2026-07-25 | [View](https://apply.workable.com/seeq/jobs/view/ABC123DEF4.md) |

Powered by [Workable](https://www.workable.com)
`

const LEGACY_INDIA_JOBS_MARKDOWN = `# Seeq - Current Openings

1 current opening

- [Solutions Engineer](https://apply.workable.com/seeq/j/LEGACY1234/) - Bengaluru, Karnataka, India

Powered by [Workable](https://www.workable.com)
`

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/seeq/script.js')
  } catch {
    assert.fail('Expected Seeq scraper module at ../../scraper/seeq/script.js')
  }
}

test('Seeq helper exports stay pinned to the verified careers handoff, Workable board, and India-filtered feed contract', async () => {
  const seeq = await loadScriptModule()

  assert.equal(seeq.SOURCE, 'seeq')
  assert.equal(seeq.COMPANY, 'Seeq')
  assert.equal(seeq.OFFICIAL_BRAND_NAME, 'Seeq')
  assert.equal(seeq.VERIFIED_ON, '2026-12-30')
  assert.equal(seeq.HOMEPAGE_URL, 'https://www.seeq.com/')
  assert.equal(seeq.CAREERS_URL, 'https://www.seeq.com/company/careers/')
  assert.equal(seeq.WORKABLE_BOARD_URL, 'https://apply.workable.com/seeq/')
  assert.equal(seeq.JOBS_FEED_URL, 'https://apply.workable.com/seeq/jobs.md')
  assert.equal(seeq.hasOfficialCareersPageSignal(CAREERS_PAGE_HTML), true)
  assert.equal(seeq.hasOfficialWorkableBoardSignal(WORKABLE_BOARD_HTML), true)
  assert.equal(seeq.hasOfficialJobsFeedSignal(CURRENT_NON_INDIA_JOBS_MARKDOWN), true)
  assert.deepEqual(seeq.extractJobsFromMarkdown(CURRENT_NON_INDIA_JOBS_MARKDOWN), [])
  assert.deepEqual(seeq.extractJobsFromMarkdown(FUTURE_INDIA_JOBS_MARKDOWN), [
    {
      title: 'Solutions Engineer',
      company: 'Seeq',
      location: 'Bengaluru, Karnataka, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      jobId: 'ABC123DEF4',
      requisitionId: 'ABC123DEF4',
      sourceUrl: 'https://apply.workable.com/seeq/j/ABC123DEF4/',
      applyUrl: 'https://apply.workable.com/seeq/j/ABC123DEF4/apply',
      department: 'Solutions Engineering',
      employmentType: 'Full-time',
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: '2026-07-25',
      closingDate: null,
      jobDescription: null,
    },
  ])
  assert.deepEqual(seeq.extractJobsFromMarkdown(LEGACY_INDIA_JOBS_MARKDOWN), [
    {
      title: 'Solutions Engineer',
      company: 'Seeq',
      location: 'Bengaluru, Karnataka, India',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      jobId: 'LEGACY1234',
      requisitionId: 'LEGACY1234',
      sourceUrl: 'https://apply.workable.com/seeq/j/LEGACY1234/',
      applyUrl: 'https://apply.workable.com/seeq/j/LEGACY1234/apply',
      department: null,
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


test('Seeq current reader verifies a secondary India worksite from the owned posting', async context => {
  let clock = Date.parse('2026-12-30T00:00:00.000Z')
  context.mock.method(Date, 'now', () => { clock += 1700; return clock })
  const seeq = await loadScriptModule()
  const profile = PUBLIC_WORKABLE_PROFILES.find(item => item.source === 'seeq')
  const id = 'ABC123DEF4'
  const urls = publicURLs(profile, id)
  const title = 'Integration Developer'
  const day = '2026-12-10'
  const prose = 'Build and maintain integration software with the product engineering team.'
  const uk = { countryCode: 'GB', country: 'United Kingdom', city: 'London', region: null, hidden: false }
  const india = { countryCode: 'IN', country: 'India', city: 'Bengaluru', region: 'Karnataka', hidden: false }
  const row = {
    shortcode: id, title, published_on: day, url: urls.generic, shortlink: urls.generic,
    application_url: urls.generic + '/apply', description: '<p>' + prose + '</p>',
    employment_type: 'Full-time', department: null, telecommuting: false,
  }
  const detail = {
    id: 42, accountUid: profile.accountUid, shortcode: id, title, published: day + 'T01:00:00Z',
    approvalStatus: 'approved', state: 'published', isInternal: false, type: 'full', department: [],
    remote: false, description: row.description, location: uk, locations: [uk, india],
  }
  const json = value => ['application/json', JSON.stringify(value)]
  const pages = new Map([
    [seeq.CAREERS_URL, ['text/html', `
      <head><title>Careers: Join our Team | Seeq</title><link rel="canonical" href="${seeq.CAREERS_URL}"></head>
      <main id="primary"><a class="btn-site" href="${urls.board}">SEE OPENINGS</a></main>`]],
    [urls.board, ['text/html', `<head><title>Seeq - Current Openings</title><meta name="subdomain" content="seeq">
      <link rel="canonical" href="${urls.board}"></head>`]],
    [urls.account, json({ id: profile.accountId, uid: profile.accountUid, subdomain: 'seeq', name: 'Seeq', url: 'https://www.seeq.com/' })],
    [urls.widget, json({ name: 'Seeq', jobs: [uk, india].map(location => ({ ...row, country: location.country, locations: [location] })) })],
    [seeq.JOBS_FEED_URL, ['text/markdown',
      '# Seeq Jobs\n| Title | Department | Location | Type | Salary | Posted | Details |\n' +
      `| ${title} |  | London, United Kingdom | Full-time |  | ${day} | [View](${urls.markdown}) |\n`]],
    [urls.ownAPI, json(detail)],
    [urls.own, ['text/html', `<head><title>${title} - Seeq</title><link rel="canonical" href="${urls.own}">
      <script>window.careers = {};</script></head>`]],
    [urls.markdown, ['text/markdown', `# ${title}\n> Seeq \u00b7 Posted ${day}\n## Description\n${prose}\n`]],
  ])
  const jobs = await seeq.run({
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET')
      assert.ok(pages.has(url), 'Unexpected public read: ' + url)
      const [type, body] = pages.get(url)
      return Object.defineProperty(new Response(body, { headers: { 'Content-Type': type } }), 'url', { value: url })
    },
  })

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].country, 'India')
  assert.deepEqual(jobs[0].locations, ['Bengaluru, Karnataka, India'])
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs)?.status, 'complete-inventory')
})

test('Seeq registered original reader retains all24 pairs while company links await animation',async()=>{
 const seeq=await loadScriptModule(),{replay}=await import('../native-sources/publicWorkableSources/fixtureReplay.js'),r=replay()
 const jobs=await seeq.createSeeqScraper().run({...r.options,maxJobs:0})
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(r.audits[0].observations.length,24);assert.equal(r.audits[0].companyDeclaredHandoff,true)
 assert.equal(r.audits[0].employerBindingQualified,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('Seeq native account errors hold qualification without losing original declarations',async()=>{
 const seeq=await loadScriptModule(),{replay,editJSON}=await import('../native-sources/publicWorkableSources/fixtureReplay.js')
 const r=replay((url,p)=>url==='https://apply.workable.com/api/v1/accounts/seeq'?editJSON(p,v=>v.uid='foreign'):p)
 assert.equal((await seeq.createSeeqScraper().run(r.options)).length,0)
 assert.equal(r.audits[0].observations.length,24);assert.ok(r.audits[0].issues.some(s=>s.includes('account identity changed')))
})
