import assert from 'node:assert/strict'
import test from 'node:test'
import { getValidIndiaCityForJob } from '../../src/utils/publicJobLocationScope.js'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'
import { generateFingerprint } from '../../scraper-support/utils/applicationIdentity.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

import {
  FIRST_PARTY_ROOT_URL,
  createWestsideScraper,
  hasVerifiedOfficialSurface,
} from './script.js'
import { TRENT_CORPORATE_CAREERS, TRENT_CORPORATE_HOME, TRENT_SHARED_BOARD } from './currentCorporate.js'

const homepageHtml = `
  <html>
    <head><title>Westside - Fashion and Lifestyle</title></head>
    <body>
      <h1>Westside</h1>
      <p>India's fashion and lifestyle destination.</p>
    </body>
  </html>
`

const homepageHtmlWithGenericApplyLanguage = `
  <html>
    <head><title>Westside - A Tata Enterprise | Best Online Shopping Site in India</title></head>
    <body>
      <h1>Westside</h1>
      <p>Discover fashion, beauty, and home essentials online.</p>
      <button>Apply Coupon</button>
    </body>
  </html>
`

test('official surface helper requires the Westside first-party brand signal', () => {
  assert.equal(hasVerifiedOfficialSurface(homepageHtml), true)
  assert.equal(hasVerifiedOfficialSurface(homepageHtmlWithGenericApplyLanguage), true)
  assert.equal(hasVerifiedOfficialSurface('<html><body>Careers</body></html>'), false)
})

test('decoded retail homepage alone cannot establish current Westside inventory', async () => {
  const requestedUrls = []
  await assert.rejects(createWestsideScraper().run({
    fetchText: async (url) => {
      requestedUrls.push(url)
      assert.equal(url, FIRST_PARTY_ROOT_URL)
      return homepageHtml
    },
  }), /decoded-only transport cannot qualify/)

  assert.deepEqual(requestedUrls, [])
})

const publishedPages = [
  [FIRST_PARTY_ROOT_URL, 'Westside - A Tata Enterprise | Best Online Shopping Site in India', 'https://westside.com/', 'Corporate', TRENT_CORPORATE_HOME],
  [TRENT_CORPORATE_HOME, 'Trent Limited', TRENT_CORPORATE_HOME, 'Careers', TRENT_CORPORATE_CAREERS],
  [TRENT_CORPORATE_CAREERS, 'Careers – Trent Limited', TRENT_CORPORATE_CAREERS, 'To explore opportunities at Trent, please click here', TRENT_SHARED_BOARD],
]

const searchUrl = new URL('search/?q=', TRENT_SHARED_BOARD).href
const secondPage = searchUrl + '&startrow=25'
const when = '2026-12-29T12:00:00.000Z'
const completeRole = { id: 92001, title: 'Store Operations Lead', division: 'Westside' }
const thinRole = { id: 92002, title: 'Sales Associate', division: 'Westside' }
const parentRows = Array.from({ length: 25 }, (_, index) => ({
  id: 91000 + index, title: 'Parent Operations Lead', division: 'Common',
}))
const rolePath = id => '/job/Trent-Bengaluru-Posting/' + id + '/'
const roleUrl = id => new URL(rolePath(id), TRENT_SHARED_BOARD).href
const applicationPath = id => `/talentcommunity/apply/${id}/?locale=en_GB`

const tileHtml = ({ id, title, division }) => {
  const link = `<a class="jobTitle-link" href="${rolePath(id)}">${title}</a>`
  return `<li class="job-tile job-id-${id}" data-focus-tile=".job-id-${id}" data-url="${rolePath(id)}">
    <p>Divison ${division}</p><span>Title</span>${link.repeat(3)}
  </li>`
}

const listingHtml = (rows, start, total = 27) => {
  const range = `Showing ${start} to ${rows.length} of ${total} Jobs`
  return `<html><head><title>trentlimit Jobs</title></head><body>
    <p>${range}</p><ul>${rows.map(tileHtml).join('')}</ul><p>${range}</p>
  </body></html>`
}

const detailHtml = ({ id, title }, description) => `<html><head>
  <title>${title} Job Details</title><link rel="canonical" href="${roleUrl(id)}">
  </head><body><article itemscope itemtype="https://schema.org/JobPosting">
    <h1 itemprop="title">${title}</h1><meta itemprop="hiringOrganization" content="trentlimit">
    <meta itemprop="datePosted" content="2026-12-25T00:00:00Z">
    <meta itemprop="validThrough" content="2027-01-15T18:30:00Z">
    <div itemprop="jobLocation" itemscope><div itemprop="address" itemscope>
      <meta itemprop="addressLocality" content="Bengaluru"><meta itemprop="addressCountry" content="India">
    </div></div>
    <a href="${applicationPath(id)}">Apply now »</a>
    <div itemprop="description"><section><header><h2>Job Descriptions</h2></header>${description}</section></div>
  </article></body></html>`

