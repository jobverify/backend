import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { PUBLIC_WORKABLE_PROFILES } from '../../scraper-support/native-sources/publicWorkableSources/nativeCareers.js'
import { publicURLs } from '../../scraper-support/native-sources/publicWorkableSources/nativeData.js'

const profile = PUBLIC_WORKABLE_PROFILES.find(entry => entry.source === 'huggingface')
const urls = publicURLs(profile)
const markdown = urls.board + 'jobs.md'
const published = '2026-12-23T00:00:00.000Z'
const now = () => '2026-12-30T03:00:00.000Z'

const postings = [
  { id: 'ROLETEST01', title: 'Python Engineer - EMEA Remote', country: 'France', code: 'FR', description: '<p>Maintain the library and review contributions.</p>' },
  { id: 'ROLETEST02', title: 'Wild Card', country: 'United States', code: 'US', description: '<p>If you do not see the perfect job position, just apply to this one.</p>' },
]

function transport(context, roles) {
  let clock = Date.parse(now())
  context.mock.method(Date, 'now', () => { clock += 1700; return clock })
  const data = new Map()
  const finish = (url, body, type = 'application/json') => data.set(url, [typeof body === 'string' ? body : JSON.stringify(body), type])
  finish('https://huggingface.co/', '<html><head><title>Hugging Face</title></head><body><a href="' + urls.board + '">Careers</a></body></html>', 'text/html')
  finish(urls.board, '<html><head><title>Hugging Face - Current Openings</title><meta name="subdomain" content="huggingface"><link rel="canonical" href="' + urls.board + '"></head><body></body></html>', 'text/html')
  finish(urls.account, { name: profile.companyName, id: profile.accountId, uid: profile.accountUid, subdomain: profile.tenant, url: 'https://huggingface.co/' })
  const widget = []
  const rows = ['# Hugging Face Careers', '| Title | Department | Location | Type | Salary | Posted | Details |']
  for (const [index, role] of roles.entries()) {
    const paths = publicURLs(profile, role.id)
    const nativeLocation = { country: role.country, countryCode: role.code, city: '', region: null, hidden: true }
    widget.push({ shortcode: role.id, title: role.title, published_on: published.slice(0, 10), url: paths.generic, locations: [nativeLocation] })
    rows.push('| ' + role.title + ' | Engineering | ' + role.country + ' (Remote) | Full-time | - | '
      + published.slice(0, 10) + ' | [View](' + paths.markdown + ') |')
    finish(paths.ownAPI, {
      shortcode: role.id, id: index + 1, accountUid: profile.accountUid, title: role.title, published, state: 'published',
      approvalStatus: 'approved', isInternal: false, remote: true, workplace: 'remote',
      description: role.description, locations: [nativeLocation],
    })
  }
  finish(urls.widget, { name: profile.companyName, jobs: widget })
  finish(markdown, rows.join('\n'), 'text/markdown')
  const calls = []
  return { calls, now, fetchImpl: async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    const pair = data.get(url)
    assert.ok(pair, 'Unexpected request ' + url)
    const response = new Response(pair[0], { headers: { 'content-type': pair[1] } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

const registered = () => createCatalogScraper(getScraperCatalog().find(entry => entry.source === profile.source))

test('Hugging Face verifies the advertised remote region and counts general intake separately', async context => {
  const input = transport(context, postings)
  const jobs = await registered().run(input)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(jobs.nativeCollectionEvidence.configuredPublicCount, 2)
  assert.deepEqual(jobs.nativeCollectionEvidence.observations.map(({ recordKind, hiringRegion, countries }) => [recordKind ?? null, hiringRegion ?? null, countries]), [
    [null, 'EMEA', []], ['general-application', null, []],
  ])
  assert.equal(input.calls.filter(url => url === markdown).length, 2)
})

test('Hugging Face holds a hidden worksite with no advertised region and honors broader eligibility', async context => {
  const input = transport(context, [
    { ...postings[0], title: 'Python Engineer - Remote' },
    { ...postings[0], id: 'ROLETEST03', description: '<p>This role is open to candidates worldwide.</p>' },
  ])
  const jobs = await registered().run(input)
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.match(jobs.nativeCollectionEvidence.holds[0].reason, /worksites disagree or are incomplete/)
  assert.match(jobs.nativeCollectionEvidence.holds[1].reason, /worldwide eligibility/)
})
