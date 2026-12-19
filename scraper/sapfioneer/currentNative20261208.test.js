import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {analyzePublishableJobs} from '../../scraper-support/utils/publishableJobMetrics.js'
import {createCatalogScraper, getScraperCatalog} from '../../scraper-support/providers/index.js'

const fixture = name => JSON.parse(gunzipSync(readFileSync(new URL('../../scraper-support/tests/fixtures/' + name, import.meta.url))))
const current = fixture('sapfioneerWorkableComplete20261208.json.gz')
current.packets = current.logicalPackets
const legacy = fixture('sapfioneerWorkable20261208.json.gz')
const decode = packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
}
for (const packet of [...current.packets, ...legacy.packets]) decode(packet)
const firstDetail = current.packets.find(packet => packet.requestedUrl.includes('/api/v2/'))
const changedShortcode = JSON.parse(decode(firstDetail)).shortcode
const legacyDetails = legacy.packets.filter(packet => packet.requestedUrl.includes('/api/v2/')).map(packet => JSON.parse(decode(packet)))

async function execute({mutateJson, mutatePage, registered = false, sourceOptions = {}, onRead} = {}) {
  const used = new Set(), calls = [], unexpected = [], legacyFallbacks = []
  const load = async (url, init = {}) => {
    url = String(url)
    const method = init.method || 'GET', body = init.body || null
    const index = current.packets.findIndex((packet, index) => !used.has(index)
      && packet.requestedUrl === url && packet.method === method && packet.body === body)
    let packet
    if (index >= 0) { used.add(index); packet = current.packets[index] }
    else if (!current.packets.some(packet => packet.requestedUrl === url && packet.method === method)) {
      packet = legacy.packets.find(packet => packet.requestedUrl === url && packet.method === method)
      if (packet) {
        legacyFallbacks.push(url)
        // Original registered reader only: this is the captured legacy
        // homepage301 followed by its actual canonical200 body. New reader
        // tests require zero legacy fallbacks and use explicit logical maps.
        if (url === 'https://www.fioneer.com/' && packet.status === 301) {
          packet = legacy.packets.find(row => row.requestedUrl === 'https://www.sapfioneer.com/' && row.status === 200)
        }
      }
    }
    if (!packet) { unexpected.push(url); throw Error('No uncaptured source acquisition is permitted') }
    calls.push({url, method, index})
    const context = {url, method, index, phase: index >= 24 ? 'closing' : 'opening'}
    if (onRead) await onRead(context, init)
    let text = decode(packet)
    if (/json/.test(packet.contentType) && mutateJson) {
      const data = JSON.parse(text)
      mutateJson(data, context)
      text = JSON.stringify(data)
    } else if (/html/.test(packet.contentType) && mutatePage) text = mutatePage(text, context)
    return {status: packet.status, url: packet.url, html: text}
  }
  const options = {...sourceOptions, now: () => current.sourceClock,
    fetchPage: load, fetchJson: async (url, init) => JSON.parse((await load(url, init)).html)}
  const jobs = await (registered
    ? createCatalogScraper(getScraperCatalog().find(provider => provider.source === 'sapfioneer')).run(options)
    : run(options))
  assert.deepEqual(unexpected, [])
  return {jobs, calls, legacyFallbacks}
}

