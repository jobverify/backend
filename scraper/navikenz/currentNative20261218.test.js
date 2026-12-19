import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { run } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const root = 'https://navikenz.com/careers/'
const listing = 'https://navikenz.com/opportunity/'
const second = listing + '?paged=2'
const role = slug => `https://navikenz.com/opportunities/${slug}/`
const head = '<title>Careers at Navikenz</title><meta property="og:site_name" content="Navikenz">'
const description = '<p>Design and maintain production software systems. Review architecture, implement reliable APIs, and collaborate with engineers to deliver customer projects.</p>'
const card = (slug, title, location) => `<li class="job-card__item"><div class="job-card__item__header"><h4>${title}</h4><p class="s-text">Full-Time / ${location}, / / Engineering</p></div><a href="${role(slug)}">More Details</a></li>`
const listPage = (cards, links = '') => head + '<div id="jobs-head">3 job(s) displayed.</div><ul id="jobs-render-all">' + cards + '</ul><div class="pagination">' + links + '</div>'
const detail = (slug, title, location, id) => head + `<link rel="canonical" href="${role(slug)}"><body class="single-opportunities postid-${id}"><section class="op-banner"><h1>${title}</h1><p>Full-Time / ${location} / / Engineering</p><a href="https://mydreamjob.navikenz.ai/?role=${encodeURIComponent(title)}">Apply</a></section><div class="job-content">${description}</div></body>`
const pages = () => new Map([
  ['https://navikenz.com/', head + `<a href="${root}">Careers</a>`],
  [root, head + `<a href="${listing}">Opportunity</a>`],
  [listing, listPage(card('engineer', 'Software Engineer', 'Bangalore, Noida') + card('foreign', 'Account Manager', 'London'), `<a href="${second}">2</a>`)],
  [second, listPage(card('architect', 'Technical Architect', 'Chennai'), `<a href="${listing}">1</a>`)],
  [role('engineer'), detail('engineer', 'Software Engineer', 'Bangalore Noida', 42)],
  [role('architect'), detail('architect', 'Technical Architect', 'Chennai', 43)],
  [role('foreign'), detail('foreign', 'Account Manager', 'London', 44)],
])
const collect = async (responses = pages(), options = {}) => {
  const calls = []
  const jobs = await run({ ...options, fetchPage: async url => {
    calls.push(url)
    if (new URL(url).origin === 'https://mydreamjob.navikenz.ai') return { status: 200, url, html: head }
    assert.ok(responses.has(url), 'Only current declared pages may be fetched: ' + url)
    return { status: 200, url, html: responses.get(url) }
  } })
  return { jobs, calls }
}

test.beforeEach(t => t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected live request')))

test('Navikenz reads all declared card pages and full India role descriptions', async () => {
  const { jobs, calls } = await collect()
  assert.deepEqual(jobs.map(job => job.title), ['Software Engineer', 'Technical Architect'])
  assert.equal(jobs[0].sourceDescription, description)
  assert.equal(jobs[0].country, null)
  assert.equal(jobs[0].sourceCountryInferred, true)
  assert.equal(jobs[0].inferredCountry, 'India')
  assert.equal(jobs[0].jobId, '42')
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.ok(!calls.includes(role('foreign')))
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 3)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Navikenz refuses a total that no longer reconciles with declared pagination', async () => {
  const data = pages()
  data.set(second, data.get(second).replace(card('architect', 'Technical Architect', 'Chennai'), ''))
  await assert.rejects(collect(data), /inventory|count|pagination/i)
})

test('Navikenz refuses a detail that no longer belongs to its listed role', async () => {
  const data = pages()
  data.set(role('engineer'), detail('engineer', 'Unrelated Position', 'Bangalore Noida', 42))
  await assert.rejects(collect(data), /title|identity/i)
})

test('Navikenz rejects duplicate native role IDs across different detail URLs', async () => {
  const data = pages()
  data.set(role('architect'), data.get(role('architect')).replace('postid-43', 'postid-42'))
  await assert.rejects(collect(data), /duplicate native role identity/i)
})

