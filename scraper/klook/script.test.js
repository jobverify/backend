import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { CAREERS_URL, PUBLIC_BOARD } from './currentInventory.js'
import { createKlookScraper, hasMokaLoginSignal } from './script.js'

const loginPage = {
  status: 200,
  url: 'https://www.klookcareers.com/login?redirectUrl=%2Fjobs%2Fsearch%3Fpage%3D1',
  html: '<title>Moka: Login</title><p>Please do not disable JavaScript</p>',
}

test('Klook sentinel accepts the verified Moka login-gated jobs surface and returns no jobs', async () => {
  assert.equal(hasMokaLoginSignal(loginPage), true)
  assert.deepEqual(await createKlookScraper().run({ fetchPage: async () => loginPage }), [])
})

test('Klook rejects an unexpected response to the legacy search probe', async () => {
  await assert.rejects(
    () => createKlookScraper().run({
      fetchPage: async () => ({
        status: 200,
        url: 'https://www.klookcareers.com/jobs/search?page=1',
        html: '<title>See All Jobs</title><a href="/jobs/example">Example</a>',
      }),
    }),
    /changed from the verified Moka login-gated state/,
  )
})

const orgId = 'klookcareers'
const siteId = 100000176
const now = () => '2026-12-30T01:00:00.000Z'

function response(url, content, { status = 200, headers = {} } = {}) {
  const result = new Response(content, { status, headers })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

function publicRecruitment({ hasIndiaPosting = false, matchingWorksites = true, stableRoster = true, matchingRole = true } = {}) {
  const native = new URL(PUBLIC_BOARD)
  const offsets = []
  const rolesRead = []
  const singapore = { id: 42, country: 'Singapore' }
  const mumbai = { id: 43, cityId: 405, cityName: 'Mumbai', provinceName: 'Maharashtra', country: 'India' }
  const jobs = Array.from({ length: 31 }, (_, i) => ({
    orgId,
    id: `aaaaaaaa-bbbb-cccc-dddd-${String(i).padStart(12, '0')}`,
    title: `Job ${i}`,
    status: i === 30 ? 'pause' : 'open',
    locations: hasIndiaPosting && i === 0 ? [singapore, mumbai] : [singapore],
    jobDescription: '<p>Build and maintain the company’s public booking tools.</p>',
    publishedAt: '2026-12-27T10:00:00',
    updatedAt: '2026-12-28T10:00:00',
  }))
  let visits = 0
  let rounds = 0

  function html(url, title, body) {
    return response(url, `<html><head><title>${title}</title></head><body>${body}</body></html>`,
      { headers: { 'content-type': 'text/html; charset=utf-8' } })
  }

  function json(url, data) {
    return response(url, JSON.stringify({ code: 0, success: true, data }),
      { headers: { 'content-type': 'application/json' } })
  }

  async function fetchImpl(url, init) {
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    if (url === CAREERS_URL) {
      assert.equal(init.method, 'GET')
      assert.equal(init.headers.Cookie, undefined)
      return html(url, 'Klook Travel', `<a href="${PUBLIC_BOARD}#/">See open jobs</a>`)
    }
    if (url === PUBLIC_BOARD) {
      assert.equal(init.method, 'GET')
      if (++visits === 1) return response(url, null, { status: 302, headers: {
        location: native.pathname,
        'set-cookie': 'moka-apply=anonymous; Path=/',
      } })
      assert.equal(init.headers.Cookie, 'moka-apply=anonymous')
      const model = { org: { id: orgId, name: 'Klook', siteId }, siteId: String(siteId), mode: 'social', isAdmin: false }
      return html(url, 'Klook Careers', `<input id="init-data" value='${JSON.stringify(model)}'>`)
    }
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.Cookie, 'moka-apply=anonymous')
    const payload = JSON.parse(init.body)
    assert.equal(payload.orgId, orgId)
    if (url === `${native.origin}/api/outer/ats-apply/website/group-by-job`) {
      rounds++
      assert.equal(payload.siteId, siteId)
      const groups = [{ id: 'Singapore', label: 'Singapore', locationRows: [{ id: singapore.id }],
        jobCount: matchingWorksites ? 31 : 30 }]
      if (hasIndiaPosting) groups.push({ id: 'Mumbai', label: 'Mumbai', cityId: 405, locationRows: [{ id: mumbai.id }], jobCount: 1 })
      return json(url, { jobsGroupedByCity: groups })
    }
    if (url === `${native.origin}/api/outer/ats-apply/website/job`) {
      assert.equal(payload.siteId, siteId)
      assert.equal(payload.jobId, jobs[0].id)
      assert.equal(payload.locale, 'en-US')
      rolesRead.push(payload.jobId)
      return json(url, { ...jobs[0], status: matchingRole ? 'open' : 'closed', department: { name: 'Engineering' },
        locations: jobs[0].locations.map(site => ({ ...site, countryDescription: site.country })) })
    }
    assert.equal(url, `${native.origin}/api/outer/ats-apply/website/jobs/v2`)
    assert.equal(payload.siteId, String(siteId))
    assert.equal(payload.limit, 30)
    offsets.push(payload.offset)
    const pageJobs = jobs.slice(payload.offset, payload.offset + payload.limit)
    if (!stableRoster && rounds === 2 && payload.offset === 0) pageJobs[0] = { ...pageJobs[0], status: 'pause' }
    return json(url, { jobStats: { orgId, total: jobs.length }, jobs: pageJobs })
  }

  return { fetchImpl, offsets, rolesRead }
}

