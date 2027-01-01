import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'
import { applicationIdentityLookup, applicationPersistenceFilter, generateFingerprint, resolveApplicationIdentities } from '../utils/applicationIdentity.js'
import { readInventoryEvidence } from '../utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../utils/normalizeScrapedJob.js'
import { readSourceObservationEvidence } from '../utils/sourceObservationEvidence.js'

const careers = 'https://artiumacademy.com/careers'
const role = (jobId, jobTitle, location) => ({ jobId, jobTitle, location, experience: '2 yrs',
  jobDetails: { id: jobId, jobTitle, jobType: 'Full Time', description: 'Coordinate onboarding for new instructors.',
    roles_responsibilites: [{ subId: 1, value: 'Schedule induction sessions.' }], must_have: [] } })

function page(jobs, client) {
  const publisher = { '@type': 'Organization', name: 'Artium Academy', url: 'https://artiumacademy.com/' }
  const active = jobs[0]
  const model = client ? ['$', '$L1', null, { jobs }] : { jobs }
  const frames = '0:' + JSON.stringify(model) + '\n'
    + (client ? '1:I[17,["$2"],"default"]\n2:' + JSON.stringify(client) + '\n' : '')
  const controls = jobs.map((job, i) => `<button aria-controls="careers-role" aria-pressed="${i === 0}">
    ${job.jobTitle} Experience: ${job.experience} | Location: ${job.location}</button>`).join('')
  return `<title>Careers at Artium Academy</title><link rel="canonical" href="${careers}">
    <h2>We are currently hiring...</h2><script type="application/ld+json">${JSON.stringify(publisher)}</script>
    ${controls}${active ? `<div id="careers-role"><h3>${active.jobTitle}</h3><a href="mailto:careers@artiumacademy.com?subject=${encodeURIComponent('Apply for ' + active.jobTitle)}">Apply</a></div>` : '<p>No jobs available</p>'}
    ${client ? '<script src="' + client + '"></script>' : ''}
    <script>self.__next_f.push(${JSON.stringify([1, frames])})</script>`
}

function replay(...inputs) {
  let reads = 0
  return { now: () => '2026-12-30T00:00:00.000Z', fetchImpl: async (url, init) => {
    assert.equal(url, careers)
    assert.equal(init.cache, 'no-store')
    return Object.defineProperty(new Response(page(inputs[reads++] ?? inputs[0]), { headers: { 'content-type': 'text/html' } }), 'url', { value: url })
  } }
}

test('Artium Academy reads current roles and retains unqualified worksite evidence', async () => {
  const provider = getScraperCatalog().find((item) => item.source === 'artiumacademy')
  const scraper = buildScrapers().find((item) => item.name === 'artiumacademy')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'Artium Academy')
  assert.equal(provider.companyCareerPage, 'https://artiumacademy.com/careers')
  assert.equal(provider.companyDomain, 'artiumacademy.com')
  assert.equal(provider.atsPlatform, 'first-party-next-careers')
  assert.equal(provider.paginationStrategy, 'paired-public-careers-page-reads')
  assert.equal(
    provider.extractionStrategy,
    'rendered-role-controls-and-native-next-flight-details',
  )
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.zeroResultPolicy, 'coverage-gap')
  assert.match(provider.modulePath, new RegExp(`[\\\\/]${provider.source}[\\\\/]script\\.js$`, 'i'))

  assert.equal(scraper.provider.modulePath, provider.modulePath)
  const jobs = await scraper.run(replay([role(1, 'Teacher Recruitment Lead', 'Mumbai'), role(2, 'Course Coordinator', 'Remote')]))
  assert.deepEqual(jobs.map(job => [job.jobId, job.country, job.city]), [['1', 'India', 'Mumbai']])
  assert.match(jobs[0].jobDescription, /Schedule induction sessions\./)
  assert.equal(jobs[0].postingDate, null)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readSourceObservationEvidence(jobs, provider.source).observedVacancyCount, 2)
})

test('Artium cannot qualify a stale role or a changed roster as an empty result', async () => {
  const scraper = buildScrapers().find(item => item.name === 'artiumacademy')
  const empty = await scraper.run(replay([]))
  assert.equal(readInventoryEvidence(empty).status, 'verified-empty')
  assert.equal(readInventoryEvidence(empty).lifecycleCleanupAllowed, false)
  await assert.rejects(scraper.run(replay([], [role(2, 'Course Coordinator', 'Remote')])), /roster changed/)
})

