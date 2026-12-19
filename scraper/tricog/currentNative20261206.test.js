import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { parseExpressionAt } from 'acorn'
import { run } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261206.json.gz', import.meta.url))))
const packets = fixture.parts.flatMap(part => part.packets)

const PAGE = 'https://tricog.com/careers/'
const LIST = 'https://tricog.zohorecruit.com/recruit/v2/public/Job_Openings?pagename=Careers&source=CareerSite'
const rows = JSON.parse(packets.find(p => p.url === LIST).body).data
const FIRST = rows[0].$url
const COMMON = fixture.parts.find(p => p.label === 'detail-clients').packets[0].url

function transport(change = body => body, extra = []) {
 const seen = []
 const fetchImpl = async (url, options = {}) => {
  assert.equal(options.method || 'GET', 'GET', 'only public reads')
  const packet = [...extra, ...packets].find(packet => packet.url === String(url))
  assert.ok(packet, `undeclared read: ${url}`)
  seen.push(String(url))
  const value = change(packet.body, String(url), seen.filter(u => u === String(url)).length)
  const response = new Response(typeof value === 'string' ? value : value.body, { status: typeof value === 'string' ? packet.status : value.status })
  Object.defineProperty(response, 'url', { value: typeof value === 'object' && value.responseURL || packet.responseURL })
  return response
 }
 return { seen, fetchImpl }
}

async function invoke(io, options = {}) {
  const originalFetch = globalThis.fetch
  globalThis.fetch = io.fetchImpl
  try {
    return await run({ fetchImpl: io.fetchImpl, sourceTimeoutMs: 5000, ...options })
  } finally {
    globalThis.fetch = originalFetch
  }
}

const mutateList = (body, change) => { const value = JSON.parse(body); change(value); return JSON.stringify(value) }
function mutateVariable(body, name, change) {
 const match = new RegExp('var ' + name + '\\s*=').exec(body)
 assert.ok(match)
 const node = parseExpressionAt(body, match.index + match[0].length, {ecmaVersion: 'latest'})
 function decode(n) {
  if(n.type === 'Literal') return n.value
  if(n.type === 'ArrayExpression') return n.elements.map(decode)
  if(n.type === 'ObjectExpression') return Object.fromEntries(n.properties.map(p => [p.key.name || p.key.value, decode(p.value)]))
  throw Error(n.type)
 }
 const value = name === 'jobs' ? JSON.parse(decode(node.arguments[0])) : decode(node)
 change(value)
 const replacement = name === 'jobs' ? 'JSON.parse(' + JSON.stringify(JSON.stringify(value)) + ')' : JSON.stringify(value)
 return body.slice(0, node.start) + replacement + body.slice(node.end)
}

test('current declared Tricog widget recovers four active India jobs from six records', async () => {
 const io = transport(), jobs = await invoke(io)
 assert.equal(jobs.length, 4, JSON.stringify(jobs.nativeCollectionEvidence?.heldRecords))
 assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
 assert.equal(sourceLifecycleCleanupForbidden(jobs), false)
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount, 6)
 assert.equal(jobs.nativeCollectionEvidence.activeNativeInventoryCount, 4)
 assert.equal(jobs.nativeCollectionEvidence.closedRecords.length, 2)
 assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords, [])
 assert.ok(jobs.every(job => job.countryCode === 'IN' && job.description.length > 600 && job.closingDate === null))
 assert.equal(jobs[0].postingDate, '2026-04-14')
 assert.equal(jobs.filter(job => job.title === 'Lead Full Stack Engineer').length, 2)
 assert.equal(new Set(jobs.map(job => job.jobId)).size, 4)
 assert.ok(jobs[0].description.includes('Director of Performance Marketing'))
 assert.equal(jobs[0].title, 'Lead, Performance Marketing')
 assert.equal(io.seen.filter(url => url === LIST).length, 2)
})

for (const [label, change] of [
 ['hidden widget', body => body.replace('id="rec_job_listing_div"', 'hidden id="rec_job_listing_div"')],
 ['different native tenant', body => body.replace('site:"https://tricog.zohorecruit.com"', 'site:"https://other.zohorecruit.com"')],
 ['additional native filter', body => body.replace('page_name:"Careers",', 'page_name:"Careers",extra_fields:["Country"],')],
 ['additional active srcdoc frame', body => body.replace('</body>', '<iframe srcdoc="Jobs"></iframe></body>')],
 ['additional active board link', body => body.replace('</body>', '<a href="https://other.example/jobs">Jobs</a></body>')],
 ['additional active board button', body => body.replace('</body>', '<button onclick="window.open(\'https://other.example/jobs\')">Jobs</button></body>')],
]) test(label + ' prevents a complete public scope claim', async () => {
 const io = transport((body, url) => url === PAGE ? change(body) : body)
 await assert.rejects(invoke(io), /widget|scope|handoff|link|configuration/)
 assert.deepEqual(io.seen, [PAGE])
})