test('registered Klook scraper verifies India zero across two complete public worksite rosters', async () => {
  const provider = getScraperCatalog().find(({ source }) => source === 'klook')
  const { fetchImpl, offsets } = publicRecruitment()
  const jobs = await createCatalogScraper(provider).run({ fetchImpl, now })
  const evidence = readInventoryEvidence(jobs)
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.deepEqual(offsets, [0, 30, 0, 30])
  assert.equal(jobs.length, 0)
  assert.equal(evidence.status, 'verified-empty')
  assert.equal(evidence.surface, `${PUBLIC_BOARD}#/jobs`)
  assert.equal(evidence.indiaFacetCount, 0)
  assert.equal(evidence.verifiedAt, now())
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, 31)
  assert.equal(jobs.nativeCollectionEvidence.openPostings, 30)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered Klook scraper verifies and returns the India role on a mixed-location listing', async () => {
  const provider = getScraperCatalog().find(({ source }) => source === 'klook')
  const { fetchImpl, rolesRead } = publicRecruitment({ hasIndiaPosting: true })
  const jobs = await createCatalogScraper(provider).run({ fetchImpl, now })
  assert.equal(jobs.length, 1)
  assert.deepEqual(rolesRead, [jobs[0].jobId])
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].location, 'Mumbai, Maharashtra, India')
  assert.equal(jobs[0].sourceUrl, `${PUBLIC_BOARD}#/job/${jobs[0].jobId}`)
  assert.equal(jobs[0].sourceDescription, 'Build and maintain the company’s public booking tools.')
  assert.equal(jobs[0].employerPostedAt, '2026-12-27T00:00:00.000Z')
  assert.equal(jobs[0].postingDatePrecision, 'day')
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(jobs.nativeCollectionEvidence.observedOpenIndiaPostings, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Klook rejects an India detail that contradicts the open listing', async () => {
  const { fetchImpl } = publicRecruitment({ hasIndiaPosting: true, matchingRole: false })
  await assert.rejects(createKlookScraper().run({ fetchImpl, now }), {
    code: 'KLOOK_PUBLIC_INVENTORY_INCOMPLETE', message: /public role does not match its listing/,
  })
})

test('Klook rejects a roster whose counts disagree with the worksite filters', async () => {
  const { fetchImpl } = publicRecruitment({ matchingWorksites: false })
  await assert.rejects(createKlookScraper().run({ fetchImpl, now }), {
    code: 'KLOOK_PUBLIC_INVENTORY_INCOMPLETE', message: /does not agree with the public worksite counts/,
  })
})

test('Klook rejects a roster that changes between the public reads', async () => {
  const { fetchImpl } = publicRecruitment({ stableRoster: false })
  await assert.rejects(createKlookScraper().run({ fetchImpl, now }), {
    code: 'KLOOK_PUBLIC_INVENTORY_INCOMPLETE', message: /roster changed during collection/,
  })
})
