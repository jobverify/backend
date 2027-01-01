import assert from 'node:assert/strict'
import test from 'node:test'
import provider from '../../scraper/vdart/provider.js'
import { CAREERS_URL, HOMEPAGE_URL, run } from '../../scraper/vdart/script.js'
import { STAFFING_URL } from '../../scraper/vdart/staffingBoard.js'
import { createCatalogScraper, getScraperCatalog } from '../providers/index.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../utils/inventoryEvidence.js'
import { analyzePublishableJobs } from '../utils/publishableJobMetrics.js'

const archive = HOMEPAGE_URL + 'internal-vacancies/'
const native = HOMEPAGE_URL + 'wp-json/wp/v2/job_listings'
const sharedAction = 'https://cta-redirect.hubspot.com/cta/redirect/8713296/adc414b2-1fcd-4092-9ef2-c3aebe7515da'
const oldRole = {
  id: 11, url: archive + 'vdj11/', title: 'Trainee Recruiter - India', code: 'VDJ11', date: '2022-05-05T15:05:07',
  location: 'Trichy', apply: '<a href="mailto:wearehiring@vdartinc.com">Apply Now</a>',
}
const freshRole = {
  id: 22, url: archive + 'software-engineer', title: 'Software Engineer', date: '2026-12-18T14:17:46',
  location: 'Trichy, Tamil Nadu, India',
  apply: '<a href="' + sharedAction + '"><img alt="Apply Now"></a>',
}
const careers = '<a href="/internal-vacancies/">View our current vacancies</a>'
const page = (body, head = '') => '<html><head>' + head + '</head><body>' + body + '</body></html>'
const canonical = url => '<link rel="canonical" href="' + url + '">'
const htmlArchive = (roles, next = '') => page('<ul class="job-listing-archive-list">' + roles.map(role =>
  '<li class="job-listing-archive-list-item"><article id="job-listing-' + role.id + '">'
  + '<div class="job-listing-label">VDart Inc</div><a href="' + role.url + '">' + role.title + '</a>'
  + (role.code ? '<div class="job-listing-code">' + role.code + '</div>' : '')
  + '</article></li>').join('') + '</ul>', next ? '<link rel="next" href="' + next + '">' : '')
const detail = role => page(
  '<div class="elementor-location-single job_listings post-' + role.id + ' status-publish">'
  + '<h2>' + role.title + '</h2><h2>Job Description</h2>'
  + '<div data-widget_type="text-editor.default">'
  + '<p>Job Title: ' + role.title + '<br>Location: ' + role.location + '</p>'
  + '<p>Key Responsibilities:</p><ul><li>Develop software for the engineering team and maintain the deployment process.</li></ul>'
  + '<p>Skillset Requirements:</p><ul><li>Help the team diagnose recurring build problems and test new features.</li></ul>'
  + (role.notice ? '<p>' + role.notice + '</p>' : '') + '</div>'
  + '<h2>Job Requirements</h2><div data-widget_type="text-editor.default">' + role.apply + '</div></div>',
  '<link rel="alternate" type="application/json" href="' + native + '/' + role.id + '">'
  + '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage', url: role.url, datePublished: role.date + '+00:00' }],
  }) + '</script>',
)
const jsonRole = role => ({
  id: role.id, link: role.url, type: 'job_listings', status: 'publish', title: { rendered: role.code || role.title },
  date_gmt: role.date, modified_gmt: '2026-12-29T00:00:00',
  _links: { self: [{ href: native + '/' + role.id }], collection: [{ href: native }] },
})

const fixture = (roles = [oldRole, freshRole], { paged = false, change, staffing } = {}) => {
  const requests = []
  const count = url => requests.filter(entry => entry === url).length
  const fetchImpl = async (url, options) => {
    assert.equal(options.redirect, 'manual')
    assert.equal(options.credentials, 'omit')
    assert.ok(options.signal instanceof AbortSignal)
    requests.push(url)
    const response = (body, { status = 200, headers = {} } = {}) => {
      const isJson = typeof body !== 'string'
      const result = new Response(isJson ? JSON.stringify(body) : body, {
        status, headers: { 'content-type': isJson ? 'application/json' : 'text/html', ...headers },
      })
      Object.defineProperty(result, 'url', { value: url })
      return result
    }
    const override = change?.(url, count(url), response)
    if (override) return override
    const staffingResponse = staffing?.(url, options, count(url), response)
    if (staffingResponse) return staffingResponse
    assert.equal(options.method, 'GET')
    if (url === HOMEPAGE_URL) return response(page('<a href="' + CAREERS_URL + '">Careers</a>', canonical(url)))
    if (url === CAREERS_URL) {
      const link = staffing ? '<a href="http://vdart.com/careers/current-opportunities/">View all current opportunities</a>' : ''
      return response(page(careers + link, canonical(url)))
    }
    if (url === archive) return response(htmlArchive(paged ? roles.slice(0, 1) : roles, paged ? archive + 'page/2/' : ''))
    if (url === archive + 'page/2/' && paged) return response(htmlArchive(roles.slice(1)))
    if (url === native || paged && url === native + '?page=2') {
      const records = !paged ? roles : url === native ? roles.slice(0, 1) : roles.slice(1)
      return response(records.map(jsonRole), { headers: {
        'x-wp-total': String(roles.length), 'x-wp-totalpages': paged ? '2' : '1',
        ...(paged && url === native ? { link: '<' + native + '?page=2>; rel="next"' } : {}),
      } })
    }
    const role = roles.find(entry => url === entry.url || url === native + '/' + entry.id)
    if (role) return response(url === role.url ? detail(role) : jsonRole(role))
    assert.fail('Unadvertised VDart request ' + url)
  }
  return { requests, count, fetchImpl, requestIntervalMs: 0 }
}

