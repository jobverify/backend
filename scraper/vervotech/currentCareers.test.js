import test from 'node:test'
import assert from 'node:assert/strict'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { analyzePublishableJobs } from '../../scraper-support/utils/publishableJobMetrics.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { BOARD } from './currentCareers.js'
import { run } from './script.js'

const origin = 'https://vervotech.com'
const contact = `${origin}/contact-us/`
const index = `${origin}/wp-json/`
const route = '/wp/v2/vmcj_job'
const posts = `${origin}/wp-json${route}`
const collection = `${posts}?per_page=100&page=1`
const client = `${origin}/wp-content/cache/autoptimize/js/autoptimize_single_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.js?ver=1.5.2`
const nativeDate = '2026-09-15T17:45:28'
const description = '<p>Build and maintain booking APIs. Review automated tests and diagnose integration failures.</p>'
const head = url => `<title>Vervotech</title><link rel="canonical" href="${url}"><meta property="og:site_name" content="Vervotech">`

function article(id, title, location, body = '') {
  const site = location ? `<span><strong>Location:</strong> ${location}</span>` : ''
  return `<article class="vmcj-job-card"><h3 class="vmcj-job-title">${title}</h3>
    <div class="vmcj-job-meta"><span><strong>Type:</strong> Full Time</span>${site}</div>
    <button class="vmcj-details-btn" data-job-id="${id}">View Details</button>
    <button class="vmcj-apply-btn" data-job-id="${id}" data-job-title="${title}">Apply Now</button>
    <div class="vmcj-job-full-content" hidden>${body}</div></article>`
}

function careers(location = 'Pune', { qualityLocation, qualityBody } = {}) {
  return head(BOARD) + `<link rel="https://api.w.org/" href="${index}">
    <a href="${contact}">Contact Us</a><script id="vmcj-script-js" src="${client}"></script>
    <div class="vmcj-jobs-wrap">${article(101, 'Full Stack Developer', location, description)}
    ${article(102, 'Quality Engineer', qualityLocation, qualityBody)}</div>
    <div id="vmcj-application-modal" aria-hidden="true"><form id="vmcj-application-form">
      <input name="job_id" type="hidden"><input name="job_title" type="hidden">
      <button type="submit">Submit Application</button>
    </form></div>`
}

const post = (id, title, content) => ({ id, title: { rendered: title }, type: 'vmcj_job', status: 'publish',
  date_gmt: nativeDate, content: { rendered: content, protected: false } })

function transport({ moved = false, unmatched = false, qualityLocation, qualityBody, qualityPost = '' } = {}) {
  const calls = [], now = '2026-12-30T10:00:00Z'
  const quality = { qualityLocation, qualityBody }
  const responses = new Map([
    [BOARD, careers('Pune', quality)],
    [contact, head(contact) + '<h2>3rd Floor, Amar Tech Centre, Viman Nagar, Pune, MH – 411014</h2>'],
    [index, JSON.stringify({ routes: { [route]: { _links: { self: [{ href: posts }] },
      endpoints: [{ methods: ['GET'], args: { per_page: {}, page: {} } }] } } })],
    [client, 'detailsBody.innerHTML=fullContent.innerHTML;openApplication(this.dataset.jobId,this.dataset.jobTitle);jobIdInput.value=jobId;jobTitleInput.value=jobTitle;'],
    [collection, JSON.stringify([post(101, 'Full Stack Developer', description), post(unmatched ? 103 : 102, 'Quality Engineer', qualityPost)])],
  ])
  const fetchPage = async (url, request) => {
    assert.equal(request.method, 'GET')
    assert.ok(responses.has(url), `Unexpected public read ${url}`)
    const isClosingBoard = url === BOARD && calls.includes(url)
    calls.push(url)
    const type = url === client ? 'text/javascript' : url.startsWith(index) ? 'application/json' : 'text/html'
    return { url, status: 200, body: isClosingBoard && moved ? careers('Mumbai, India', quality) : responses.get(url),
      headers: { 'content-type': type, ...(url === collection ? { 'x-wp-total': '2', 'x-wp-totalpages': '1' } : {}) } }
  }
  return { calls, options: { fetchPage, now } }
}

