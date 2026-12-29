import assert from 'node:assert/strict'
import test from 'node:test'

import { readActiveDocument, readDeclaredJobs, readDeclaredJobsLink } from './publishedJobs.js'
import { run } from './script.js'

const board = 'https://www.linkedin.com/jobs/cognitensor-jobs-worldwide?f_C=11509078&trk=top-card_top-card-primary-button-top-card-primary-cta'
const company = 'https://www.linkedin.com/company/cognitensor'
const role = 'https://in.linkedin.com/jobs/view/technical-team-lead-at-cognitensor-4504448824'
const currentAt = '2026-12-29T05:08:04.156Z'
const criteria = 'Lead delivery of reliable software. Review implementation changes and maintain product documentation. Guide project planning and collaborate with engineers to meet quality expectations. '.repeat(2).trim()
const title = 'Technical Team Lead'
const location = 'Noida, Uttar Pradesh, India'

const card = ({ id = '4504448824', tracking = 'opening' } = {}) => `<link rel="canonical" href="${board.split('?')[0]}">
  <span class="results-context-header__job-count">1</span>
  <span class="results-context-header__query-search">Cognitensor Jobs in Worldwide</span>
  <input name="f_C" value="11509078" checked>
  <ul class="jobs-search__results-list"><li><div class="job-search-card" data-entity-urn="urn:li:jobPosting:${id}">
    <a class="base-card__full-link" href="${role.replace('4504448824', id)}?trk=${tracking}">${title}</a>
    <h3 class="base-search-card__title">${title}</h3>
    <h4 class="base-search-card__subtitle"><a href="${company}" data-tracking-control-name="public_jobs_jserp-result_job-search-card-subtitle">CogniTensor</a></h4>
    <span class="job-search-card__location">${location}</span><time datetime="2026-12-22">6 days ago</time>
  </div></li></ul><p>You've viewed all jobs for this search</p>`

const detail = (authored = criteria) => `<link rel="canonical" href="${role}">
  <h1 class="top-card-layout__title">${title}</h1>
  <a class="topcard__org-name-link" href="${company}">CogniTensor</a>
  <span class="topcard__flavor--bullet">${location}</span>
  <button id="topbar-apply" data-modal="job-details-subnav-apply-modal" data-tracking-control-name="public_jobs_contextual-sign-in-modal_ssr-ui-lib-outlet-button">Apply</button>
  <div class="show-more-less-html__markup"><p>${authored}</p></div>
  <script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', title,
    hiringOrganization: { name: 'CogniTensor', sameAs: company }, description: `&lt;p&gt;${criteria}&lt;/p&gt;`,
    datePosted: '2026-12-22T12:45:39.000Z', validThrough: '2027-06-20T12:45:39.000Z', employmentType: 'FULL_TIME',
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: 'IN', addressLocality: 'Noida', addressRegion: null } },
  })}</script>`

function recorded({ closing = card({ tracking: 'closing' }), published = detail() } = {}) {
  const expected = [board, role + '?trk=opening', board]
  const routes = [card(), published, closing]
  const calls = []
  return { calls, read: async url => {
    const position = calls.push(url) - 1
    assert.equal(url, expected[position])
    if (routes[position] instanceof Error) throw routes[position]
    return routes[position]
  } }
}

test('CogniTensor requires an active company-specific jobs declaration', () => {
  const link = `<a href="${board.replace('&', '&amp;')}" data-tracking-control-name="top-card_top-card-primary-button-top-card-primary-cta">See jobs</a>`
  assert.equal(readDeclaredJobsLink(readActiveDocument(link)), board)
  assert.equal(readDeclaredJobsLink(readActiveDocument(`<div style="content-visibility:hidden">${link}</div>`)), null)
  assert.throws(() => readDeclaredJobsLink(readActiveDocument(link.replace('11509078', '1'))), /handoff changed/)
})

test('CogniTensor reconciles native role identity, worksite, dates and decoded authored criteria', async () => {
  const { calls, read } = recorded()
  const { jobs, facts } = await readDeclaredJobs({ url: board, read, now: currentAt })
  assert.deepEqual(calls, [board, role + '?trk=opening', board])
  assert.equal(facts.closingRecordCount, 1)
  assert.equal(jobs[0].location, location)
  assert.equal(jobs[0].jobDescription, criteria)
  assert.equal(jobs[0].postingDate, '2026-12-22T12:45:39.000Z')
  assert.equal(jobs[0].applicationRequiresAccount, true)
  assert.equal(jobs[0].applyUrl, role)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})

test('CogniTensor preserves the verified role and the terminal closing HTTP 429', async () => {
  const closing = Object.assign(Error('HTTP 429'), { status: 429, accessChallenge: false,
    failureKind: 'blocked_or_access_denied', retryDelayMs: 7000 })
  const { calls, read } = recorded({ closing })
  const { jobs, facts } = await readDeclaredJobs({ url: board, read, now: currentAt })
  assert.equal(jobs.length, 1)
  assert.equal(facts.openingRecordCount, 1)
  assert.equal(facts.closingRecordCount, null)
  assert.deepEqual(facts.closingAccess, { status: 429, accessChallenge: false, failureKind: 'blocked_or_access_denied', retryDelayMs: 7000 })
  assert.deepEqual(calls, [board, role + '?trk=opening', board])
})

test('CogniTensor rejects inconsistent authored criteria or a changed closing role identity', async () => {
  for (const [scenario, error] of [
    [{ published: detail(criteria + ' Changed text.') }, /descriptions disagree/],
    [{ closing: card({ id: '4504448825' }) }, /inventory changed/],
  ]) {
    const { read } = recorded(scenario)
    await assert.rejects(readDeclaredJobs({ url: board, read, now: currentAt }), error)
  }
})

test('CogniTensor stops on a header challenge before reading its response entity', async () => {
  const calls = []
  await assert.rejects(run({ fetchImpl: async (url, options) => {
    calls.push(url)
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    return { url, status: 200, headers: new Headers({ 'cf-mitigated': 'challenge' }), body: {
      cancel() {}, getReader: () => assert.fail('Read a terminal challenge body'),
    } }
  } }), { status: 200, failureKind: 'blocked_or_access_denied', accessChallenge: true, lifecycleCleanupAllowed: false })
  assert.deepEqual(calls, ['https://www.cognitensor.com/'])
})