const corporateHtml = (title, canonical, label, href) =>
  `<html><head><title>${title}</title><link rel="canonical" href="${canonical}"></head><body><a href="${href}">${label}</a></body></html>`

const publicResponses = [
  ...publishedPages.map(([url, ...fields]) => [url, corporateHtml(...fields)]),
  [searchUrl, listingHtml(parentRows, 1)],
  [secondPage, listingHtml([completeRole, thinRole], 26)],
  [roleUrl(completeRole.id), detailHtml(completeRole, '<p>Lead store opening checks and train inventory staff on receiving procedures.</p>')],
  [roleUrl(thinRole.id), detailHtml(thinRole, '')],
  [searchUrl, listingHtml(parentRows, 1)],
  [secondPage, listingHtml([completeRole, thinRole], 26)],
]

function corporateReplay(transform = input => input, { source = 'westside', responses = publicResponses, maxJobs } = {}) {
  const calls = []
  const provider = getScraperCatalog().find(row => row.source === source)
  const run = createCatalogScraper(provider).run({ maxJobs, now: () => new Date(when), fetchImpl: async (url, init) => {
    const [expectedUrl, html] = responses[calls.length] ?? []
    assert.deepEqual([url, init.method, init.redirect, init.credentials, init.body], [expectedUrl, 'GET', 'manual', 'omit', undefined])
    calls.push(url)
    const packet = transform({ url, html, status: 200, headers: { 'content-type': 'text/html' } }, calls.length)
    return Object.defineProperty(new Response(packet.html, { status: packet.status, headers: packet.headers }), 'url', { value: url })
  } })
  return { calls, provider, run }
}

test('registered Westside reconciles both Trent pages and retains its incomplete verified vacancy', async () => {
  const replay = corporateReplay()
  const jobs = await replay.run
  assert.deepEqual(replay.calls, publicResponses.map(([url]) => url))
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].company, 'Westside')
  assert.equal(jobs[0].jobId, String(completeRole.id))
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[0].sourceUrl, roleUrl(completeRole.id))
  assert.equal(jobs[0].applyUrl, new URL(applicationPath(completeRole.id), TRENT_SHARED_BOARD).href)
  for (const job of jobs) {
    assert.equal(generateFingerprint(normalizeScrapedJob(job, replay.provider)),
      generateFingerprint(normalizeScrapedJob({ ...job, applyUrl: job.sourceUrl }, replay.provider)))
  }
  assert.match(jobs[0].jobDescription, /Lead store opening checks/)
  const partial = jobs[1]
  assert.equal(partial.jobId, String(thinRole.id))
  assert.equal(partial.sourceDetailComplete, false)
  assert.equal(partial.sourceNativePartialDetailQualified, true)
  assert.equal(partial.sourceDetailFailureKind, 'missing-description')
  assert.equal(partial.preserveExistingSourceContent, true)
  assert.equal(partial.sourceDescription, null)
  assert.equal(partial.jobDescription, null)
  assert.equal(replay.provider.verifiedPublicJobCount, null)
  assert.equal(replay.provider.verifiedIndiaJobCount, null)
  assert.equal(replay.provider.zeroResultPolicy, 'evidence-required')
  assert.equal(replay.provider.verifiedInventoryStatus, 'complete-configured-india-roster')
  assert.equal(replay.provider.lifecycleCleanupAllowed, false)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 2)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 2)
  assert.ok(jobs.every(job => job.sourceListingComplete && job.lifecycleCleanupAllowed === false))
  const observationCounts = readSourceObservationEvidence(jobs, 'westside')
  assert.equal(observationCounts.observedRecordCount, 4)
  assert.equal(observationCounts.observedVacancyCount, 2)
  assert.equal(jobs.nativeCollectionEvidence.observations[1].declaredBoard, TRENT_SHARED_BOARD)
  const heldVacancy = jobs.nativeCollectionEvidence.vacancyObservations.find(role => role.id === String(thinRole.id))
  assert.equal(heldVacancy.publicationHold, 'native-own-description-empty-or-template')
  assert.equal(heldVacancy.country, 'India')
  assert.equal(heldVacancy.postingDate, '2026-12-25T00:00:00.000Z')
  assert.equal(heldVacancy.applyUrl, new URL(applicationPath(thinRole.id), TRENT_SHARED_BOARD).href)
  assert.deepEqual(jobs.nativeCollectionEvidence.nativeBoard, {
    reportedRows: 27, division: 'Westside', divisionRows: 2, eligibleRoleDetails: 1, verifiedPartialVacancies: 1,
    configuredIndiaRosterComplete: true,
    heldRows: [{ id: String(thinRole.id), title: thinRole.title, reason: 'native-own-description-empty-or-template' }],
  })
})

