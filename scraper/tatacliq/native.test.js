import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { createTataCliqScraper } from './script.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const careers = 'https://www.tatacliq.com/careers'
const response = (body, { status = 200, url = careers } = {}) => ({ status, url, text: async () => body })
const gap = error => {
  assert.equal(error.code, 'TATACLIQ_COVERAGE_GAP')
  assert.equal(error.sourceListingComplete, false)
  assert.equal(error.inventoryEvidence.status, 'coverage-gap')
  assert.equal(error.inventoryEvidence.firstParty, false)
  assert.equal(error.inventoryEvidence.listingComplete, false)
  assert.equal(error.inventoryEvidence.reportedTotal, null)
  assert.equal(error.inventoryEvidence.indiaFacetCount, null)
  return true
}

test('TataCliq unavailable careers never certifies empty inventory', async () => {
  await assert.rejects(createTataCliqScraper().run({ fetchImpl: async () => response('Bad Gateway', { status: 502 }) }), gap)
})

test('unknown careers markup, generic no-jobs text and Tata Digital redirects remain coverage gaps', async () => {
  for (const fixture of [response('<h1>TataCliq Careers</h1>'), response('<h1>No jobs available</h1>'), response('<h1>Tata Digital Careers</h1>', { url: 'https://www.tatadigital.com/careers' })]) {
    await assert.rejects(createTataCliqScraper().run({ fetchImpl: async () => fixture }), gap)
  }
})

test('one aggregate deadline aborts a noncooperative fetch and body', async () => {
  for (const bodyHangs of [false, true]) {
    let signal
    const start = Date.now()
    await assert.rejects(createTataCliqScraper().run({ timeoutMs: 25, fetchImpl: async (url, options) => {
      assert.equal(url, careers)
      signal = options.signal
      return bodyHangs ? { status: 200, url: careers, text: () => new Promise(() => {}) } : new Promise(() => {})
    } }), error => gap(error) && /timeout/i.test(error.message))
    assert.equal(signal.aborted, true)
    assert.ok(Date.now() - start < 1000)
  }
})

test('caller cancellation rejects promptly without starting an already cancelled request', async () => {
  const controller = new AbortController()
  const reason = new Error('caller cancellation')
  controller.abort(reason)
  let calls = 0
  await assert.rejects(createTataCliqScraper().run({ signal: controller.signal, fetchImpl: async () => { calls++; return response('') } }), error => error === reason)
  assert.equal(calls, 0)
})

test('caller cancellation aborts an in-flight noncooperative transport', async () => {
  const controller = new AbortController()
  let requestSignal
  const pending = createTataCliqScraper().run({ signal: controller.signal, fetchImpl: async (_, options) => {
    requestSignal = options.signal
    return new Promise(() => {})
  } })
  const reason = new Error('in-flight caller cancellation')
  controller.abort(reason)
  await assert.rejects(pending, error => error === reason)
  assert.equal(requestSignal.aborted, true)
})

test('oversized timeout rejects before a request or timer overflow', async () => {
  let calls = 0
  await assert.rejects(createTataCliqScraper().run({ timeoutMs: 2 ** 32, fetchImpl: async () => { calls++; return response('') } }), gap)
  assert.equal(calls, 0)
})

test('TLS transport failure preserves the cause without producing inventory', async () => {
  const failure = Object.assign(new Error('certificate has expired'), { code: 'CERT_HAS_EXPIRED' })
  await assert.rejects(createTataCliqScraper().run({ fetchImpl: async () => { throw failure } }), error => {
    gap(error)
    assert.equal(error.cause, failure)
    assert.equal(error.inventoryEvidence.pagesFetched, 0)
    return true
  })
})

