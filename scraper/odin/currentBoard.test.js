import assert from 'node:assert/strict'
import test from 'node:test'

import { createNativeGetSource, PUBLIC_NATIVE_GET_PROFILES } from '../../scraper-support/native-sources/publicNativeGetSources/nativeCareers.js'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readOdinPublisherRoles } from './currentBoard.js'
import { createOdinScraper } from './script.js'

const profile = PUBLIC_NATIVE_GET_PROFILES.odin
const boardId = '887cb068-f5af-4266-a898-6912f1bee72f'
const notionRead = 'https://joinodin.notion.site/api/v3/loadCachedPageChunkV2'
const fixtureId = number => String(number).padStart(8, '0') + '-aaaa-4bbb-8ccc-ddddeeeeffff'
const spaceId = fixtureId(1)
const body = '<p>Lead engineering work on the reporting platform.</p>'
const organization = {
  name: 'Odin', organizationId: profile.organizationId, hostedJobsPageSlug: 'odin',
  publicWebsite: profile.primaryURL, customJobsPageUrl: null, isDemoOrg: false,
}
const publish = (number, title) => {
  const id = fixtureId(number)
  const jobUrl = profile.boardURL + '/' + id
  return {
    id, title, jobUrl, applyUrl: jobUrl + '/application', isListed: true, location: 'London',
    address: { postalAddress: { addressLocality: 'London', addressCountry: 'United Kingdom' } },
    secondaryLocations: [], descriptionHtml: body, employmentType: 'FullTime',
    workplaceType: 'Hybrid', publishedAt: '2026-12-01T12:00:00.000+00:00',
  }
}
const listed = publish(2, 'Platform Engineer')
const feedOnly = publish(3, 'Engineering Manager')
const records = [listed, feedOnly]

function ashbyHtml(model) {
  return '<script>window.__appData = ' + JSON.stringify(model) + ';</script>'
}

function hostedDetails(record) {
  const posting = {
    id: record.id, title: record.title, locationName: record.location, isListed: true, isConfidential: false,
    descriptionHtml: record.descriptionHtml, employmentType: record.employmentType, workplaceType: record.workplaceType,
  }
  const schema = {
    '@type': 'JobPosting', title: record.title, description: record.descriptionHtml,
    identifier: { name: 'Odin', value: record.id },
    hiringOrganization: { name: 'Odin', sameAs: profile.primaryURL },
  }
  return '<meta property="og:url" content="' + record.jobUrl + '">'
    + '<script type="application/ld+json">' + JSON.stringify(schema) + '</script>'
    + ashbyHtml({ organization, posting })
}

function block(id, parent, type, title, content) {
  return { id, parent_id: parent, space_id: spaceId, type, alive: true, properties: { title }, content }
}

function notionPage(root, children, cursors) {
  return {
    spaceId, cursors, recordMap: { block: Object.fromEntries([root, ...children]
      .map(item => [item.id, { value: { value: item } }])) },
  }
}

function replay({ replaceClosingPage = false, boardCursors = [], blocked = false } = {}) {
  let phase = 0
  const requests = [], audits = [], observations = []
  const receipt = (url, value, status = 200) => ({
    url, status, headers: { 'content-type': typeof value === 'string' ? 'text/html' : 'application/json' },
    bodyBase64: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64'),
  })
  const fetchPage = async (url, init = {}) => {
    init.signal?.throwIfAborted()
    requests.push({ url, method: init.method ?? 'GET' })
    if (url === profile.primaryURL) {
      phase++
      const element = ['$','$L40',null,{ href: profile.primaryPages[1], children: 'Careers' }]
      const frame = JSON.stringify([1, 'a:' + JSON.stringify(element) + '\n'])
      return receipt(url, '<script>self.__next_f.push(' + frame + ')</script>')
    }
    if (url === notionRead) {
      assert.equal(init.method, 'POST')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.headers['Content-Type'], 'application/json')
      const request = JSON.parse(init.body)
      const id = request.page.id
      assert.deepEqual(request, { page: { id }, cursor: { stack: [] }, verticalColumns: false })
      if (blocked) return receipt(url, { error: 'Rate limited' }, 429)
      const rolePageId = fixtureId(replaceClosingPage && phase === 2 ? 5 : 4)
      if (id === boardId) {
        const heading = block(fixtureId(6), boardId, 'header', [['Open Roles']])
        const role = block(rolePageId, boardId, 'page', [[listed.title]])
        const root = block(boardId, fixtureId(8), 'page', [['Careers at Odin']], [heading.id, role.id])
        return receipt(url, notionPage(root, [heading, role], boardCursors))
      }
      assert.equal(id, rolePageId)
      const apply = block(fixtureId(7), id, 'text', [['Apply here', [['a', listed.applyUrl]]]])
      return receipt(url, notionPage(block(id, boardId, 'page', [[listed.title]], [apply.id]), [apply], []))
    }
    if (url === profile.publicAPIURL) return receipt(url, { apiVersion: '1', jobs: records })
    if (url === profile.boardURL) return receipt(url, ashbyHtml({ organization, jobBoard: { jobPostings: records },
      routerPrefix: '/', maintenanceMode: false }))
    const record = records.find(item => item.jobUrl === url)
    assert.ok(record, 'unrecognized read ' + url)
    return receipt(url, hostedDetails(record))
  }
  return { requests, audits, observations, options: {
    fetchPage, now: () => '2026-12-30T03:30:00.000Z',
    onAudit: audit => audits.push(audit), onRecords: rows => observations.push(rows),
  } }
}