test('inert alternate markup does not invent another current inventory', async () => {
 const io = transport((body, url) => url === PAGE ? body.replace('</body>', '<template><a href="https://other.example/jobs">Jobs</a><iframe src="https://other.example/jobs"></iframe></template></body>') : body)
 assert.equal((await invoke(io)).length, 4)
})

for(const client of fixture.parts.filter(p => ['declared-clients', 'detail-clients'].includes(p.label)).flatMap(p => p.packets)) test('changed controller ' + client.url.split('/').at(-1) + ' stops further reads', async () => {
 const io = transport((body, url) => url === client.url ? body + '\n// changed native controller' : body)
 await assert.rejects(invoke(io), /controller/)
 assert.equal(io.seen.at(-1), client.url)
})

for (const [label, change] of [
 ['duplicate role', data => data.data.push(data.data[0])],
 ['undeclared pagination', data => { data.info.more_records = true }],
 ['error envelope with an empty array', data => { data.code = 'error'; data.data = [] }],
 ['missing publication status', data => { delete data.data[0].Publish }],
 ['foreign detail host', data => { data.data[0].$url = data.data[0].$url.replace('tricog.zohorecruit.com', 'other.example') }],
]) test(label + ' cannot become verified inventory', async () => {
 const io = transport((body, url) => url === LIST ? mutateList(body, change) : body)
 await assert.rejects(invoke(io), /identity|pagination|inventory|publication|URL/)
 assert.equal(io.seen.some(url => url.startsWith('https://tricog.zohorecruit.com/jobs/')), false)
})

for (const [label, name, change, reason] of [
 ['missing country', 'jobs', data => { data[0].Country = null }, /country/],
 ['conflicting title', 'jobs', data => { data[0].Posting_Title = 'Different role' }, /identity/],
 ['hidden full description', 'jobs', data => { data[0].Job_Description = '<div hidden>' + data[0].Job_Description + '</div>' }, /description/],
 ['description missing required criteria', 'jobs', data => { data[0].Job_Description = '<p>' + 'This is general corporate marketing. '.repeat(30) + '</p>' }, /criteria/],
 ['future opening date', 'jobs', data => { data[0].Date_Opened = '2099-01-01' }, /date/],
 ['invalid calendar date', 'jobs', data => { data[0].Date_Opened = '2026-02-31' }, /date/],
 ['unknown new expiry', 'jobs', data => { data[0].validThrough = '2026-12-30' }, /expiry/],
 ['unpublished detail conflicting with listing', 'jobs', data => { data[0].Publish = false }, /publication/],
 ['different employer', 'meta', data => { data.org_info.company_name = 'Other Employer' }, /employer/],
 ['different detail URL', 'meta', data => { data.detail_url = 'https://other.example/jobs' }, /identity/],
 ['disabled detail block', 'portalPageJson', data => { data.detail.section.data[0].isenabled = false }, /rendering/],
]) test(label + ' retains the concrete record hold', async () => {
 const io = transport((body, url) => url === FIRST ? mutateVariable(body, name, change) : body)
 const jobs = await invoke(io)
 assert.equal(jobs.length, 3)
 assert.equal(readInventoryEvidence(jobs).status, 'discovery-only')
 assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords, null)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length, 1)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason, reason)
})

test('closed listing records need matching explicit read-only detail evidence', async () => {
 const io = transport((body, url) => url === rows[3].$url ? mutateVariable(body, 'jobs', data => { delete data[0].$read_only_job }) : body)
 const jobs = await invoke(io)
 assert.equal(jobs.length, 4)
 assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
 assert.equal(jobs.nativeCollectionEvidence.closedRecords.length, 1)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason, /lifecycle/)
})