test('Navikenz keeps unknown location scope unresolved', async () => {
  const data = pages()
  data.set(listing, data.get(listing).replace('London,', 'Worldwide,'))
  const { jobs } = await collect(data)
  assert.equal(jobs.length, 2)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.match(readInventoryEvidence(jobs).reason, /location/)
})

test('Navikenz does not classify an empty native city list as foreign', async () => {
  const data = pages()
  data.set(listing, data.get(listing).replace('London,', ','))
  const { jobs } = await collect(data)
  assert.equal(jobs.length, 2)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.match(readInventoryEvidence(jobs).reason, /location/)
})

test('Navikenz does not follow undeclared foreign application destinations', async () => {
  const data = pages()
  data.set(role('engineer'), data.get(role('engineer')).replace('mydreamjob.navikenz.ai', 'unrelated.test'))
  await assert.rejects(collect(data), /application|apply/i)
})

test('Navikenz preserves caller cancellation before any public reads', async () => {
  const controller = new AbortController(), reason = Object.freeze({ cancelled: 'caller' })
  controller.abort(reason)
  await assert.rejects(collect(pages(), { signal: controller.signal }), error => error === reason)
})

test('Navikenz ignores unrelated navigation while locating its advertised inventory', async () => {
  const data = pages()
  data.set(root, data.get(root) + '<a href="mailto:careers@navikenz.com">Email us</a><a href="#top">Top</a>')
  const { jobs } = await collect(data)
  assert.equal(jobs.length, 2)
})

test('Navikenz accepts repeated matching publisher metadata but rejects a conflicting publisher', async () => {
  const data = pages()
  data.set(root, data.get(root) + '<meta property="og:site_name" content="Navikenz">')
  assert.equal((await collect(data)).jobs.length, 2)
  data.set(root, data.get(root) + '<meta property="og:site_name" content="Unrelated Employer">')
  await assert.rejects(collect(data), /publisher identity/)
})

test('Navikenz follows only the same-page WordPress pagination canonical redirect', async () => {
  const data = pages(), canonical = listing + 'page/2/', calls = []
  const response = (url, html, status = 200, headers = {}) => Object.defineProperty(new Response(html, { status, headers }), 'url', { value: url })
  const jobs = await run({ fetchImpl: async url => {
    calls.push(url)
    if (url === second) return response(url, '', 301, { location: canonical })
    return response(url, data.get(url === canonical ? second : url))
  } })
  assert.equal(jobs.length, 2)
  assert.ok(calls.includes(canonical))
  let redirected = false
  await assert.rejects(run({ fetchImpl: async url => {
    if (url === second) return response(url, '', 301, { location: 'https://unrelated.test/jobs' })
    if (url.startsWith('https://unrelated.test')) redirected = true
    return response(url, data.get(url))
  } }), /redirect/)
  assert.equal(redirected, false)
})

test('a current listed role remains bound when its noindex page omits optional canonical metadata', async () => {
  const data = pages()
  data.set(role('engineer'), data.get(role('engineer')).replace(`<link rel="canonical" href="${role('engineer')}">`, '<meta name="robots" content="noindex, follow">'))
  assert.equal((await collect(data)).jobs.length, 2)
  data.set(role('engineer'), data.get(role('engineer')) + '<link rel="canonical" href="https://unrelated.test/job">')
  await assert.rejects(collect(data), /canonical identity/)
})

test('Navikenz safely encodes a native application title containing an unencoded ampersand', async () => {
  const data = pages(), title = 'Data Engineer (Flink & Iceberg)'
  data.set(listing, data.get(listing).replace('Software Engineer', title))
  const authored = 'https://mydreamjob.navikenz.ai/?role=' + title
  data.set(role('engineer'), detail('engineer', title, 'Bangalore Noida', 42)
    .replace(encodeURIComponent(title), title))
  const { jobs } = await collect(data)
  assert.equal(new URL(jobs[0].applyUrl).searchParams.get('role'), title)
  assert.deepEqual([...new URL(jobs[0].applyUrl).searchParams.keys()], ['role'])
  assert.equal(jobs[0].nativeSourceRecord.authoredApplication, authored)
  data.set(role('engineer'), data.get(role('engineer')).replace(authored, authored + '&redirect=unrelated'))
  await assert.rejects(collect(data), /application destination/)
})