const syntheticNativeBoard = ({ deniedAt, mismatchedId } = {}) => {
  const client = 'https://www.tatacliq.com/client.1deb3f5808d9.js'
  const cms = 'https://apimw.tatacliq.com/content-aggregator-service/v1/pages/landing/custom/careers'
  const api = 'https://cliqonnect.darwinbox.in/ms/candidateapi/'
  const config = api + 'getCompanyConfig?is_preview=false&companyId=main'
  const rows = ['a123', 'a124', 'a125'].map((id, i) => ({
    id, title: `Engineering Role ${i + 1}`, parent_company_id: '', internal_job_code: `JR-${i + 1}`,
    country: 'India', officelocations_without_area: ['Bengaluru, India'],
    jd: '<p>Maintain the systems that handle product inventory data and build monitoring that helps store teams diagnose recurring issues.</p>',
  }))
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(url)
    if (url === deniedAt) return response('Forbidden', { status: 403, url })
    if (url === careers) return response('TATACLIQ-WEB-APP <script src="/client.1deb3f5808d9.js"></script>')
    if (url === client) return response('https://apimw.tatacliq.com/content-aggregator-service /v1/pages/landing/custom/ "x-tenant-id":"beaute"', { url })
    if (url === cms) {
      return response(JSON.stringify({ title: 'careers', store: 'fashion', results: [{
        postType: 'CommercePostTextComponent', content: { isHtmlContent: true,
          htmlContent: '<p>Tata UniStore Limited (TUL) owns and operates Tata CLiQ Fashion and Tata CLiQ Luxury</p>' +
            '<a href="https://cliqonnect.darwinbox.in/ms/candidate/careers">Careers</a>',
        },
      }] }), { url })
    }
    if (url === config) return response(JSON.stringify({ status: 'success', message: { company: {
      company_name: 'Tata Unistore Limited', subdomain: 'cliqonnect', tenant_id: '310', allJobsCount: rows.length,
    } } }), { url })
    if (url === api + 'job/newfilters?companyId=main') return response('{"status":"success","message":{"location":[]}}', { url })
    if (url === api + 'job/alljobs?companyId=main') return response(JSON.stringify({ status: 'success', data: rows, job_counts: rows.length }), { url })
    const row = rows.find(role => url === api + 'job/' + role.id + '?companyId=main')
    assert.ok(row, `Unexpected native URL ${url}`)
    const detail = row.id === mismatchedId ? { ...row, title: 'Different role' } : row
    return response(JSON.stringify({ status: 'success', message: { job: [detail] } }), { url })
  }
  return { calls, fetchImpl }
}

test('TataCliq identifies the published tenant handoff when its inventory denies access', async () => {
  const config = 'https://cliqonnect.darwinbox.in/ms/candidateapi/getCompanyConfig?is_preview=false&companyId=main'
  const { calls, fetchImpl } = syntheticNativeBoard({ deniedAt: config })
  await assert.rejects(createTataCliqScraper().run({ fetchImpl }), error => {
    assert.equal(error.httpStatus, 403)
    assert.equal(error.abortRetries, true)
    assert.equal(classifyScraperError(error).failureKind, 'blocked_or_access_denied')
    assert.equal(error.inventoryEvidence.firstParty, true)
    assert.equal(error.inventoryEvidence.listingComplete, false)
    return true
  })
  assert.equal(calls.length, 4)
  assert.equal(calls.at(-1), config)
})

test('TataCliq retains independently verified India postings around a mismatched native detail', async () => {
  const { fetchImpl } = syntheticNativeBoard({ mismatchedId: 'a124' })
  const jobs = await createTataCliqScraper().run({ fetchImpl })
  assert.deepEqual(jobs.map(job => job.jobId), ['a123', 'a125'])
  assert.ok(jobs.every(job => job.country === 'India' && job.sourceDetailComplete && !job.sourceListingComplete))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('TataCliq stops at a denied detail and retains India postings already verified', async () => {
  const detail = 'https://cliqonnect.darwinbox.in/ms/candidateapi/job/a124?companyId=main'
  const { calls, fetchImpl } = syntheticNativeBoard({ deniedAt: detail })
  const jobs = await createTataCliqScraper().run({ fetchImpl })
  assert.deepEqual(jobs.map(job => job.jobId), ['a123'])
  assert.equal(calls.at(-1), detail)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.match(readInventoryEvidence(jobs).reason, /HTTP 403/)
})

test('import with --dry-run does not invoke network or persistence', () => {
  const url = new URL('./script.js', import.meta.url).href
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `import fs from 'node:fs'; fs.writeFileSync=()=>{throw Error('unexpected persistence')}; process.argv.push('--dry-run'); globalThis.fetch=()=>{throw Error('unexpected network')}; await import(${JSON.stringify(url)}); console.log('safe import')`], { encoding: 'utf8', timeout: 3000 })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.trim(), 'safe import')
})