const roleChunk = '/_next/static/chunks/roles-example.js'
const roleClient = [
  'const wanted=(0,s.useSyncExternalStore)(o,()=>new URLSearchParams(window.location.search).get("jobId"),()=>null);',
  'const selected=rows.find(e=>String(e.jobId)===String(parseInt(wanted,10)));',
  'const panel={id:"careers-role",href:`mailto:careers@artiumacademy.com?subject=${encodeURIComponent(`Apply for ${selected.jobTitle}`)}`};',
].join('\n')

function replayRoleClient(clientScript, scriptStatus = 200) {
  const requests = []
  const rows = [
    role(1, 'Teacher Recruitment Lead', 'Mumbai'),
    role(3, 'Centre Head', 'Thoraipakkam, Chennai'),
    role(4, 'Course Coordinator', 'Remote'),
  ]
  const options = {
    now: () => '2026-12-30T00:00:00.000Z',
    fetchImpl: async (url, init) => {
      requests.push(url)
      assert.equal(init.method, 'GET')
      assert.equal(init.credentials, 'omit')
      if (url === careers) {
        return Object.defineProperty(new Response(page(rows, roleChunk), {
          headers: { 'content-type': 'text/html' },
        }), 'url', { value: url })
      }
      assert.equal(url, new URL(roleChunk, careers).href)
      return Object.defineProperty(new Response(clientScript, {
        status: scriptStatus, headers: { 'content-type': 'application/javascript' },
      }), 'url', { value: url })
    },
  }
  return { options, requests }
}

test('Artium publishes individual role URLs and native subjects from the declared careers component', async () => {
  const scraper = buildScrapers().find(item => item.name === 'artiumacademy')
  const { options, requests } = replayRoleClient(roleClient)
  const jobs = await scraper.run(options)
  assert.deepEqual(requests, [careers, careers, new URL(roleChunk, careers).href])
  assert.deepEqual(jobs.map(job => [job.jobId, job.sourceUrl, job.applyUrl, job.applicationUrlIsGeneric]), [
    ['1', careers + '?jobId=1', careers + '?jobId=1', false],
    ['3', careers + '?jobId=3', careers + '?jobId=3', false],
  ])
  assert.equal(jobs[1].nativeApplicationURL, 'mailto:careers@artiumacademy.com?subject=Apply%20for%20Centre%20Head')
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')

  const incoming = jobs.map(job => normalizeScrapedJob(job, scraper.provider))
  const previouslyStored = incoming.map(job => {
    const previous = { ...job, sourceApplicationIdentityUrl: undefined,
      applyUrl: careers, sourceUrl: careers, applicationUrlIsGeneric: true }
    return { ...previous, fingerprint: generateFingerprint(previous) }
  })
  assert.equal(new Set(previouslyStored.map(job => job.fingerprint)).size, 2)
  const lookup = applicationIdentityLookup(incoming)
  assert.deepEqual(lookup.$or[0].fingerprint.$in, previouslyStored.map(job => job.fingerprint))
  for (const [index, identity] of resolveApplicationIdentities(incoming, previouslyStored).entries()) {
    assert.equal(identity.previous, previouslyStored[index])
    assert.deepEqual(applicationPersistenceFilter(identity), { fingerprint: previouslyStored[index].fingerprint })
    assert.equal(identity.job.applicationUrlIsGeneric, false)
    assert.equal(identity.job.applyUrl, jobs[index].applyUrl)
  }
})

test('Artium preserves known India roles if the declared client changes or access is denied', async () => {
  const scraper = buildScrapers().find(item => item.name === 'artiumacademy')
  const unavailable = [
    replayRoleClient(roleClient.replace('parseInt(wanted,10)', 'parseInt(otherValue,10)')),
    replayRoleClient('Access denied', 403),
  ]
  for (const { options, requests } of unavailable) {
    const jobs = await scraper.run(options)
    assert.deepEqual(requests, [careers, careers, new URL(roleChunk, careers).href])
    assert.deepEqual(jobs.map(job => [job.jobId, job.applyUrl, job.applicationUrlIsGeneric]), [
      ['1', careers, true],
      ['3', careers, true],
    ])
    assert.equal(jobs[1].nativeApplicationURL, null)
  }
})