test('Westside holds an incomplete vacancy when its application link is for another posting', async () => {
  const replay = corporateReplay(packet => packet.url === roleUrl(thinRole.id)
    ? { ...packet, html: packet.html.replace(applicationPath(thinRole.id), applicationPath(completeRole.id)) } : packet)
  const jobs = await replay.run
  assert.deepEqual(jobs.map(job => job.jobId), [String(completeRole.id)])
  assert.equal(jobs.nativeCollectionEvidence.nativeBoard.verifiedPartialVacancies, 0)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('Westside measures the configured roster when a caller caps the returned postings', async () => {
  const jobs = await corporateReplay(undefined, { maxJobs: 0 }).run

  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.nativeBoard.configuredIndiaRosterComplete, true)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
})

test('registered Westside holds publication when a division changes on the closing roster', async () => {
  const replay = corporateReplay((packet, number) => number === publicResponses.length
    ? { ...packet, html: packet.html.replace('Divison Westside', 'Divison Common') }
    : packet)
  await assert.rejects(replay.run, /Trent board changed while Westside role details were collected/)
})

test('registered Westside retains a verified role when another role read times out', async () => {
  const replay = corporateReplay(packet => {
    if (packet.url === roleUrl(thinRole.id)) throw Object.assign(new Error('Role response timed out'), { code: 'ETIMEDOUT' })
    return packet
  })
  const jobs = await replay.run
  assert.deepEqual(replay.calls, publicResponses.map(([url]) => url))
  assert.deepEqual(jobs.map(job => job.jobId), [String(completeRole.id)])
  assert.equal(jobs.nativeCollectionEvidence.nativeBoard.heldRows[0].reason, 'native-role-transport-incomplete')
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('Westside reconciles the Bengaluru address with Bangalore on the listing and role page', async () => {
  const withPlace = '<div class="section-field location">Location Karnataka- Bangalore, India</div>'
  const replay = corporateReplay(packet => {
    if (packet.url === secondPage) {
      return { ...packet, html: packet.html.replaceAll('<p>Divison Westside</p>', withPlace + '<p>Divison Westside</p>') }
    }
    if (packet.url === roleUrl(completeRole.id)) {
      return { ...packet, html: packet.html.replace('content="India"', 'content="In"')
        .replace('<div itemprop="description">', '<span class="jobGeoLocation">Karnataka- Bangalore, India</span><div itemprop="description">') }
    }
    return packet
  })
  const jobs = await replay.run
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].city, 'Bengaluru')
  assert.equal(jobs[0].country, 'India')
  const address = jobs[0].nativeSourceRecord.posting.jobLocation[0].address
  assert.equal(address.nativeAddressCountry, 'In')
  assert.equal(address.nativeWorksiteLabels.role, 'Karnataka- Bangalore, India')
})

test('Westside reconciles store formatting and an explicitly listed Rajasthan worksite', async () => {
  const samples = [
    { locality: 'W020- Vadodara  - Gujarat (W02', region: 'Guja', label: 'W020- Vadodara - Gujarat (W02 , Gujarat, India' },
    { locality: 'Bhiwadi', region: 'Raja', label: 'Rajasthan- Jaipur &amp; Bhiwadi, India' },
  ]
  for (const { locality, region, label } of samples) {
    const replay = corporateReplay(packet => {
      if (packet.url === secondPage) {
        return { ...packet, html: packet.html.replace('<p>Divison Westside</p>',
          `<div class="section-field location">Location ${label}</div><p>Divison Westside</p>`) }
      }
      if (packet.url === roleUrl(completeRole.id)) {
        return { ...packet, html: packet.html.replace('content="Bengaluru"', `content="${locality}"`)
          .replace('<meta itemprop="addressCountry" content="India">',
            `<meta itemprop="addressCountry" content="In"><meta itemprop="addressRegion" content="${region}">`)
          .replace('<div itemprop="description">', `<span class="jobGeoLocation">${label}</span><div itemprop="description">`) }
      }
      return packet
    })
    const jobs = await replay.run
    assert.equal(jobs.length, 2)
    const worksite = jobs[0].nativeSourceRecord.posting.jobLocation[0].address
    assert.equal(worksite.addressCountry, 'India')
    assert.equal(worksite.nativeAddressCountry, 'In')
    assert.equal(worksite.nativeWorksiteLabels.listing, worksite.nativeWorksiteLabels.role)
  }
})

function countryOnlyReplay({ roleLabel = 'Karnataka, India', applicationId = thinRole.id,
  expires = '2027-01-15T18:30:00Z' } = {}) {
  return corporateReplay(packet => {
    if (packet.url === secondPage) {
      return { ...packet, html: packet.html.replaceAll('<p>Divison Westside</p>',
        '<div class="section-field location">Location Karnataka, India</div><p>Divison Westside</p>') }
    }
    if (packet.url === roleUrl(thinRole.id)) {
      return { ...packet, html: packet.html.replace('content="Bengaluru"', 'content="Pipariya Shahnai, India"')
        .replace('<meta itemprop="addressCountry" content="India">',
          '<meta itemprop="addressCountry" content="In"><meta itemprop="addressRegion" content="Karn">')
        .replace('<div itemprop="description">', `<span class="jobGeoLocation">${roleLabel}</span><div itemprop="description">`)
        .replace(applicationPath(thinRole.id), applicationPath(applicationId))
        .replace('2027-01-15T18:30:00Z', expires) }
    }
    return packet
  })
}

test('Westside retains a current vacancy with independently verified India scope and unresolved locality', async () => {
  const replay = countryOnlyReplay()
  const jobs = await replay.run
  const vacancy = jobs.find(job => job.jobId === String(thinRole.id))
  assert.equal(vacancy.country, 'India')
  assert.equal(vacancy.location, 'India')
  assert.equal(vacancy.city, null)
  assert.equal(vacancy.state, null)
  const normalized = normalizeScrapedJob(vacancy, replay.provider)
  assert.equal(getValidIndiaCityForJob(normalized), null)
  assert.equal(normalized.remoteStatus, null)
  assert.equal(vacancy.applyUrl, new URL(applicationPath(thinRole.id), TRENT_SHARED_BOARD).href)
  assert.equal(vacancy.sourceDetailComplete, false)
  assert.equal(vacancy.sourceNativePartialDetailQualified, true)
  assert.equal(vacancy.sourceDetailFailureKind, 'unresolved-worksite')
  assert.equal(vacancy.sourceDescription, null)
  assert.equal(vacancy.preserveExistingSourceContent, true)
  assert.equal(vacancy.applicationVisited, false)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  const { posting } = vacancy.nativeSourceRecord
  assert.deepEqual(posting.nativeMicrodataIssues, ['native-microdata-visible-country-unresolved'])
  assert.equal(posting.jobLocation[0].address.addressLocality, 'Pipariya Shahnai, India')
  const observation = jobs.nativeCollectionEvidence.vacancyObservations.find(row => row.id === vacancy.jobId)
  assert.equal(observation.country, 'India')
  assert.equal(observation.nativeLocality, null)
  assert.equal(observation.publicationHold, 'native-local-worksite-unqualified')
  assert.deepEqual(replay.calls, publicResponses.map(([url]) => url))
})

test('Westside holds a country-only role with conflicting labels, a mismatched application or an expired posting', async () => {
  for (const options of [{ roleLabel: 'Maharashtra, India' }, { applicationId: completeRole.id },
    { expires: '2026-12-27T18:30:00Z' }]) {
    const jobs = await countryOnlyReplay(options).run
    assert.deepEqual(jobs.map(job => job.jobId), [String(completeRole.id)])
  }
})

test('Westside preserves an unverified worksite and skips expired vacancy observations', async () => {
  const replay = corporateReplay(packet => {
    if (packet.url === secondPage) {
      return { ...packet, html: packet.html.replace('<p>Divison Westside</p>',
        '<div class="section-field location">Location W020-Gujarat, Gujarat, India</div><p>Divison Westside</p>') }
    }
    if (packet.url === roleUrl(completeRole.id)) {
      return { ...packet, html: packet.html.replace('content="Bengaluru"', 'content="W020-Gujarat"')
        .replace('<meta itemprop="addressCountry" content="India">',
          '<meta itemprop="addressCountry" content="In"><meta itemprop="addressRegion" content="Guja">')
        .replace(applicationPath(completeRole.id), applicationPath(thinRole.id))
        .replace('<div itemprop="description">', '<span class="jobGeoLocation">W020-Gujarat , Maharashtra, India</span><div itemprop="description">') }
    }
    return packet.url === roleUrl(thinRole.id)
      ? { ...packet, html: packet.html.replace('2027-01-15T18:30:00Z', '2026-12-27T18:30:00Z') } : packet
  })
  const jobs = await replay.run
  assert.equal(jobs.length, 0)
  assert.equal(readSourceObservationEvidence(jobs, 'westside').observedVacancyCount, 1)
  const [observation] = jobs.nativeCollectionEvidence.vacancyObservations
  assert.equal(observation.id, String(completeRole.id))
  assert.equal(observation.country, null)
  assert.equal(observation.applyUrl, null)
})

test('registered Trent reads the current Common division without visiting Westside role details', async () => {
  const [commonRole] = parentRows
  const roster = listingHtml([completeRole, commonRole], 1, 2)
  const responses = [
    ...publicResponses.slice(1, 3),
    [searchUrl, roster],
    [roleUrl(commonRole.id), detailHtml(commonRole, '<p>Coordinate store inventory reconciliation and document delivery exceptions.</p>')],
    [searchUrl, roster],
  ]
  const replay = corporateReplay(undefined, { source: 'trent', responses })
  assert.equal(replay.provider.zeroResultPolicy, 'evidence-required')
  assert.equal(replay.provider.verifiedInventoryStatus, 'complete-configured-india-roster')
  const jobs = await replay.run
  assert.deepEqual(replay.calls, responses.map(([url]) => url))
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].company, 'Trent')
  assert.equal(jobs[0].jobId, String(commonRole.id))
  assert.equal(readInventoryEvidence(jobs).listingComplete, true)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(readSourceObservationEvidence(jobs, 'trent').sourceScopeComplete, false)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('registered Trent requires matching India country-only evidence on the roster and role page', async () => {
  const commonRole = { id: 91001, title: 'Customer Analytics', division: 'Common' }
  for (const [listingLabel, typedCountry, retained] of [['India', '', true], ['Canada', '', false], ['India', 'Canada', false]]) {
    const country = typedCountry ? `<meta itemprop="addressCountry" content="${typedCountry}">` : ''
    const roster = listingHtml([commonRole], 1, 1).replace('<p>Divison Common</p>',
      `<div class="section-field location">Location ${listingLabel}</div><p>Divison Common</p>`)
    const detail = detailHtml(commonRole, '')
      .replace('<meta itemprop="addressLocality" content="Bengaluru"><meta itemprop="addressCountry" content="India">',
        `<meta itemprop="streetAddress" content="India">${country}`)
      .replace('<div itemprop="description">', '<span class="jobGeoLocation">India</span><div itemprop="description">')
    const responses = [...publicResponses.slice(1, 3), [searchUrl, roster], [roleUrl(commonRole.id), detail], [searchUrl, roster]]
    const jobs = await corporateReplay(undefined, { source: 'trent', responses }).run
    const evidence = readInventoryEvidence(jobs)
    assert.equal(evidence.listingComplete, retained)
    assert.equal(evidence.lifecycleCleanupAllowed, false)
    assert.equal(jobs.length, Number(retained))
    if (retained) {
      const [job] = jobs
      assert.equal(job.country, 'India')
      assert.equal(job.city, null)
      assert.equal(job.state, null)
      assert.equal(job.sourceDetailFailureKind, 'unresolved-worksite')
      assert.equal(job.sourceDescription, null)
      assert.equal(job.sourceListingComplete, true)
      assert.equal(job.sourceScopeComplete, false)
    }
  }
})

test('registered Westside stops if the Westside corporate delegation changes', async () => {
  const replay = corporateReplay(packet => ({ ...packet, html: packet.html.replace(TRENT_CORPORATE_HOME, 'https://jobs.example.test/') }))
  await assert.rejects(replay.run, /active Westside corporate delegation changed/)
  assert.deepEqual(replay.calls, [FIRST_PARTY_ROOT_URL])
})

test('registered Westside stops on a terminal response before reading its body', async () => {
  let bodyRead = false
  const replay = corporateReplay(packet => packet.url === TRENT_CORPORATE_HOME ? { ...packet, status: 429, headers: { 'retry-after': '90' },
    html: new ReadableStream({ pull(controller) { bodyRead = true; controller.close() } }, { highWaterMark: 0 }) } : packet)
  await assert.rejects(replay.run, error => error.status === 429 && error.abortRetries && error.lifecycleCleanupAllowed === false
    && error.sourceAudit?.responses.at(-1).retryAfter === '90')
  assert.deepEqual(replay.calls, [FIRST_PARTY_ROOT_URL, TRENT_CORPORATE_HOME])
  assert.equal(bodyRead, false)
})