test('registered VDart source uses the corporate archive and retains original role dates', async () => {
  const registered = getScraperCatalog().find(entry => entry.source === 'vdart')
  assert.equal(registered.companyCareerPage, provider.companyCareerPage)
  assert.equal(registered.jobsBoardUrl, archive)
  assert.equal(registered.zeroResultPolicy, 'coverage-gap')
  const input = fixture()
  const jobs = await createCatalogScraper(registered).run(input)
  assert.deepEqual(jobs.map(job => [job.jobId, job.postingDate, job.country]), [
    ['11', '2022-05-05T15:05:07.000Z', 'India'], ['22', '2026-12-18T14:17:46.000Z', 'India'],
  ])
  assert.equal(jobs[0].requisitionId, 'VDJ11')
  assert.equal(jobs[0].applyUrl, 'mailto:wearehiring@vdartinc.com')
  assert.equal(jobs[1].applyUrl, freshRole.url)
  assert.equal(jobs[1].sourceApplicationEvidence.href, sharedAction)
  assert.match(jobs[1].sourceDescription, /diagnose recurring build problems/)
  assert.deepEqual(analyzePublishableJobs(jobs, { now: '2026-12-30' }).eligibleJobs.map(job => job.jobId), ['22'])
  assert.equal(jobs.nativeCollectionEvidence.internalDirectoryReconciled, true)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(input.count(archive), 2)
  assert.equal(input.count(native), 2)
})

test('VDart follows and rechecks matching advertised archive and WordPress pages', async () => {
  const input = fixture(undefined, { paged: true })
  const jobs = await run(input)
  assert.equal(jobs.length, 2)
  assert.equal(jobs.nativeCollectionEvidence.wordpressPages, 2)
  assert.equal(jobs.nativeCollectionEvidence.archivePages, 2)
  assert.equal(input.count(native + '?page=2'), 2)
  assert.equal(input.count(archive + 'page/2/'), 2)
})

