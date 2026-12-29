import assert from 'node:assert/strict'
import test from 'node:test'
import { decodePublicMediDocument } from '../../scraper/medibuddy/currentPublic.js'
import { createMediBuddyScraper, FIRST_PARTY_JOB_PAGES, MEDIREVIVA_APPLY_URL } from '../../scraper/medibuddy/script.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'

const [indore, mediReviva] = FIRST_PARTY_JOB_PAGES
const trakstar = 'https://medibuddy.hire.trakstar.com/jobs/fk0test/'
const docUrl = id => `https://docs.google.com/document/d/${id}/edit?usp=sharing`
const docTitle = 'Operations Automation Associate'
const indoreHtml = `<style>.suppressed-variant { display: none; }</style>
<h1>MediBuddy is now hiring in Indore</h1><section id="job-openings">
  <div><h2>Associate - Operations</h2><a href="${trakstar}">Apply</a></div>
  <div class="suppressed-variant"><h2>Hidden advert variant</h2><a href="${trakstar}">Apply</a></div>
</section>`
const inactiveTrakstarHtml = '<link rel="canonical" href="https://recruiterbox.com/inactive-ats">'
  + '<h3>Inactive account.</h3><p>This employer is no longer using Trakstar Hire to collect applications.</p>'
const roleText = `MediBuddy\nRole - ${docTitle}\nLocation: Onsite only\nKey Responsibilities\nReview and reconcile daily operational reporting.`
const insertion = (s, ibi = 1) => ({ ty: 'is', ibi, s })
const chunk = (commands, revision = 1) => `DOCS_modelChunk = ${JSON.stringify({ parts: [{ commands }], revision })};`
const googleDoc = (title, source, attrs = '') => `<title>${title} - Google Docs</title><script${attrs}>${source}</script>`
const roleCard = (title, id) => `<div><h2>${title}</h2>
  <a href="${docUrl(id)}">View Job Description</a><a href="${MEDIREVIVA_APPLY_URL}">Apply</a></div>`
const board = cards => `<h1>MediReViva</h1><section id="available-positions">${cards}</section>`
const response = (url, body, status = 200) => Object.defineProperty(
  new Response(body, { status, headers: { 'Content-Type': 'text/html' } }), 'url', { value: url },
)

test('MediBuddy reads exact declared detail routes and keeps independent upstream stops and scope holds', async () => {
  const active = roleCard(docTitle, 'first-doc')
  const unauthorized = roleCard('Marketing Analyst', 'second-doc')
  const unread = roleCard('Unread later listing', 'third-doc')
  const page = board(active + unauthorized + unread)
  const requests = [
    [indore, indoreHtml], [mediReviva, page], [trakstar, inactiveTrakstarHtml, 404],
    [docUrl('first-doc'), googleDoc(`MediBuddy - JD ${docTitle}`, chunk([insertion(roleText)]))],
    [docUrl('second-doc'), '<title>You need access</title>', 401], [indore, indoreHtml], [mediReviva, page],
  ]
  let read = 0
  const jobs = await createMediBuddyScraper({ maxJobs: null }).run({ fetchImpl: async (url, options) => {
    assert.ok(read < requests.length, `Unexpected read of ${url}`)
    const [expected, body, status] = requests[read++]
    assert.equal(url, expected)
    assert.equal(options.method, 'GET')
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    return response(url, body, status)
  } })
  assert.equal(read, requests.length)
  assert.equal(jobs.length, 4)
  const [inactive, qualified, denied, held] = jobs
  const audit = qualified.nativeCollectionEvidence
  assert.equal(audit.observedListingCount, 4)
  assert.equal(audit.observedNativeRecordCount, 5)
  assert.equal(audit.excludedRawObservationCount, 1)
  assert.equal(audit.successfulDetailReads, 1)
  assert.equal(audit.extractedDetailJobs, 1)
  assert.equal(audit.closingInventoryMatches, true)
  assert.deepEqual(audit.trakstarStop, { url: trakstar, status: 404, kind: 'native-account-inactive' })
  assert.equal(audit.firstNativeStop.url, docUrl('second-doc'))
  assert.equal(audit.firstNativeStop.status, 401)
  assert.equal(audit.firstNativeStop.kind, 'blocked_or_access_denied')
  assert.equal(inactive.rawNativeRoleEvidence.upstreamObservation, 'native-account-inactive')
  assert.equal(denied.rawNativeRoleEvidence.upstreamObservation, 'first-native-detail-stop')
  assert.equal(held.rawNativeRoleEvidence.upstreamObservation, 'unread-after-first-native-stop')
  assert.equal(qualified.jobDescription, roleText)
  assert.equal(qualified.rawNativeRoleEvidence.publicCriteriaSource, 'declared-document-reader')
  assert.equal(qualified.country, null)
  assert.equal(qualified.location, null)
  assert.equal(qualified.applyUrl, null)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.companyGlobalTotal, null)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.lifecycleCleanupAllowed, false)
})

test('MediBuddy reads a single contiguous public document revision with a matching title', () => {
  const first = 'MediBuddy\n'
  const second = 'Role - ' + docTitle
  const exact = chunk([insertion(first), { ty: 'as' }]) + chunk([insertion(second, first.length + 1)])
  assert.deepEqual(decodePublicMediDocument(googleDoc(docTitle, exact), docTitle), {
    documentTitle: docTitle + ' - Google Docs', revision: 1, modelText: first + second,
  })
  const unverified = [
    chunk([insertion(first)]) + chunk([insertion(second, first.length + 1)], 2),
    chunk([insertion(first), insertion(second, first.length + 2)]),
    chunk([insertion(first), { ty: 'unexpected' }]),
  ]
  for (const source of unverified) {
    assert.equal(decodePublicMediDocument(googleDoc(docTitle, source), docTitle).failureKind, 'native-document-model-unverified')
  }
  assert.equal(decodePublicMediDocument(googleDoc(docTitle, exact, ' type="application/json"'), docTitle).modelText, null)
  assert.equal(decodePublicMediDocument(googleDoc('A different role', exact), docTitle).failureKind, 'identity-mismatch')
})

test('MediBuddy holds scope when a registered closing publisher changes', async () => {
  const original = board(roleCard(docTitle, 'first-doc'))
  const changed = board(roleCard('A newer opening', 'new-doc'))
  const reads = [
    [indore, indoreHtml], [mediReviva, original], [trakstar, inactiveTrakstarHtml, 404],
    [docUrl('first-doc'), googleDoc(docTitle, chunk([insertion(roleText)]))],
    [indore, indoreHtml], [mediReviva, changed],
  ]
  const jobs = await createMediBuddyScraper({ maxJobs: null }).run({ fetchImpl: async url => {
    const [expected, body, status] = reads.shift()
    assert.equal(url, expected)
    return response(url, body, status)
  } })
  assert.equal(reads.length, 0)
  const audit = jobs[0].nativeCollectionEvidence
  assert.equal(audit.closingInventoryMatches, false)
  assert.equal(audit.sourceScopeComplete, false)
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})