test('registered Odin scraper returns the stable Notion-backed posting and retains the Ashby-only observation', async () => {
  const fixture = replay()
  const scraper = buildScrapers().find(item => item.name === 'odin')
  const jobs = await scraper.run(fixture.options)
  assert.deepEqual(jobs.map(job => [job.jobId, job.requisitionId, job.title, job.country, job.applyUrl]),
    [[listed.id, null, listed.title, 'United Kingdom', listed.applyUrl]])
  assert.equal(fixture.audits[0].countryFilter, 'Global')
  assert.equal(fixture.audits[0].employerBindingQualified, true)
  assert.match(fixture.audits[0].publisherBoardIssue, /role or board renderer changed/)
  assert.equal(fixture.audits[0].publisherPagesFetched, 4)
  assert.deepEqual(fixture.observations[0].map(job => [job.jobId, job.sourceCurrentNativePostingIdentityQualified]),
    [[listed.id, true], [feedOnly.id, false]])
  assert.equal(readSourceObservationEvidence(jobs, 'odin').observedRecordCount, 2)
  assert.equal(readInventoryEvidence(jobs).pagesFetched, fixture.requests.length)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.ok(fixture.requests.every(request => !request.url.endsWith('/application')))
})

test('a verified hosted board adds its posting while an output cap keeps the listing incomplete', async () => {
  const scraper = createNativeGetSource('odin', {}, {
    readPublisherBinding: readOdinPublisherRoles,
    readPublisherBoard: async audit => {
      assert.equal(audit.opening.qualified, true)
      assert.equal(audit.closing.qualified, true)
      return { postingIds: records.map(record => record.id), url: profile.boardURL, linkedFromRole: listed.jobUrl }
    },
  })
  const all = await scraper.run(replay().options)
  assert.deepEqual(all.map(job => job.jobId), [listed.id, feedOnly.id])
  assert.deepEqual(all[1].sourcePublisherBoard, { url: profile.boardURL, linkedFromRole: listed.jobUrl })
  assert.equal(all[1].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(all).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(all).lifecycleCleanupAllowed, false)

  const limited = await scraper.run({ ...replay().options, maxJobs: 1 })
  assert.equal(limited.length, 1)
  assert.equal(limited[0].sourceListingComplete, false)
  assert.equal(readInventoryEvidence(limited).listingComplete, false)
  assert.equal(readInventoryEvidence(limited).reportedTotal, 2)
})

test('a job cap preserves the uncapped Odin observations', async () => {
  const fixture = replay()
  const scraper = buildScrapers().find(item => item.name === 'odin')
  const jobs = await scraper.run({ ...fixture.options, maxJobs: 0 })
  assert.equal(jobs.length, 0)
  assert.equal(fixture.audits[0].candidateCount, 1)
  assert.equal(readSourceObservationEvidence(jobs, 'odin').observedRecordCount, 2)
})

test('Odin withholds a role when its board handoff changes during collection', async () => {
  const fixture = replay({ replaceClosingPage: true })
  const jobs = await createOdinScraper().run(fixture.options)
  assert.equal(jobs.length, 0)
  assert.equal(fixture.observations[0].find(job => job.jobId === listed.id).stableAcrossPhases, false)
})

test('an incomplete or rate-limited Notion page cannot qualify Ashby postings', async () => {
  for (const settings of [{ boardCursors: [{ stack: ['more'] }] }, { blocked: true }]) {
    const fixture = replay(settings)
    const jobs = await createOdinScraper().run(fixture.options)
    assert.equal(jobs.length, 0)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(fixture.audits[0].employerBindingQualified, false)
    assert.equal(fixture.observations[0].length, 2)
    assert.equal(fixture.requests.filter(request => request.url === notionRead).length, settings.blocked ? 1 : 2)
  }
})
