import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { run } from './script.js'
import { BOARD, CORPORATE, ORIGIN, RECRUITMENT_PRIVACY } from './parser.js'

const next = ORIGIN + '/jobs/show_more?page=2'
const relay = 'https://www.bearingpoint.com/en-in/careers/open-roles/job-offer-successfactors/?id=T8100003'
const roles = [
  { id: '8100001', title: 'Practice Engineer', slug: 'practice-engineer' },
  { id: '8100002', title: 'Delivery Lead', slug: 'delivery-lead' },
  { id: '8100003', title: 'Integration Consultant', slug: 'integration-consultant' },
]
const roleUrl = role => `${BOARD}/${role.id}-${role.slug}`
const description = '<p>Plan integration releases and coordinate deployment checks. Maintain runbooks, investigate service failures, and support consulting teams during handover.</p>'
const privacy = `<meta property="og:site_name" content="BearingPoint India"><meta property="og:url" content="${RECRUITMENT_PRIVACY}">
  <main><h2>BearingPoint India Private Limited (India) Recruitment Privacy Statement using Teamtailor AB</h2>
  <p>The statement applies to <a href="${CORPORATE}">our India careers site</a> and the applicant management system provided by Teamtailor AB.</p>
  <a href="mailto:privacy@bearingpoint.com">Privacy enquiries</a></main>`

const card = role => `<li><a href="${roleUrl(role)}">${role.title}</a>
  <div class="text-md mt-4"><span>Consulting</span><span class="mx-[2px]">&middot;</span>
  <span>Bengaluru</span><span class="mx-[2px]">&middot;</span><span>Hybrid</span></div></li>`
const firstPage = `<turbo-frame id="jobs_list"><h2>3 jobs</h2><ul id="jobs_list_container">${roles.slice(0, 2).map(card).join('')}</ul>
  <div id="show_more_button"><a href="/jobs/show_more?page=2" data-turbo-stream="true">Show 1 more</a></div></turbo-frame>`
const continuation = `<turbo-stream action="append" target="jobs_list_container"><template>${card(roles[2])}</template></turbo-stream>
  <turbo-stream action="update" target="show_more_button"><template></template></turbo-stream>`

function details(role) {
  const posting = {
    '@type': 'JobPosting', title: role.title, description,
    identifier: { name: 'BearingPoint India', value: role.id },
    hiringOrganization: { name: 'BearingPoint India', sameAs: ORIGIN },
    jobLocation: [{ address: { addressCountry: 'IN', addressLocality: 'Bengaluru' } }],
    datePosted: '2026-12-09T15:36:55+05:30',
  }
  return `<script type="application/ld+json">${JSON.stringify(posting)}</script>
    <main id="main-content" data-careersite--jobs--form-overlay-job-id-value="${role.id}"
      data-careersite--jobs--form-overlay-job-application-url-value="${roleUrl(role)}/applications/new">
      <h1>${role.title}</h1><div class="prose" data-controller="careersite--responsive-video">${description}</div>
      <dl><dt>Department</dt><dd>Consulting</dd><dt>Location</dt><dd>Bengaluru</dd><dt>Remote status</dt><dd>Hybrid</dd></dl>
      <button>Apply for this job</button>
    </main>`
}

function replay({ corporateStatus = 503, mutate = html => html, mutateClosing = html => html, privacyHTML = privacy } = {}) {
  const requested = []
  let streamReads = 0
  const transport = async (url, options) => {
    assert.equal(options.method, 'GET')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    requested.push(url)
    const pages = new Map([
      [CORPORATE, `<a href="${relay}">Integration Consultant</a>`],
      [relay, `<a href="${roleUrl(roles[2])}/applications/new">Apply for this job</a>`],
      [RECRUITMENT_PRIVACY, privacyHTML],
      [BOARD, firstPage],
      ...roles.map(role => [roleUrl(role), details(role)]),
    ])
    assert.ok(url === next || pages.has(url), 'unexpected route ' + url)
    const body = url === next ? (streamReads++ ? mutateClosing(continuation) : mutate(continuation)) : pages.get(url)
    return {
      url, status: url === CORPORATE ? corporateStatus : 200, bodyComplete: true, body: Buffer.from(body),
      headers: { 'content-type': url === next ? 'text/vnd.turbo-stream.html; charset=utf-8' : 'text/html; charset=utf-8' },
    }
  }
  return { transport, requested }
}

const collect = transport => run({ transport, now: () => '2026-12-30T02:20:00.000Z' })

test('BearingPoint reconciles all native pages using its employer privacy binding during an HTTP 503', async () => {
  const { transport, requested } = replay()
  const jobs = await collect(transport)
  assert.deepEqual(jobs.map(job => job.jobId), roles.map(role => role.id))
  assert.ok(jobs.every(job => job.sourceDescription === description && job.country === 'India'))
  assert.ok(jobs.every(job => job.postingDate === '2026-12-09T15:36:55+05:30'))
  assert.ok(jobs.every(job => job.applyUrl === job.sourceUrl + '/applications/new'))
  assert.equal(jobs[0].nativeCollectionEvidence.employerBinding, 'teamtailor-recruitment-privacy-statement')
  assert.equal(jobs[0].nativeCollectionEvidence.corporateCareersStatus, 503)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 3)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.deepEqual(requested, [CORPORATE, RECRUITMENT_PRIVACY, BOARD, next, ...roles.map(roleUrl), RECRUITMENT_PRIVACY, BOARD, next])
})

test('BearingPoint also reconciles an official role relay that points into the continuation page', async () => {
  const { transport, requested } = replay({ corporateStatus: 200 })
  const jobs = await collect(transport)
  assert.equal(jobs.length, 3)
  assert.deepEqual(requested.slice(0, 4), [CORPORATE, relay, BOARD, next])
  assert.equal(jobs[0].nativeCollectionEvidence.employerBinding, 'official-india-role-relay')
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
})

test('BearingPoint keeps partial results when a native stream targets a different node or changes at closing', async () => {
  const wrongTarget = replay({ mutate: html => html.replace('target="jobs_list_container"', 'target="other_target"') })
  let jobs = await collect(wrongTarget.transport)
  assert.deepEqual(jobs.map(job => job.jobId), roles.slice(0, 2).map(role => role.id))
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(jobs[0].nativeCollectionEvidence.listingPaginationComplete, false)
  const changed = replay({ mutateClosing: html => html.replace('8100003', '8100004') })
  jobs = await collect(changed.transport)
  assert.equal(jobs.length, 3)
  assert.equal(jobs[0].nativeCollectionEvidence.closingInventoryMatches, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('BearingPoint requires the employer privacy statement and stops on corporate access denials', async () => {
  const wrongController = replay({ privacyHTML: privacy.replace('BearingPoint India Private Limited', 'Another Employer') })
  await assert.rejects(collect(wrongController.transport), /native collection incomplete/)
  assert.deepEqual(wrongController.requested, [CORPORATE, RECRUITMENT_PRIVACY])
  for (const status of [403, 429]) {
    const blocked = replay({ corporateStatus: status })
    await assert.rejects(collect(blocked.transport), /native collection incomplete/)
    assert.deepEqual(blocked.requested, [CORPORATE])
  }
})