test('SAP Fioneer reconciles the complete current cursor inventory and retains both full native snapshots without a callback', async () => {
  const {jobs, calls, legacyFallbacks} = await execute()
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'complete-inventory')
  assert.equal(inventory.listingComplete, true)
  assert.equal(inventory.reportedTotal, 86)
  assert.equal(inventory.indiaFacetCount, 13)
  assert.equal(jobs.length, 13)
  assert.equal(analyzePublishableJobs(jobs, {now: new Date(current.sourceClock)}).eligibleJobs.length, 12)
  assert.equal(calls.length, 48)
  assert.equal(calls.filter(call => call.method === 'POST').length, 18)
  assert.deepEqual(legacyFallbacks, [])
  const audit = jobs.nativeCollectionEvidence
  assert.equal(audit.configuredPublicInventoryComplete, true)
  assert.equal(audit.companyGlobalTotal, null)
  assert.equal(audit.companyIndiaTotal, null)
  for (const phase of ['opening', 'closing']) {
    assert.equal(audit[phase].records.length, 86)
    assert.equal(audit[phase].details.length, 13)
    assert.equal(audit[phase].officialPages.length, 1)
    assert.equal(audit[phase].officialPages[0].html, decode(current.packets[0]))
    assert.equal(audit[phase].account.name, 'SAP Fioneer')
  }
  for (const job of jobs) {
    const old = legacyDetails.find(detail => String(detail.id) === job.jobId)
    assert.ok(old, 'Keep numeric source identity from the existing registered reader')
    assert.equal(job.sourceUrl, 'https://apply.workable.com/j/' + old.shortcode)
    assert.equal(job.applyUrl, job.sourceUrl)
    assert.equal(job.link, job.sourceUrl)
    assert.equal(job.country, 'India')
    assert.equal(job.sourceScopeComplete, true)
    assert.equal(job.lifecycleCleanupAllowed, true)
    assert.equal(job.nativeSourceRecord.shortcode, old.shortcode)
    assert.equal(job.nativeSourceRecord.description, old.description)
  }
})

test('the registered SAP Fioneer entry point preserves the complete native audit without a callback', async () => {
  const {jobs} = await execute({registered: true})
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.opening.records.length, 86)
  assert.equal(jobs.nativeCollectionEvidence.closing.details.length, 13)
  assert.ok(jobs.every(job => job.sourceScopeComplete === true && job.lifecycleCleanupAllowed === true))
})

test('SAP Fioneer holds a role whose own closing content changes and keeps its complete native evidence', async () => {
  const {jobs} = await execute({mutateJson: (value, context) => {
    if (context.phase === 'closing' && context.url.includes('/api/v2/') && value.shortcode === changedShortcode) {
      value.description += '<p>Controlled changed publisher criteria.</p>'
    }
  }})
  assert.equal(jobs.length, 12)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(jobs.nativeCollectionEvidence.closing.details.length, 13)
  assert.ok(jobs.every(job => job.nativeSourceRecord.shortcode !== changedShortcode && job.lifecycleCleanupAllowed === false))
})

test('SAP Fioneer holds changed own native employment fields outside the description projection', async () => {
  const {jobs} = await execute({mutateJson: (value, context) => {
    if (context.phase === 'closing' && context.url.includes('/api/v2/') && value.shortcode === changedShortcode) {
      value.salary_from = (value.salary_from || 0) + 1000
    }
  }})
  assert.equal(jobs.length, 12)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(jobs.nativeCollectionEvidence.closing.details.length, 13)
  assert.ok(jobs.every(job => job.nativeSourceRecord.shortcode !== changedShortcode))
})

test('SAP Fioneer rejects a changed reciprocal native account identity', async () => {
  await assert.rejects(execute({mutateJson: (value, context) => {
    if (context.url.endsWith('/api/v1/accounts/fioneer')) value.uid = 'controlled-unrelated-account'
  }}), /native account\/employer\/reciprocal website identity changed/)
})

test('SAP Fioneer requires the current active full-board handoff on its configured corporate careers page', async () => {
  await assert.rejects(execute({mutatePage: html => html.replaceAll('https://apply.workable.com/fioneer', 'https://apply.workable.com/another-employer')}),
    /active full-board careers handoff unavailable/)
})

test('SAP Fioneer supports current title updates without pinning the captured vacancy text', async () => {
  const update = row => { if (row.shortcode === changedShortcode) row.title += ' - Current revision' }
  const {jobs} = await execute({mutateJson: value => {
    if (Array.isArray(value.results)) value.results.forEach(update)
    else update(value)
  }})
  assert.equal(jobs.length, 13)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.ok(jobs.some(job => job.nativeSourceRecord.shortcode === changedShortcode && job.title.endsWith(' - Current revision')))
})

const isBudgetError = budget => error => error.name === 'WorkableEmployerBudgetError'
  && error.failureKind === 'coverage_gap' && error.abortRetries === true
  && error.sourceScopeComplete === false && error.lifecycleCleanupAllowed === false && error.budget === budget

