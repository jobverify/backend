import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { analyzePublishableJobs } from '../../scraper-support/utils/publishableJobMetrics.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { HOME, PROFILE } from './recruitingNotices.js'
import { run, SOURCE } from './script.js'

const asset = HOME + 'assets/index-example.js'
const shell = '<title>Petrus | Transform Manufacturing with Industrial Intelligence</title>' +
  '<div id="root"></div><script type="module" src="/assets/index-example.js"></script>'
const module = 'const footer={children:"Petrus Technologies Pvt. Ltd. All rights reserved.",link:{href:"' + PROFILE +
  '",target:"_blank",rel:"noreferrer","aria-label":"LinkedIn"}}'
const author = { '@type': 'Organization', name: 'Petrus Technologies', url: 'https://in.linkedin.com/company/petrus-technologies' }
const clock = () => '2027-01-01T12:00:00Z'

function fixturePost(id, role, ...body) {
  const url = 'https://www.linkedin.com/posts/petrus-technologies_hiring-activity-' + id + '-A1b2'
  const headline = `We're Hiring | ${role} | Coimbatore`
  return { id, url, headline, text: [headline, ...body].join('\n\n'), datePublished: '2026-12-10T09:30:01.123Z' }
}

const planning = fixturePost('7000000000000000001', 'Process Planning Engineer',
  'Petrus Technologies is hiring a process planning engineer for its aerospace manufacturing team.',
  'Location: Coimbatore', 'Experience: 4–9 Years', 'Software: SolidWorks', 'Send your resume to: recruitment@petrustechnologies.com')
const cam = fixturePost('7000000000000000002', 'CAM Programmer',
  'Petrus Technologies is hiring a CATIA programmer for its aerospace manufacturing team.',
  'Location: Coimbatore', 'Experience: 4–9 Years', 'Software: CATIA', 'Send your resume to: recruitment@petrustechnologies.com')
const walkIn = fixturePost('7000000000000000003', 'Walk-in Interview', 'Petrus Technologies is hiring mechanical design engineers.',
  '12–14 December 2026', 'Coimbatore')

const json = models => `<script type="application/ld+json">${JSON.stringify(models)}</script>`
const article = (post, comments = '') => `<article data-activity-urn="urn:li:activity:${post.id}">` +
  `<div class="attributed-text-segment-list__container">${post.text}</div>${comments}</article>`

function profile(posts) {
  return `<link rel="canonical" href="${author.url}"><h1>${author.name}</h1>` + json([
    { ...author, sameAs: HOME },
    ...posts.map(post => ({ '@type': 'SocialMediaPosting', author, url: post.url, mainEntityOfPage: post.url,
      text: post.text, datePublished: post.datePublished })),
  ]) + posts.map(post => article(post)).join('')
}

function detail(post, datePublished = post.datePublished) {
  return `<link rel="canonical" href="${post.url}">` + json({
    '@type': 'SocialMediaPosting', '@id': post.url, author, headline: post.headline, articleBody: post.text, datePublished,
  }) + article(post, '<div class="attributed-text-segment-list__container">A comment on the notice</div>')
}

function replay({ closingPosts, alteredPost, changeModule = module } = {}) {
  const posts = [planning, cam, walkIn], reads = []
  let profileReads = 0
  const responses = new Map([[HOME, shell], [asset, changeModule],
    [planning.url, detail(planning, '2026-12-10T09:30:01.124Z')], [cam.url, detail(alteredPost ?? cam)], [walkIn.url, detail(walkIn)]])
  return { reads, async fetchImpl(url, options) {
    reads.push(url)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'manual')
    const body = url === PROFILE ? profile(profileReads++ ? closingPosts ?? posts : posts) : responses.get(url)
    assert.ok(body, `Unannounced public read ${url}`)
    const response = new Response(body, { headers: { 'content-type': url === asset ? 'application/javascript' : 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  } }
}

test('the registered Petrus scraper recovers dated roles and excludes an ended walk-in', async () => {
  const { fetchImpl, reads } = replay()
  const provider = getScraperCatalog().find(entry => entry.source === SOURCE)
  const jobs = await createCatalogScraper(provider).run({ fetchImpl, requestIntervalMs: 0, now: clock })
  assert.deepEqual(reads, [HOME, asset, PROFILE, planning.url, cam.url, walkIn.url, HOME, asset, PROFILE])
  assert.deepEqual(jobs.map(job => [job.title, job.country, job.city, job.applyUrl]), [
    ['Process Planning Engineer', 'India', 'Coimbatore', planning.url], ['CAM Programmer', 'India', 'Coimbatore', cam.url],
  ])
  assert.equal(jobs[0].postingDate, '2026-12-10T09:30:01.124Z')
  assert.equal(jobs[0].nativeApplicationURL, 'mailto:recruitment@petrustechnologies.com')
  assert.equal(jobs[0].sourceExperienceRequired, '4–9 Years')
  assert.deepEqual(analyzePublishableJobs(jobs, { now: new Date(clock()) }).eligibleJobs, [...jobs])
  assert.equal(jobs.nativeCollectionEvidence.endedNotices[0].reason, 'walk-in-ended')
  assert.equal(jobs.nativeCollectionEvidence.closingNoticesMatch, true)
  assert.equal(readSourceObservationEvidence(jobs, SOURCE).observedVacancyCount, 2)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Petrus holds a mismatched role while retaining independently verified notices', async () => {
  const alteredPost = { ...cam, text: cam.text.replace('Coimbatore', 'Bengaluru') }
  const { fetchImpl } = replay({ alteredPost })
  const jobs = await run({ fetchImpl, requestIntervalMs: 0, now: clock })
  assert.deepEqual(jobs.map(job => job.jobId), [planning.id])
  assert.deepEqual(jobs.nativeCollectionEvidence.heldNotices, [
    { id: cam.id, url: cam.url, reason: 'role-notice-unreconciled' },
  ])
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Petrus requires the corporate profile handoff and a stable closing notice roster', async () => {
  const unbound = replay({ changeModule: module.replace(PROFILE, 'https://www.linkedin.com/company/unrelated/') })
  const changed = replay({ closingPosts: [planning, walkIn] })
  await assert.rejects(run({ fetchImpl: unbound.fetchImpl, requestIntervalMs: 0, now: clock }), /profile link is missing/)
  assert.deepEqual(unbound.reads, [HOME, asset])
  await assert.rejects(run({ fetchImpl: changed.fetchImpl, requestIntervalMs: 0, now: clock }), /changed during closing read/)
})
