import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import {
  CAREERS_PAGE_URL,
  COMPANY,
  createPrismaScraper,
  hasOfficialCareersPageSignal,
  hasOfficialRipplingJobsSignal,
  RIPPLING_JOBS_URL,
  SOURCE,
} from './script.js'

const boardUrl = 'https://ats.rippling.com/prisma-careers/jobs'
const rendererPath = '/site-static/_next/static/immutable/chunks/open-roles.js'
const rendererUrl = new URL(rendererPath, CAREERS_PAGE_URL).href
const flightPayload = '43:I' + JSON.stringify([510073, [rendererPath], 'OpenRoles']) + '\n1:["$L43"]'
const careersHtml = `
  <title>Careers | Prisma</title>
  <link rel="canonical" href="${CAREERS_PAGE_URL}">
  <h1>Join Prisma</h1>
  <section id="open-positions"><h2>Open roles</h2><p>Loading roles…</p></section>
  <script src="${rendererPath}"></script>
  <script>self.__next_f.push(${JSON.stringify([1, flightPayload])})</script>
`
const renderer = 'register([0,510073,e=>{e.s(["OpenRoles",0,function(){fetch("' + RIPPLING_JOBS_URL + '")}])}])'

const id = 'd3fc3569-7c92-456c-a752-8e90008e26d2'
const roleUrl = boardUrl + '/' + id
const record = {
  uuid: id,
  name: 'Software Engineer',
  department: { label: 'Engineering' },
  url: roleUrl,
  workLocation: { label: 'Remote (Germany)' },
}
const board = {
  slug: 'prisma-careers',
  companyName: 'Prisma Data, Inc.',
  boardURL: boardUrl,
  boardType: 'RIPPLING',
  isTest: false,
}
const post = {
  uuid: id,
  url: roleUrl,
  name: record.name,
  companyName: board.companyName,
  board,
  unlistedFromSearch: false,
  department: { name: 'Engineering' },
  workLocations: ['Remote (Germany)', 'Bengaluru, Karnataka, India'],
  description: { company: '<p>We build developer tools.</p>', role: '<p>Build database integrations and maintain engineering documentation.</p>' },
  employmentType: { label: 'Full-Time' },
  datePosted: '2026-09-02',
  activeJobApplication: { basicQuestions: [{ oid: 'first_name' }] },
}

function detailHtml(jobPost = post) {
  const model = {
    page: '/[jobBoardSlug]/jobs/[jobId]',
    query: { jobId: id, jobBoardSlug: 'prisma-careers' },
    props: { pageProps: { apiData: { jobBoard: board, jobPost } } },
  }
  return `
    <link rel="canonical" href="${roleUrl}">
    <h1>${jobPost.name}</h1>
    <div class="ATS_htmlPreview">${jobPost.description.company}${jobPost.description.role}</div>
    <button data-testid="Apply now" data-disabled="false">Apply now</button>
    <script id="__NEXT_DATA__" type="application/json">${JSON.stringify(model)}</script>
  `
}

const pages = { [CAREERS_PAGE_URL]: careersHtml, [rendererUrl]: renderer, [roleUrl]: detailHtml() }

test('validates the Prisma careers page and exact Rippling role identifiers', () => {
  assert.equal(SOURCE, 'prisma')
  assert.equal(COMPANY, 'Prisma')
  assert.equal(CAREERS_PAGE_URL, 'https://www.prisma.io/company/careers')
  assert.equal(hasOfficialCareersPageSignal(careersHtml), true)
  assert.equal(hasOfficialCareersPageSignal('<html><body>Join Prisma</body></html>'), false)
  assert.equal(hasOfficialRipplingJobsSignal([record]), true)
  assert.equal(hasOfficialRipplingJobsSignal([{ ...record, url: boardUrl + '/f055f01a-81c0-4d92-bbe1-6d6e7a8112df' }]), false)
})

