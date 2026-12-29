import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const packets = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-role-pages-20261228.json.gz', import.meta.url))))
const provider = getScraperCatalog().find(row => row.source === 'pickyourtrail')
const entry = packets[0].url
const firstRole = packets[1].url
const firstSkill = '<li>Customer service and guest relations</li>'

function replay({ edit = (_url, html) => html, deny = false } = {}) {
  const requests = []
  const counts = new Map()
  const promise = createCatalogScraper(provider).run({ fetchImpl: async (url, init) => {
    const packet = packets.find(row => row.url === url)
    assert.ok(packet, 'Only declared original public routes are available')
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    requests.push(url)
    const pass = (counts.get(url) ?? 0) + 1
    counts.set(url, pass)
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(bytes.length, packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
    const response = new Response(edit(url, bytes.toString('utf8'), pass), {
      status: deny && url === firstRole ? 403 : packet.status,
      headers: packet.headers,
    })
    return Object.defineProperty(response, 'url', { value: packet.responseUrl })
  } })
  return { promise, requests }
}

test('Pickyourtrail retains complete authored India roles when closing only reorders unordered skills', async () => {
  const io = replay({ edit(url, html, pass) {
    if (url !== firstRole || pass !== 2) return html
    const list = /<ul class="list-disc pl-5 space-y-1">((?:<li>[^<]*<\/li>)+)<\/ul>/.exec(html)
    assert.ok(list, 'The captured primary skills list is available')
    const skills = list[1].match(/<li>[^<]*<\/li>/g)
    assert.ok(skills.length > 1)
    return html.replace(list[0], list[0].replace(list[1], skills.reverse().join('')))
  } })
  const jobs = await io.promise
  assert.equal(io.requests.length, 14)
  assert.equal(jobs.length, 4)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.closingReconciled, true)
  assert.deepEqual(audit.heldRecords.map(row => row.title), ['Sales team lead', 'Travel Consultant - Jaipur'])
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete
    && !job.activeApplyVerified && !job.sourceApplicationQualificationComplete))
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('Pickyourtrail holds a role whose actual required skill changes at closing', async () => {
  const io = replay({ edit: (url, html, pass) => url === firstRole && pass === 2
    ? html.replace(firstSkill, '<li>Changed role skill</li>') : html })
  const jobs = await io.promise
  assert.equal(jobs.length, 3)
  assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row => row.url === firstRole
    && row.holds.includes('closing role details changed')))
})

test('Pickyourtrail rejects a foreign role route before dispatching a role request', async () => {
  const io = replay({ edit: (url, html) => url === entry
    ? html.replace('href="/careers/details/', 'href="https://elsewhere.example/careers/details/') : html })
  await assert.rejects(io.promise, /Unqualified or duplicate public role route/)
  assert.deepEqual(io.requests, [entry])
})

test('Pickyourtrail stops a denied role response at the first exact detail', async () => {
  const io = replay({ deny: true })
  await assert.rejects(io.promise, error => error.status === 403 && error.failureKind === 'blocked_or_access_denied')
  assert.deepEqual(io.requests, [entry, firstRole])
})
