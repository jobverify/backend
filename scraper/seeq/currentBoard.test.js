import assert from 'node:assert/strict'
import test from 'node:test'

import { PUBLIC_WORKABLE_PROFILES } from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { publicURLs } from '../../scraper-support/native-sources/publicWorkableSources/nativeData.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS } from './currentBoard.js'

const profile = PUBLIC_WORKABLE_PROFILES.find(({ source }) => source === 'seeq')
const id = 'TEST123456'
const urls = publicURLs(profile, id)
const published = '2026-12-22T12:00:00.000Z'
const now = () => '2026-12-30T01:00:00.000Z'
const worksite = { country: 'United Kingdom', countryCode: 'GB', city: 'London', region: 'England', hidden: false }

function transport(context, { broaderScope = false } = {}) {
  let clock = Date.parse(now())
  context.mock.method(Date, 'now', () => { clock += 1700; return clock })
  const title = 'Analytics Engineer'
  const detail = { shortcode: id, accountUid: profile.accountUid, id: 81, state: 'published', approvalStatus: 'approved',
    isInternal: false, title, published, locations: [worksite], location: worksite,
    description: broaderScope ? '<p>Candidates can be based anywhere in the world.</p>' : '<p>Develop manufacturing analytics.</p>' }
  const calls = []
  const responses = new Map([
    [CAREERS, ['text/html', `<head><title>Careers: Join our Team | Seeq</title><link rel="canonical" href="${CAREERS}"></head>
      <main id="primary"><a href="${urls.board}" class="btn-site">SEE OPENINGS</a></main>`]],
    [urls.board, ['text/html', `<head><title>Seeq - Current Openings</title><meta name="subdomain" content="seeq">
      <link rel="canonical" href="${urls.board}"></head>`]],
    [urls.account, ['application/json', JSON.stringify({ id: profile.accountId, uid: profile.accountUid,
      subdomain: 'seeq', name: 'Seeq', url: 'https://www.seeq.com/' })]],
    [urls.widget, ['application/json', JSON.stringify({ name: 'Seeq', jobs: [{ shortcode: id, title,
      published_on: published.slice(0, 10), url: urls.generic, locations: [worksite] }] })]],
    [profile.markdownURL, ['text/markdown', `# Seeq – Current Openings
| Title | Department | Location | Type | Salary | Posted | Details |
| ${title} | Engineering | London | Full-time | - | ${published.slice(0, 10)} | [View](${urls.markdown}) |`]],
    [urls.ownAPI, ['application/json', JSON.stringify(detail)]],
  ])

  return { calls, async fetchImpl(url, init) {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    const pair = responses.get(url)
    assert.ok(pair, `Unexpected public read ${url}`)
    const response = new Response(pair[1], { headers: { 'content-type': pair[0] } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

const registered = () => createCatalogScraper(getScraperCatalog().find(({ source }) => source === 'seeq'))

test('registered Seeq verification requires both live rosters and the owned worksite record', async context => {
  const { fetchImpl, calls } = transport(context)
  const jobs = await registered().run({ fetchImpl, now })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(jobs.nativeCollectionEvidence.configuredPublicCount, 1)
  assert.deepEqual(calls, [CAREERS, urls.board, urls.account, urls.widget, profile.markdownURL, urls.ownAPI,
    CAREERS, urls.board, urls.account, urls.widget, profile.markdownURL])
})

test('a worldwide role prevents the earlier Seeq catalog snapshot from proving a current India zero', async context => {
  const { fetchImpl } = transport(context, { broaderScope: true })
  const jobs = await registered().run({ fetchImpl, now })
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.match(jobs.nativeCollectionEvidence.holds[0].reason, /worldwide eligibility/)
})