test('reads the declared feed and maps an India worksite from the native public role', async () => {
  const requested = []
  const jobs = await createPrismaScraper().run({
    fetchText: async url => {
      requested.push(url)
      return pages[url]
    },
    fetchJson: async url => {
      requested.push(url)
      return [record]
    },
    now: () => new Date('2026-09-03T00:00:00.000Z'),
  })

  assert.deepEqual(requested, [
    CAREERS_PAGE_URL, rendererUrl, RIPPLING_JOBS_URL, roleUrl, CAREERS_PAGE_URL, rendererUrl, RIPPLING_JOBS_URL, roleUrl,
  ])
  assert.equal(jobs.length, 1)
  const [job] = jobs
  assert.equal(job.source, SOURCE)
  assert.equal(job.title, 'Software Engineer')
  assert.equal(job.location, 'Bengaluru, Karnataka, India')
  assert.equal(job.city, 'Bengaluru')
  assert.equal(job.state, 'Karnataka')
  assert.equal(job.country, 'India')
  assert.match(job.jobDescription, /Build database integrations/)
  assert.equal(job.postingDate, '2026-09-02')
  assert.equal(job.scrapedAt, '2026-09-03T00:00:00.000Z')
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('reports general applications as intakes even if the listing mentions India', async () => {
  const jobs = await createPrismaScraper().run({
    fetchText: async url => {
      assert.notEqual(url, roleUrl)
      return pages[url]
    },
    fetchJson: async () => [{
      ...record,
      name: 'General Applications: Engineering',
      workLocation: { label: 'Remote (India)' },
    }],
  })

  assert.deepEqual(jobs, [])
  assert.equal(readInventoryEvidence(jobs)?.status, 'verified-empty')
  assert.equal(readInventoryEvidence(jobs)?.reportedTotal, 0)
  assert.equal(readSourceObservationEvidence(jobs, SOURCE)?.observedVacancyCount, 0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('Prisma holds inventory verification when a public location has unresolved geography', async () => {
  for (const label of ['Remote', 'Bengaluru, India / London, United Kingdom']) {
    const jobs = await createPrismaScraper().run({
      fetchText: async url => url === roleUrl ? detailHtml({ ...post, workLocations: [label] }) : pages[url],
      fetchJson: async () => [{ ...record, workLocation: { label } }],
    })
    assert.deepEqual([...jobs], [])
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  }
})

test('Prisma rejects changed role-level worksites even when native list rows agree', async () => {
  let roleReads = 0
  await assert.rejects(createPrismaScraper().run({
    fetchText: async url => {
      if (url !== roleUrl) return pages[url]
      return ++roleReads === 1 ? pages[url] : detailHtml({ ...post, workLocations: ['Remote (Germany)', 'Mumbai, India'] })
    },
    fetchJson: async () => [record],
  }), /native role content or worksite changed/)
  assert.equal(roleReads, 2)
})

test('rejects a broken handoff before reading the Rippling feed', async () => {
  await assert.rejects(createPrismaScraper().run({
    fetchText: async () => '<html><body><h1>Careers</h1></body></html>',
  }), /careers page no longer matches the verified first-party surface/i)

  await assert.rejects(createPrismaScraper().run({
    fetchText: async url => url === rendererUrl ? renderer.replace(RIPPLING_JOBS_URL, 'https://example.invalid/jobs') : pages[url],
    fetchJson: async () => assert.fail('do not read a feed whose declaration changed'),
  }), /OpenRoles client no longer fetches the verified Rippling feed/i)
})

test('rejects conflicting worksites and changes to the opening roster', async () => {
  await assert.rejects(createPrismaScraper().run({
    fetchText: async url => url === roleUrl ? detailHtml({ ...post, workLocations: ['Bengaluru, India'] }) : pages[url],
    fetchJson: async () => [record],
  }), /role worksite conflicts/)

  let reads = 0
  await assert.rejects(createPrismaScraper().run({
    fetchText: async url => pages[url],
    fetchJson: async () => ++reads === 1 ? [record] : [],
  }), /public roster changed/)
})