test('VDart records uncertain and closed listings without publishing those roles', async () => {
  const unknown = { ...oldRole, title: 'Trainee Recruiter', apply: '' }
  const closed = { ...freshRole, notice: 'This position has been filled.' }
  const jobs = await run(fixture([unknown, closed]))
  assert.equal(jobs.length, 0)
  assert.deepEqual(jobs.nativeCollectionEvidence.rows.map(role => role.state), ['unknown-worksite', 'closed'])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('VDart rejects a native date conflict and a changing closing roster', async () => {
  const dateMismatch = fixture(undefined, {
    change: (url, count, respond) => url === native + '/11' && respond(jsonRole({ ...oldRole, date: '2026-12-29T11:00:00' })),
  })
  await assert.rejects(run(dateMismatch), /publication dates disagree/)
  const drift = fixture(undefined, {
    change: (url, count, respond) => url === archive && count === 2 && respond(htmlArchive([oldRole])),
  })
  await assert.rejects(run(drift), /vacancy inventory changed during collection/)
})

test('VDart stops on a denied corporate careers response', async () => {
  const denied = fixture(undefined, {
    change: (url, count, respond) => url === CAREERS_URL && respond('Access denied', { status: 403 }),
  })
  await assert.rejects(run(denied), error => error.status === 403)
  assert.deepEqual(denied.requests, [HOMEPAGE_URL, CAREERS_URL])
})

function staffingFixture({ duplicate = false, denied = false } = {}) {
  const embed = 'https://jobsapi.ceipal.com'
  const apiKey = 'public_widget_key_example'
  const portal = 'public_portal_identifier'
  const frame = embed + '/APISource/v3/index.html?api_key=' + apiKey + '&cp_id=' + portal
  const script = embed + '/APISource/v3/js/app.min.js'
  const endpoint = 'https://careerapi.ceipal.com/' + apiKey + '/CareerPortalJobPostings/'
  const row = (id, country) => ({
    id: String(id), job_code: 'ABC-' + id, public_job_title: 'Staffing role ' + id, country,
    multpile_job_location: '', remote_opportunities: 0,
  })
  return (url, options, visit, response) => {
    if (url === STAFFING_URL) return response(page(
      '<iframe data-lazy-src="' + frame + '"></iframe><script src="' + embed + '/APISource/widget.js" data-ceipal-api-key="'
      + apiKey + '" data-ceipal-career-portal-id="' + portal + '"></script>', canonical(url),
    ))
    if (url === frame) return response(page(
      '<form id="job_postings_filter" method="post"><select name="sortorder"><option value="asc">Date Posted - Old</option></select></form>'
      + '<script src="js/app.min.js"></script>',
    ))
    if (url === script) return response(
      'const api_url = "https://careerapi.ceipal.com/";\nvar ajax_url = api_url + api_key + "/";\n'
      + 'function loadJobPostings(page) {\n  fdata.append(\'from_career_portal\', 1);\n'
      + '  return { url: api_prerequisites + \'CareerPortalJobPostings/?page=\' + page, type: "POST" };\n}',
      { headers: { 'content-type': 'application/javascript' } },
    )
    if (!url.startsWith(endpoint + '?page=')) return null
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Origin, embed)
    assert.equal(options.body.get('method'), 'CareerPortalJobPostings')
    assert.equal(options.body.get('cp_id'), portal)
    assert.equal(options.body.get('from_career_portal'), '1')
    assert.equal(options.body.get('sortorder'), 'asc')
    const index = Number(new URL(url).searchParams.get('page'))
    assert.equal(options.body.get('page'), String(index))
    if (denied) return response('Rate limited', { status: 429 })
    const first = index === 1
    const results = first ? [row(301, 'India'), row(302, 'United States')]
      : [duplicate ? row(302, 'United States') : row(303, 'Canada')]
    return response({
      count: 3, limit: 2, num_pages: 2, page_number: index, page_count: results.length,
      next: first ? endpoint + '?page=2' : null, previous: first ? null : endpoint, results,
    })
  }
}

test('registered VDart verifies the published staffing roster without attributing client roles to the employer', async () => {
  const registered = getScraperCatalog().find(entry => entry.source === 'vdart')
  const input = fixture(undefined, { staffing: staffingFixture() })
  const jobs = await createCatalogScraper(registered).run(input)
  assert.deepEqual(jobs.map(job => job.jobId), ['11', '22'])
  assert.equal(jobs.nativeCollectionEvidence.staffingBoard.status, 'reconciled')
  assert.equal(jobs.nativeCollectionEvidence.staffingBoard.uniqueStaffingRows, 3)
  assert.equal(jobs.nativeCollectionEvidence.staffingBoard.observedAdvertisedIndiaRows, 1)
  assert.deepEqual(jobs.nativeCollectionEvidence.staffingBoard.countryCounts, { India: 1, 'United States': 1, Canada: 1 })
  assert.equal(jobs.nativeCollectionEvidence.staffingBoard.pagesRead, 4)
  assert.equal(jobs.nativeCollectionEvidence.observedRecordCount, 5)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('staffing pagination duplicates and access denials preserve the reconciled internal vacancies', async () => {
  const partial = await run(fixture(undefined, { staffing: staffingFixture({ duplicate: true }) }))
  assert.deepEqual(partial.map(job => job.jobId), ['11', '22'])
  assert.equal(partial.nativeCollectionEvidence.staffingBoard.status, 'partial')
  assert.equal(partial.nativeCollectionEvidence.staffingBoard.uniqueStaffingRows, 2)
  assert.equal(partial.nativeCollectionEvidence.staffingBoard.duplicateStaffingRows, 1)
  assert.equal(partial.nativeCollectionEvidence.staffingBoard.pagesRead, 2)
  assert.equal(readInventoryEvidence(partial).indiaFacetCount, null)

  const denied = await run(fixture(undefined, { staffing: staffingFixture({ denied: true }) }))
  assert.deepEqual(denied.map(job => job.jobId), ['11', '22'])
  assert.equal(denied.nativeCollectionEvidence.staffingBoard.status, 'unverified')
  assert.equal(denied.nativeCollectionEvidence.staffingBoard.httpStatus, 429)
  assert.equal(sourceLifecycleCleanupForbidden(denied), true)
})

test('the published staffing board can be observed when the internal WordPress API is denied', async () => {
  const jobs = await run(fixture(undefined, {
    staffing: staffingFixture({ duplicate: true }),
    change: (url, _visit, respond) => url === native + '/11' && respond('Access denied', { status: 403 }),
  }))
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.internalDirectoryReconciled, false)
  assert.equal(jobs.nativeCollectionEvidence.internalReadFailure.httpStatus, 403)
  assert.equal(jobs.nativeCollectionEvidence.staffingBoard.uniqueStaffingRows, 2)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
