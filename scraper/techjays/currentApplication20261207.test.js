import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const corporate = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-20261206.json.gz', import.meta.url))))
const applications = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-applications-20261207.json.gz', import.meta.url))))
const applicationUrl = 'https://hireflow.techjays.com/apply/rYqprW73sK24SvaLhoOKcA'
const transport = (edit = () => {}) => {
  const calls = [], counts = new Map()
  return { calls, fetchPage: async (url, init) => {
    init?.signal?.throwIfAborted()
    const index = counts.get(url) || 0
    counts.set(url, index + 1)
    calls.push(url)
    const row = corporate.responses.filter(row => row.requestedURL === url)[index]
      || applications.responses.filter(row => row.requestedUrl === url)[index]
    assert.ok(row, 'Only actual captured public entities may satisfy this transport: ' + url)
    const page = { url: row.responseUrl || row.url, status: row.status, html: Buffer.from(row.bodyBase64, 'base64').toString('utf8'), headers: { ...row.headers } }
    await edit(page, index, init)
    return page
  } }
}

test('complete published application criteria qualify four Techjays India descriptions', async () => {
  const io = transport()
  const jobs = await run({ fetchPage: io.fetchPage, onDiagnostic: () => {} })
  assert.deepEqual(jobs.map(job => job.requisitionId), ['22', '24', '31', '32'])
  assert.ok(jobs.every(job => job.sourceDetailComplete === true), 'Each full corporate description must include verified public application requirements')
  const proof = jobs[0].sourceNativeApplication
  assert.equal(proof.activationVerified, true)
  assert.equal(proof.allControlsQualified, true)
  assert.equal(proof.submitted, false)
  assert.deepEqual(proof.requirements.filter(field => field.required).map(field => field.id), ['apply-name', 'apply-email', 'apply-phone', 'apply-location', 'apply-resume'])
  assert.deepEqual(proof.acceptedResumeExtensions, ['.pdf', '.doc', '.docx'])
  assert.equal(proof.publishedResumeLimit, '5MB')
  assert.equal(proof.submissionUrl, 'https://hireflow.techjays.com/api/public/apply/rYqprW73sK24SvaLhoOKcA')
  assert.ok(proof.originalHTML.includes('aria-controls="apply-jd-panel"'))
  assert.ok(proof.completeDescription.includes('6–8 years of direct experience'))
  assert.equal(proof.closingQualified, true)
  assert.equal(io.calls.filter(url => url === applicationUrl).length, 2)
  assert.ok(jobs.every(job => job.sourceListingComplete === false && job.lifecycleCleanupAllowed === false))
})

test('application phone default never becomes a missing role workplace or missing criteria', async () => {
  const io = transport(), diagnostics = []
  const jobs = await run({ fetchPage: io.fetchPage, onDiagnostic: value => diagnostics.push(value) })
  const unknown = diagnostics[0].unknownJobs
  assert.deepEqual(unknown.map(job => job.requisitionId), ['33', '34'])
  for (const job of unknown) {
    assert.equal(job.country, null)
    assert.equal(job.sourceDescription, null)
    assert.equal(job.sourceDetailComplete, false)
    assert.equal(job.sourceNativeApplication.allControlsQualified, true)
    assert.equal(job.sourceNativeApplication.requirements.find(field => field.id === 'apply-phone-country').options[0].value, '+91')
  }
  assert.equal(jobs.length, 4)
  assert.equal(jobs.nativeCollectionEvidence.completeInventory, false)
})

test('registered current output reports its two unresolved roles as an explicit coverage gap', async () => {
  const io = transport()
  const jobs = await run({ fetchPage: io.fetchPage, onDiagnostic: () => {} })
  const evidence = readInventoryEvidence(jobs)
  assert.ok(evidence, 'The complete criteria repair must retain explicit incomplete inventory evidence')
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.listingComplete, false)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(evidence.reportedTotal, 6)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.pagesFetched, 60)
})

for (const [name, url, occurrence, change] of [
  ['a newly required screen', applicationUrl, 0, page => { page.html = page.html.replace('<form id="apply-form"', '<input name="license" required><form id="apply-form"') }],
  ['foreign application identity', applicationUrl, 0, page => { page.url = 'https://other.example/apply/rYqprW73sK24SvaLhoOKcA' }],
  ['changed description reveal', 'https://hireflow.techjays.com/static/apply.js?v=20260922-form-submit-motion', 0, page => { page.html = page.html.replace('jdPanel.hidden = expanded', 'jdPanel.hidden = true') }],
  ['closing application drift', applicationUrl, 1, page => { page.html = page.html.replace('name="location"', 'name="license"') }],
  ['denied application', applicationUrl, 0, page => { page.status = 403 }],
  ['a newly declared application program', applicationUrl, 0, page => { page.html += '<script src="/static/extra-questions.js"></script>' }],
]) test('unreviewed public criteria prevent false detail completion: ' + name, async () => {
  const io = transport((page, index) => { if (page.url === url && index === occurrence) change(page) })
  await assert.rejects(run({ fetchPage: io.fetchPage, onDiagnostic: () => {} }), /Techjays public application/)
})

test('caller cancellation interrupts an uncooperative public application read', async () => {
  const controller = new AbortController(), reason = Error('cancel current application proof')
  const io = transport(page => {
    if (page.url !== applicationUrl) return
    setTimeout(() => controller.abort(reason), 5)
    return new Promise(() => {})
  })
  await assert.rejects(run({ fetchPage: io.fetchPage, signal: controller.signal, onDiagnostic: () => {} }), error => error === reason)
})