test('SAP Fioneer stops at the existing caller request limit before starting another native read', async () => {
  const reads = []
  await assert.rejects(execute({sourceOptions: {maxRequests: 1}, onRead: context => reads.push(context)}), isBudgetError('maxRequests'))
  assert.equal(reads.length, 1)
})

test('SAP Fioneer shares the caller request limit across both inventory snapshots', async () => {
  const reads = []
  await assert.rejects(execute({registered: true, sourceOptions: {maxRequests: 26}, onRead: context => reads.push(context)}), isBudgetError('maxRequests'))
  assert.equal(reads.length, 26)
  assert.equal(reads.at(-1).phase, 'closing')
})

test('SAP Fioneer stops before inspecting more distinct native details than the caller permits', async () => {
  const details = []
  await assert.rejects(execute({sourceOptions: {maxDetails: 1}, onRead: context => {
    if (context.url.includes('/api/v2/')) details.push(context.url)
  }}), isBudgetError('maxDetails'))
  assert.equal(details.length, 1)
})

test('SAP Fioneer can reconcile closing rechecks within the exact request and distinct-detail limits', async () => {
  const {jobs, calls} = await execute({sourceOptions: {maxRequests: 48, maxDetails: 13}})
  assert.equal(calls.length, 48)
  assert.equal(jobs.length, 13)
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
})

test('SAP Fioneer enforces the caller source deadline during an in-flight native read', {timeout: 5000}, async () => {
  let reads = 0
  await assert.rejects(execute({sourceOptions: {sourceTimeoutMs: 10}, onRead: async (_context, init) => {
    reads++
    await delay(50, undefined, {signal: init.signal})
  }}), isBudgetError('sourceTimeoutMs'))
  assert.equal(reads, 1)
})

test('SAP Fioneer keeps one default source deadline through the closing snapshot', async t => {
  const deadline = new AbortController(), originalTimeout = AbortSignal.timeout, timeoutCalls = [], reads = []
  t.mock.method(AbortSignal, 'timeout', ms => {
    timeoutCalls.push(ms)
    return ms === 90000 ? deadline.signal : originalTimeout(ms)
  })
  await assert.rejects(execute({onRead: context => {
    reads.push(context)
    if (context.phase === 'closing') deadline.abort(new Error('Controlled whole-source deadline'))
  }}), isBudgetError('sourceTimeoutMs'))
  assert.deepEqual(timeoutCalls, [90000])
  assert.equal(reads.length, 25)
})

test('SAP Fioneer enforces a monotonic elapsed deadline before its abort timer dispatches', async t => {
  let elapsed = 0, reads = 0, requestSignal
  t.mock.method(performance, 'now', () => elapsed)
  await assert.rejects(execute({sourceOptions: {sourceTimeoutMs: 1000}, onRead: (_context, init) => {
    reads++
    requestSignal = init.signal
    elapsed = 1001
  }}), isBudgetError('sourceTimeoutMs'))
  assert.equal(reads, 1)
  assert.equal(requestSignal.aborted, false, 'The monotonic bound applies before timer dispatch')
})

test('SAP Fioneer preserves an opaque caller abort reason and starts no later native read', async () => {
  const controller = new AbortController(), reason = Object.freeze(Object.create(null)), reads = []
  let caught = false
  try {
    await execute({sourceOptions: {signal: controller.signal}, onRead: context => {
      reads.push(context)
      controller.abort(reason)
    }})
  } catch (error) { caught = true; assert.equal(error, reason) }
  assert.equal(caught, true)
  assert.equal(reads.length, 1)
})

test('SAP Fioneer rejects invalid legacy budget values before acquiring any page', async () => {
  for (const sourceOptions of [{maxRequests: 0}, {maxRequests: 129}, {maxDetails: 0}, {maxDetails: 81},
    {maxPages: 0}, {maxPages: 25}, {sourceTimeoutMs: 0}, {sourceTimeoutMs: 180001}]) {
    let reads = 0
    await assert.rejects(execute({sourceOptions, onRead: () => reads++}), /Invalid recruitment limit:/)
    assert.equal(reads, 0)
  }
})
