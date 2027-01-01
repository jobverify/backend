import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { PUBLIC_NATIVE_GET_PROFILES } from '../../scraper-support/native-sources/publicNativeGetSources/nativeCareers.js'
import { publicURLs } from '../../scraper-support/native-sources/publicWorkableSources/nativeData.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const profile = PUBLIC_NATIVE_GET_PROFILES.dehaat
const homepage = profile.primaryURLs[0]
const urls = publicURLs(profile, 'DEHAAT12345')
const now = () => '2026-12-30T09:00:00.000Z'
const publishDate = '2026-12-29'
const title = 'Field Operations Engineer'
const description = 'Maintain field equipment and train operators.'
const markdownTable = '| Title | Department | Location | Type | Salary | Posted | Details |\n' +
  '|-------|-----------|----------|------|--------|--------|---------|'
const markdownHeading = '# Dehaat \u2014 All Open Positions\n\n> Last updated: 2026-12-30\n\n'
const footer = '\n\n---\nPowered by [Workable](https://www.workable.com)\n'

function transport(context, { closingBoard = urls.board, rowWithoutLink = false, indiaRole = false } = {}) {
  let clock = Date.parse(now())
  context.mock.method(Date, 'now', () => { clock += 1700; return clock })
  const home = board => `<head><title>DeHaat, From Seeds to Market | Online marketplace for farmers</title></head>
    <body><main><div class="overflow-hidden"><div class="transition-transform">
      <div class="inline-flex" aria-hidden="false">First slide</div>
      <div class="inline-flex" aria-hidden="true"><picture><img alt="We are hiring"></picture>
        <a href="${board}">Apply Now</a></div>
    </div><ul><li><button>First slide</button></li><li><button aria-label="We are Hiring">We are Hiring</button></li></ul>
    </div></main></body>`
  const board = `<head><title>Dehaat - Current Openings</title><link rel="canonical" href="${urls.board}">
    <meta name="account" content="${profile.accountUid}"><meta name="subdomain" content="${profile.tenant}"></head>`
  const location = { country: 'India', countryCode: 'IN', city: 'Patna', region: 'Bihar', hidden: false }
  const listing = { shortcode: 'DEHAAT12345', title, published_on: publishDate,
    url: urls.generic, shortlink: urls.generic, application_url: urls.generic + '/apply', locations: [location],
    description: `<p>${description}</p>`, telecommuting: false, department: 'Operations', employment_type: 'Full-time' }
  const detail = { id: 75, shortcode: listing.shortcode, accountUid: profile.accountUid, title,
    published: publishDate + 'T12:00:00Z', state: 'published', approvalStatus: 'approved', isInternal: false,
    description: listing.description, department: ['Operations'], locations: [location], remote: false, type: 'full' }
  const row = '\n| ' + title + ' | Operations | Patna, Bihar, India | Full-time | - | ' +
    publishDate + ' | ' + (rowWithoutLink ? '-' : `[View](${urls.markdown})`) + ' |'
  const markdown = markdownHeading + markdownTable + (indiaRole || rowWithoutLink ? row : '') + footer
  const responses = new Map([
    [urls.board, ['text/html', board]],
    [urls.account, ['application/json', { name: profile.companyName, id: profile.accountId, uid: profile.accountUid,
      subdomain: profile.tenant, url: homepage }]],
    [urls.widget, ['application/json', { name: profile.companyName, jobs: indiaRole ? [listing] : [] }]],
    [profile.markdownURL, ['text/markdown', markdown]],
    [urls.ownAPI, ['application/json', detail]],
    [urls.own, ['text/html', `<head><title>${title} - Dehaat</title><link rel="canonical" href="${urls.own}"></head>
      <script>window.careers = {};</script>`]],
    [urls.markdown, ['text/markdown', `# ${title}\n\n> Dehaat \u00b7 Posted ${publishDate}\n\n## Description\n\n${description}\n`]],
  ])
  const calls = []
  return { calls, now, async fetchImpl(url, init) {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    const opening = !calls.includes(homepage)
    calls.push(url)
    const pair = url === homepage ? ['text/html', home(opening ? urls.board : closingBoard)] : responses.get(url)
    assert.ok(pair, `Unexpected request ${url}`)
    const response = new Response(typeof pair[1] === 'string' ? pair[1] : JSON.stringify(pair[1]), {
      headers: { 'content-type': pair[0] },
    })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

const registered = () => createCatalogScraper(getScraperCatalog().find(entry => entry.source === profile.source))
const snapshot = [homepage, urls.board, urls.account, urls.widget, profile.markdownURL]

test('registered DeHaat verifies a public-board zero only after two full roster reads', async context => {
  const replay = transport(context)
  const jobs = await registered().run(replay)
  assert.deepEqual(replay.calls, [...snapshot, ...snapshot])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 0)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a malformed data row or a changed closing handoff cannot verify an empty board', async context => {
  const malformed = transport(context, { rowWithoutLink: true })
  await assert.rejects(registered().run(malformed), /complete empty table/)
  assert.deepEqual(malformed.calls, snapshot)
  const changed = transport(context, { closingBoard: 'https://apply.workable.com/different/' })
  await assert.rejects(registered().run(changed), /no longer declares the Workable board/)
  assert.deepEqual(changed.calls, [...snapshot, homepage])
})

test('registered DeHaat returns an India role when both rosters and the owned posting agree', async context => {
  const replay = transport(context, { indiaRole: true })
  const jobs = await registered().run(replay)
  assert.deepEqual(replay.calls, [...snapshot, urls.ownAPI, urls.own, urls.markdown, ...snapshot])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].company, 'DeHaat')
  assert.equal(jobs[0].companyCareerPage, profile.primaryURLs[1])
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].city, 'Patna')
  assert.equal(jobs[0].sourceUrl, urls.own)
  assert.match(jobs[0].jobDescription, /Maintain field equipment/)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