test('benefits after an empty required-skills section cannot substitute for required criteria', async () => {
 const html = '<p>' + 'The engineer will develop reliable products and collaborate with teams. '.repeat(15) + '</p><h2>Required Skills &amp; Experience</h2><h2>Why Join Tricog</h2><ul>' + ['We offer flexible hours and a friendly workplace with opportunities to meet colleagues and develop your interests.', 'We offer health benefits and learning support to employees who contribute to our important healthcare mission.', 'We provide modern office equipment and collaborative workspaces along with social activities and wellbeing programs.'].map(text => '<li>' + text + '</li>').join('') + '</ul>'
 const io = transport((body, url) => url === rows[1].$url ? mutateVariable(body, 'jobs', data => { data[0].Job_Description = html }) : body)
 const jobs = await invoke(io)
 assert.equal(jobs.length, 3)
 assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason, /criteria/)
})

test('a changed active job initializer is not interpreted as the original data', async () => {
 const io = transport((body, url) => url === FIRST ? body.replace('</body>', '<script>jobs = [];</script></body>') : body)
 const jobs = await invoke(io)
 assert.equal(jobs.length, 3)
 assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason, /declaration|binding|initializer|mutation/)
})

test('hidden native job data cannot qualify a role', async () => {
 const io = transport((body, url) => url === FIRST ? body.replace(/<script([^>]*)>(\s*(?:(?!<\/script>)[\s\S])*?var jobs\s*=)/, '<script hidden$1>$2') : body)
 const jobs = await invoke(io)
 assert.equal(jobs.length, 3)
 assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

for (const retainedOnly of [false, true]) test(retainedOnly ? 'only confirmed closed retained records prove no active India jobs' : 'a successful unfiltered current empty response proves zero', async () => {
 const io = transport((body, url) => url === LIST ? mutateList(body, data => { data.data = retainedOnly ? data.data.filter(row => !row.Publish) : [] }) : body)
 const jobs = await invoke(io)
 assert.equal(jobs.length, 0)
 assert.equal(readInventoryEvidence(jobs).status, 'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs), false)
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount, retainedOnly ? 2 : 0)
})

test('the closing inventory must match the opening census', async () => {
 const io = transport((body, url, count) => url === LIST && count === 2 ? mutateList(body, data => data.data.pop()) : body)
 await assert.rejects(invoke(io), /closing/)
})

for(const status of [403, 429]) for(const denied of [FIRST, COMMON]) test(status + ' at ' + (denied === FIRST ? 'detail' : 'controller') + ' aborts before any later native read', async () => {
 const io = transport((body, url) => url === denied ? {body: 'Access unavailable', status} : body)
 await assert.rejects(invoke(io), error => error.abortRetries === true && (error.status === status || error.statusCode === status))
 assert.equal(io.seen.at(-1), denied)
})

test('cancellation before the source starts makes no request', async () => {
 const controller = new AbortController(); controller.abort()
 const io = transport()
 await assert.rejects(invoke(io, {signal: controller.signal}), /abort/i)
 assert.equal(io.seen.length, 0)
})

test('request and detail limits stop before an unbounded read', async () => {
 for(const options of [{maxRequests: 3}, {maxDetails: 3}]) {
  const io = transport()
  await assert.rejects(invoke(io, options), /bound/)
  assert.equal(io.seen.length, 3)
 }
})

test('a result limit retains the missing active records as holds', async () => {
 const jobs = await invoke(transport(), {maxJobs: 2})
 assert.equal(jobs.length, 2)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length, 2)
 assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('the native response URL cannot move to another employer', async () => {
 const io = transport((body, url) => url === FIRST ? {body, status: 200, responseURL: 'https://other.example/jobs'} : body)
 await assert.rejects(invoke(io), /response URL/)
 assert.equal(io.seen.at(-1), FIRST)
})

test('new declared roles are reconciled rather than hidden behind a fixed expected count', async () => {
 const next = {...rows[0], id: '729596000009999999', $url: rows[0].$url.replace(rows[0].id, '729596000009999999')}
 const first = packets.find(p => p.url === FIRST)
 let body = mutateVariable(first.body, 'jobs', data => { data[0].id = next.id })
 body = mutateVariable(body, 'meta', data => { data.detail_url = next.$url })
 const io = transport((body, url) => url === LIST ? mutateList(body, data => data.data.push(next)) : body, [{...first, url: next.$url, responseURL: next.$url, body}])
 const jobs = await invoke(io)
 assert.equal(jobs.length, 5)
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount, 7)
 assert.equal(sourceLifecycleCleanupForbidden(jobs), false)
})
