import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { BOARD, CAREERS, EMBED, FEED } from './currentBoard.js'
import { run } from './script.js'

const publisher = `<head><title>Careers at EQT | Drive Innovation and Fuel the Future</title><link rel="canonical" href="${CAREERS}"></head>
  <body><h2>Join our Qrew</h2><script src="${EMBED}"></script></body>`
const embed = `window.Grnhse = {\n  boardURI: '${BOARD}',\n};`
const houston = { id: 4011436008, name: 'Houston - EQT', location: 'Houston, Texas, United States', child_ids: [], parent_id: 4026776008 }
const remote = { id: 4011426008, name: 'Remote', location: null, child_ids: [], parent_id: null }
const canonsburg = { id: 4029257008, name: 'Hybrid - Canonsburg - ETRN', location: 'Canonsburg, Pennsylvania, United States' }
const hybridDescription = '<p>Work Location: This position includes a hybrid work arrangement, including remote collaboration (30-40% of the time), and regular field support across the asset footprint (60-70% of the time).</p>'
const post = (id, title, location, office, content = '<p>Maintain approved procedures and document results.</p>') => ({
  id, title, internal_job_id: id, company_name: 'EQT Corporation', location: { name: location },
  absolute_url: `https://job-boards.greenhouse.io/eqtcorporation/jobs/${id}`, offices: office ? [office] : [],
  content, first_published: '2026-12-22T12:00:00-05:00',
})
const html = jobs => `<head><title>Jobs at EQT Corporation</title></head><body>
  <h1>Current Openings at EQT Corporation</h1><h2>${jobs.length} jobs</h2>${jobs.map(job => `
  <a href="${job.absolute_url}"><p class="body--medium">${job.title}</p>
  <p class="body--metadata">${job.location.name}</p></a>`).join('')}</body>`
const feed = jobs => JSON.stringify({ jobs, meta: { total: jobs.length } })

function content(jobs, closing = jobs, hosted = []) {
  const calls = []
  const hostedPages = hosted.map(([role, description]) => [role.absolute_url,
    `<head><title>Job Application for ${role.title} at EQT Corporation</title>
      <link rel="canonical" href="${role.absolute_url}"></head><body>
      <h1>${role.title}</h1><div class="job__location">${role.location.name}</div>${description}</body>`])
  const sequence = [[CAREERS, publisher], [EMBED, embed], [BOARD, html(jobs)], [FEED, feed(jobs)],
    ...hostedPages, [BOARD, html(closing)], [FEED, feed(closing)], [CAREERS, publisher]]
  return { calls, run: () => run({ fetchImpl: async (url, options) => {
    const step = sequence[calls.length]
    assert.equal(step?.[0], url)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    calls.push(url)
    const response = new Response(step[1], { headers: { 'content-type': url === FEED ? 'application/json' : 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }) }
}

test('separates the general application and qualifies a hybrid US role while holding an unscoped remote vacancy', async () => {
  const prospect = { ...post(120, 'General Application', 'United States', null), internal_job_id: null }
  const fixture = content([post(110, 'Commodities Services Analyst', 'Hybrid - Houston, TX', houston),
    post(111, 'Application Analyst', 'Remote', remote), prospect])
  const jobs = await fixture.run()
  const proof = jobs.nativeCollectionEvidence
  assert.equal(proof.configuredPostCount, 3)
  assert.equal(proof.configuredVacancyCount, 2)
  assert.deepEqual(proof.prospectIds, [120])
  assert.deepEqual(proof.qualified.map(row => row.worksite?.country ?? null), ['US', null])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  assert.equal(fixture.calls.length, 7)
})

test('accepts an authored multi-city U.S. worksite with matching native renderer and office', async () => {
  const role = post(110, 'Finance Intern', 'Canonsburg, PA/Houston, TX', houston,
    '<p>Work Location : Hybrid in Canonsburg, PA or Houston, TX</p>')
  const jobs = await content([role]).run()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'complete-inventory')
  assert.equal(inventory.indiaFacetCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
})

test('holds jurisdiction when the authored role allows another unspecified market', async () => {
  const role = post(110, 'Fundamentals Analyst', 'Houston, TX / London, UK', houston,
    '<p>This position will reside in either our Houston, TX market, or another approved market.</p>')
  const jobs = await content([role]).run()
  assert.equal(jobs.nativeCollectionEvidence.qualified[0].worksite, null)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('qualifies the listed Remote role with an assigned U.S. hybrid office and matching published field work', async () => {
  const role = post(110, 'Automation Engineering Technician', 'Remote', canonsburg, hybridDescription)
  const fixture = content([role], [role], [[role, hybridDescription]])
  const jobs = await fixture.run()
  const qualified = jobs.nativeCollectionEvidence.qualified[0]
  assert.equal(qualified.location, 'Remote')
  assert.deepEqual(qualified.worksite, { country: 'US', method: 'hosted-role-and-authored-hybrid-work-at-native-us-office' })
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(fixture.calls.length, 8)
})

test('holds a Remote role when the hosted description disagrees with the native hybrid restriction', async () => {
  const role = post(110, 'Automation Engineering Technician', 'Remote', canonsburg, hybridDescription)
  const fixture = content([role], [role], [[role, '<p>Work from anywhere.</p>']])
  const jobs = await fixture.run()
  assert.equal(jobs.nativeCollectionEvidence.qualified[0].worksite, null)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('counts a reconciled India worksite without relabeling its native role', async () => {
  const vacancy = post(110, 'Application Engineer', 'Pune, India', { ...remote, id: 10, name: 'Pune', location: 'Pune, Maharashtra, India' })
  const jobs = await content([vacancy]).run()
  assert.equal(jobs.length, 1)
  assert.match(jobs[0].location, /Pune/i)
  assert.equal(jobs[0].postingDate, vacancy.first_published)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
})

test('holds a source if an originally scoped vacancy changes in closing', async () => {
  const fixture = content([post(110, 'LNG Trader', 'Houston, TX', houston)], [post(110, 'LNG Trader', 'Remote', remote)])
  await assert.rejects(fixture.run(), /configured roster changed during collection/)
  assert.equal(fixture.calls.length, 7)
})