for (const [label, page, selector] of [
  ['listing card', listing, '.job-card__item'],
  ['detail description', role('engineer'), '.job-content'],
  ['application', role('engineer'), '.op-banner a'],
]) test('Navikenz rejects stylesheet-hidden ' + label + ' evidence', async () => {
  const data = pages()
  data.set(page, data.get(page) + `<style>${selector}{display:none}</style>`)
  await assert.rejects(collect(data), /count|description|application/i)
})

test('Navikenz cancels an injected page reader that does not settle', async () => {
  const controller = new AbortController(), reason = Object.freeze({ cancelled: 'in-flight' })
  const pending = run({ signal: controller.signal, fetchPage: () => new Promise(() => {}) })
  controller.abort(reason)
  const result = await Promise.race([
    pending.then(() => ({ resolved: true }), error => ({ error })),
    new Promise(resolve => setTimeout(() => resolve({ timedOut: true }), 100)),
  ])
  assert.equal(result.error, reason)
})

test('Navikenz retains all raw native cards and reconciles a closing inventory', async () => {
  const { jobs, calls } = await collect()
  assert.equal(calls.filter(url => url === listing).length, 2)
  assert.equal(calls.filter(url => url === second).length, 2)
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.records.length, 3)
  assert.ok(audit.records.some(row => row.url === role('foreign') && row.rawHtml.includes('London')))
  assert.equal(audit.openingPages.length, 2)
  assert.equal(audit.closingPages.length, 2)
  assert.equal(audit.lifecycleCleanupAllowed, false)
})

test('Navikenz rejects a changed closing inventory before returning roles', async () => {
  const data = pages(), counts = new Map()
  await assert.rejects(run({ fetchPage: async url => {
    const count = (counts.get(url) || 0) + 1
    counts.set(url, count)
    const html = url === listing && count > 1 ? data.get(url).replace('Software Engineer', 'Changed Engineer') : data.get(url)
    return { status: 200, url, html }
  } }), /closing inventory/)
})

test('the registered Navikenz reader replays current public responses and preserves inferred country and raw audit', async () => {
  const { getScraperCatalog, decorateJobsWithProviderMetadata } = await import('../../scraper-support/providers/index.js')
  const provider = getScraperCatalog().find(entry => entry.source === 'navikenz')
  assert.equal(provider.modulePath, fileURLToPath(new URL('./script.js', import.meta.url)))
  assert.equal(provider.parser, 'navikenz-current-native')
  assert.equal(provider.lifecycleCleanupAllowed, false)
  const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261218.json.gz', import.meta.url))))
  const queues = new Map()
  for (const row of fixture.responses) {
    if (!queues.has(row.requestedUrl)) queues.set(row.requestedUrl, [])
    queues.get(row.requestedUrl).push(row)
  }
  const jobs = await run({ fetchImpl: async url => {
    const row = queues.get(url)?.shift()
    assert.ok(row, 'No guessed or unrecorded public URL: ' + url)
    return Object.defineProperty(new Response(row.html, { status: row.status, headers: row.headers }), 'url', { value: row.url })
  } })
  assert.equal(jobs.length, 19)
  assert.ok([...queues.values()].every(rows => rows.length === 0))
  const decorated = decorateJobsWithProviderMetadata(jobs, provider)
  assert.equal(decorated[0].country, null)
  assert.equal(decorated[0].sourceCountryInferred, true)
  assert.equal(decorated.nativeCollectionEvidence.records.length, 23)
  assert.equal(readInventoryEvidence(decorated).listingComplete, true)
  assert.equal(sourceLifecycleCleanupForbidden(decorated), true)
})