test('reconciles public cards and published posts with their original age and board application', async () => {
  const { calls, options } = transport()
  const jobs = await run(options)

  assert.deepEqual(jobs.map(job => job.jobId), ['101'])
  assert.equal(jobs[0].postingDate, `${nativeDate}.000Z`)
  assert.equal(jobs[0].city, 'Pune')
  assert.equal(jobs[0].applyUrl, BOARD)
  assert.equal(jobs[0].applicationUrlIsGeneric, true)
  assert.match(jobs[0].sourceDescription, /Review automated tests/)
  assert.equal(analyzePublishableJobs(jobs, { now: new Date(options.now) }).filterCounts.old, 1)
  assert.equal(analyzePublishableJobs(jobs, { now: new Date('2026-09-16T10:00:00Z') }).eligibleJobs.length, 1)
  assert.equal(readSourceObservationEvidence(jobs, 'vervotech').observedRecordCount, 2)
  assert.deepEqual(jobs.nativeCollectionEvidence.holds[0].reasons, ['worksite-unverified', 'missing-or-unmatched-role-description'])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(calls.filter(url => url === collection).length, 2)
})

test('rejects a roster that changes while its official posts are being checked', async () => {
  const { options } = transport({ moved: true })
  await assert.rejects(run(options), /changed during collection/)
})

test('retains an India vacancy with a confirmed application when both published descriptions are empty', async () => {
  const { options } = transport({ qualityLocation: 'Pune' })
  const jobs = await run(options)

  assert.deepEqual(jobs.map(job => job.jobId), ['101', '102'])
  const partial = jobs[1]
  assert.equal(partial.country, 'India')
  assert.equal(partial.location, 'Pune, India')
  assert.equal(partial.postingDate, `${nativeDate}.000Z`)
  assert.equal(partial.applyUrl, BOARD)
  assert.equal(partial.jobDescription, null)
  assert.equal(partial.sourceDescription, null)
  assert.equal(partial.sourceDetailComplete, false)
  assert.equal(partial.sourceListingComplete, false)
  assert.equal(partial.sourceDetailFailureKind, 'missing-description')
  assert.equal(partial.preserveExistingSourceContent, true)
  assert.equal(jobs.nativeCollectionEvidence.verifiedIndiaCount, 1)
  assert.equal(jobs.nativeCollectionEvidence.verifiedPartialIndiaCount, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(analyzePublishableJobs(jobs, { now: new Date(options.now) }).eligibleJobs.length, 0)

  const capped = await run({ ...transport({ qualityLocation: 'Pune' }).options, maxJobs: 1 })
  assert.deepEqual(capped.map(job => job.jobId), ['101'])
  assert.equal(readInventoryEvidence(capped).status, 'coverage-gap')
})

test('holds an India vacancy whose card and WordPress descriptions disagree', async () => {
  const { options } = transport({ qualityLocation: 'Pune', qualityPost: '<p>Review releases and verify application quality.</p>' })
  const jobs = await run(options)

  assert.deepEqual(jobs.map(job => job.jobId), ['101'])
  assert.deepEqual(jobs.nativeCollectionEvidence.holds, [{ id: '102', title: 'Quality Engineer', nativeLocation: 'Pune',
    reasons: ['missing-or-unmatched-role-description'] }])
  assert.equal(jobs.nativeCollectionEvidence.verifiedPartialIndiaCount, 0)
})

test('rejects a vacancy collection whose IDs disagree with the employer cards', async () => {
  const { options } = transport({ unmatched: true })
  await assert.rejects(run(options), /publication identities do not reconcile/)
})
