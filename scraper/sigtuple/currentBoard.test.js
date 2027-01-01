import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const home = 'https://sigtuple.com/'
const board = 'https://apply.workable.com/sigtuple/'
const account = 'https://apply.workable.com/api/v1/accounts/sigtuple'
const widget = 'https://apply.workable.com/api/v1/widget/accounts/sigtuple?details=true'
const markdown = `${board}jobs.md`
const uid = '301bb372-b567-4bfd-afe1-ca0035561689'
const id = 'SIGTUPLE1001'
const roleURL = `${board}j/${id}`
const redirectURL = `https://apply.workable.com/j/${id}`
const roleMarkdown = `${board}jobs/view/${id}.md`
const roleAPI = `https://apply.workable.com/api/v2/accounts/sigtuple/jobs/${id}`
const published = '2026-12-29'
const checkTime = '2026-12-30T10:56:00.000Z'
const title = 'Software Engineer'
const description = 'Maintain build pipelines and automate the release checks.'
const publisher = 'SigTuple Technologies Pvt. Ltd.'
const snapshot = [home, board, account, widget, markdown]

const registered = () => createCatalogScraper(getScraperCatalog().find(provider => provider.source === 'sigtuple'))

function transport(context, { vacancy = false, malformedRow = false, mutate = () => {} } = {}) {
  let clock = Date.parse(checkTime)
  context.mock.method(Date, 'now', () => { clock += 1700; return clock })
  const company = { '@type': 'Organization', name: publisher, url: 'https://www.sigtuple.com' }
  const location = { city: 'Bengaluru', region: 'Karnataka', country: 'India', countryCode: 'IN', hidden: false }
  const listing = { shortcode: id, title, published_on: published, url: redirectURL, shortlink: redirectURL,
    application_url: `${redirectURL}/apply`, locations: [location], description: `<p>${description}</p>`,
    telecommuting: false, department: 'Engineering', employment_type: 'Full-time' }
  const detail = { id: 1001, shortcode: id, accountUid: uid, title, published: `${published}T10:00:00Z`,
    state: 'published', approvalStatus: 'approved', isInternal: false, locations: [location], description: listing.description,
    department: ['Engineering'], remote: false, type: 'full' }
  const table = '# SigTuple \u2014 All Open Positions\n\n> Last updated: 2026-12-30\n\n' +
    '| Title | Department | Location | Type | Salary | Posted | Details |\n' +
    '|-------|-----------|----------|------|--------|--------|---------|\n' +
    (vacancy || malformedRow ? `| ${title} | Engineering | Bengaluru, India | Full-time | - | ${published} | ` +
      (malformedRow ? '- |\n' : `[View](${roleMarkdown}) |\n`) : '') +
    '\n---\nPowered by [Workable](https://www.workable.com)\n'
  const fixtures = new Map([
    [home, ['text/html', `<title>SigTuple Technologies</title><script type="application/ld+json">${JSON.stringify(company)}</script><footer>${publisher}</footer>`]],
    [board, ['text/html', `<title>SigTuple - Current Openings</title><link rel="canonical" href="${board}"><meta name="subdomain" content="sigtuple"><meta name="account" content="${uid}">`]],
    [account, ['application/json', { id: 342559, uid, subdomain: 'sigtuple', name: 'SigTuple', url: 'http://sigtuple.com' }]],
    [widget, ['application/json', { name: 'SigTuple', jobs: vacancy ? [listing] : [] }]],
    [markdown, ['text/markdown', table]],
    [roleAPI, ['application/json', detail]],
    [roleURL, ['text/html', `<title>${title} - SigTuple</title><link rel="canonical" href="${roleURL}"><script>window.careers = {};</script>`]],
    [roleMarkdown, ['text/markdown', `# ${title}\n\n> SigTuple \u00b7 Posted ${published}\n\n## Description\n\n${description}\n`]],
  ])
  const calls = []
  const visits = new Map()
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    calls.push(url)
    visits.set(url, (visits.get(url) ?? 0) + 1)
    const fixture = fixtures.get(url)
    assert.ok(fixture, `Unexpected public request ${url}`)
    const [type, body] = fixture
    const reply = { url, status: 200, type, body: typeof body === 'string' ? body : JSON.stringify(body) }
    mutate(reply, visits.get(url))
    const response = new Response(reply.body, { status: reply.status, headers: { 'content-type': reply.type } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { calls, fetchImpl, now: () => checkTime }
}

test('registered SigTuple verifies the empty Workable board through two complete public reads', async context => {
  const replay = transport(context)
  const jobs = await registered().run(replay)
  assert.deepEqual(replay.calls, [...snapshot, ...snapshot])
  assert.equal(jobs.length, 0)
  assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 0)
  assert.equal(jobs.nativeCollectionEvidence.configuredPublicCount, 0)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered SigTuple verifies and returns a published India role when its rosters and details agree', async context => {
  const replay = transport(context, { vacancy: true })
  const jobs = await registered().run(replay)
  assert.deepEqual(replay.calls, [...snapshot, roleAPI, roleURL, roleMarkdown, ...snapshot])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, id)
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].employmentType, 'Full-time')
  assert.match(jobs[0].jobDescription, /automate the release checks/)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('registered SigTuple holds a closing inventory change and malformed empty roster', async context => {
  const changed = transport(context, { mutate(reply, visit) {
    if (reply.url === widget && visit === 2) reply.body = JSON.stringify({ name: 'SigTuple', jobs: [{ shortcode: id }] })
  } })
  await assert.rejects(registered().run(changed), /rosters disagree/)
  assert.deepEqual(changed.calls, [...snapshot, ...snapshot])

  const malformed = transport(context, { malformedRow: true })
  await assert.rejects(registered().run(malformed), /complete empty table/)
  assert.deepEqual(malformed.calls, snapshot)
})

test('registered SigTuple stops when publisher identity or public account access fails', async context => {
  const changed = transport(context, { mutate(reply) {
    if (reply.url === home) reply.body = reply.body.replace('https://www.sigtuple.com', 'https://foreign.example')
  } })
  await assert.rejects(registered().run(changed), /legal publisher or website changed/)
  assert.deepEqual(changed.calls, [home])

  const inaccessible = transport(context, { mutate(reply) {
    if (reply.url === account) Object.assign(reply, { status: 403, type: 'text/html', body: '<title>Access denied</title>' })
  } })
  await assert.rejects(registered().run(inaccessible), error => error.httpStatus === 403)
  assert.deepEqual(inaccessible.calls, [home, board, account])
})
