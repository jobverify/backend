import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { run, hasJobListShellSignal, buildJobListRequestBody } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { inventoryCleanupOptions } from '../../scraper-support/utils/scraperOutcome.js'
import { resolveZeroJobOutcome } from '../../scraper-support/runner.js'

// Four genuine, byte-preserved HTTP 200 pages from the current v2 capture.
// Only the final empty JSON is synthetic; it does not establish current vacancies.
const pages = [1, 2, 3, 4].map(index => fs.readFileSync(new URL('./fixtures/current-20261222/page-' + index + '.html', import.meta.url), 'utf8'))
const pageUrl = 'https://www.jmbaxi.com/career/job-list.html?home_action=home_search&home_department=Engineering'
const urls = ['https://www.jmbaxi.com/', 'https://www.jmbaxi.com/career/',
  'https://www.jmbaxi.com/career/job-search.html', pageUrl, pageUrl]
const body = 'action=joblist&search_by_text=&selectedDepartmentOpt%5B%5D=Engineering&page=1'
const init = 'var home_department = "Engineering";'
const singleQuote = pages[3].replace(init, "var home_department = 'Engineering';")
assert.notEqual(singleQuote, pages[3], 'The retained double-quoted declaration must be present')

function altered(search, replacement) {
  const changed = pages[3].replace(search, replacement)
  assert.notEqual(changed, pages[3], 'Every negative fixture must alter the retained producer')
  return changed
}

test('current retained job-list producer accepts its paired double-quoted Engineering declaration', () => {
  assert.equal(hasJobListShellSignal(pages[3]), true)
})
test('paired single quotes preserve the same Engineering authority', () => {
  assert.equal(hasJobListShellSignal(singleQuote), true)
})
test('wrong departments and malformed or mismatched quote declarations remain unqualified', () => {
  for (const declaration of [
    'var home_department = "Operations";',
    'var home_department = "Engineering and Operations";',
    'var home_department = \'Engineering";',
    'var home_department = "Engineering\';',
    'var home_department = &quot;Engineering&quot;;',
    'var another_department = "Engineering";',
  ]) assert.equal(hasJobListShellSignal(altered(init, declaration)), false, declaration)
})
test('current quote acceptance retains the existing title, headings, action and resume-link authority', () => {
  for (const [search, replacement] of [
    [/<title>Job List \| J M Baxi<\/title>/i, '<title>Unrelated publisher</title>'],
    [/Explore your future with J M Baxi Group/gi, 'Other publisher heading'],
    [/Thanks for checking out our job openings/gi, 'Other page description'],
    ["action: 'joblist'", "action: 'unrelated'"],
    [/https:\/\/jmbone\.darwinbox\.in\/ms\/candidate\/careers\/others\?apply=1/g, 'https://example.invalid/resume'],
  ]) assert.equal(hasJobListShellSignal(altered(search, replacement)), false)
})
test('the initial form body matches the retained jQuery array serialization', () => {
  assert.equal(buildJobListRequestBody(), body)
})
test('form arrays retain repeated bracketed fields and omit empty arrays without JSON strings', () => {
  assert.equal(buildJobListRequestBody({ searchByText: 'A&B', selectedDesignationOpt: ['Lead Engineer', 'Analyst'],
    selectedDepartmentOpt: ['Engineering', 'Operations'], selectedLocationOpt: [], page: 2 }),
  'action=joblist&search_by_text=A%26B&selectedDesignationOpt%5B%5D=Lead+Engineer&selectedDesignationOpt%5B%5D=Analyst&selectedDepartmentOpt%5B%5D=Engineering&selectedDepartmentOpt%5B%5D=Operations&page=2')
})

async function nativeCase(t, invoke, list = pages[3]) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = String(input), index = calls.length
    calls.push({ url, method: options.method || 'GET', body: options.body ?? null })
    assert(index < 5, 'No generic fallback or extra native request is allowed')
    assert(options.signal instanceof AbortSignal)
    if (index < 4) {
      assert.equal(url, urls[index]); assert.equal(options.method, undefined)
      return Object.defineProperty(new Response(index === 3 ? list : pages[index], {
        status: 200, headers: { 'content-type': 'text/html' },
      }), 'url', { value: url })
    }
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Referer, pageUrl)
    assert.equal(options.headers['Content-Type'], 'application/x-www-form-urlencoded; charset=UTF-8')
    return Object.defineProperty(new Response(JSON.stringify({ jobshtml: '<div class="no-data-found">No data found</div>',
      totalPages: 0, totalRecords: 0 }), { status: 200, headers: { 'content-type': 'application/json' } }), 'url', { value: url })
  })
  let jobs, error
  try { jobs = await invoke({ signal: AbortSignal.timeout(10000) }) } catch (caught) { error = caught }
  t.diagnostic(JSON.stringify({ calls, error: error ? { message: error.message, code: error.code } : null }))
  return { calls, jobs, error }
}

function assertCurrentRequest(result) {
  assert.equal(result.error, undefined)
  assert.deepEqual(result.calls, urls.map((url, index) => ({ url, method: index === 4 ? 'POST' : 'GET', body: index === 4 ? body : null })))
  assert.equal(result.jobs.length, 0)
  assert.equal(result.jobs.nativeCollectionEvidence.receipts.length, 5)
  assert(result.jobs.nativeCollectionEvidence.receipts.every(receipt => receipt.injected === false && receipt.bodyComplete === true))
}

test('the real native default consumes the genuine prefix and emits the current initial request', async t => {
  assertCurrentRequest(await nativeCase(t, run))
})
test('an accepted single-quote page posts to its complete document URL with the native form fields', async t => {
  assertCurrentRequest(await nativeCase(t, run, singleQuote))
})
test('the actual registered default preserves partial scope and blocks company cleanup', async t => {
  const providers = getScraperCatalog().filter(provider => provider.source === 'jmbaxiheavy')
  assert.equal(providers.length, 1)
  const provider = providers[0]
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.companyGlobalTotal, null); assert.equal(provider.companyIndiaTotal, null)
  assert.equal(provider.sourceScopeComplete, false); assert.equal(provider.lifecycleCleanupAllowed, false)
  const scraper = createCatalogScraper(provider)
  const result = await nativeCase(t, options => scraper.run(options))
  assertCurrentRequest(result)
  const evidence = readInventoryEvidence(result.jobs)
  assert.equal(evidence.status, 'discovery-only'); assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.reportedTotal, null); assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(resolveZeroJobOutcome({ provider }, result.jobs, []), 'blocked-zero')
  assert.deepEqual(inventoryCleanupOptions({ inventoryEvidence: evidence, detailHealth: { complete: true }, jobs: 0 }), { replaceExisting: false })
})
test('a wrong current department stops the native chain before any POST', async t => {
  const result = await nativeCase(t, run, altered(init, 'var home_department = "Operations";'))
  assert.equal(result.calls.length, 4)
  assert.equal(result.jobs, undefined)
  assert.equal(result.error.abortRetries, true)
  assert.equal(result.error.failureKind, 'parser_or_contract_error')
})
