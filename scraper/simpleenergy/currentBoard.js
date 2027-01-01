import { isDeepStrictEqual } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { countryName, postingDate, readJobPosting } from '../../scraper-support/native-sources/jobPostingData.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const SOURCE = 'simpleenergy'
export const COMPANY = 'Simple Energy'
export const HOMEPAGE_URL = 'https://www.simpleenergy.in/'
const employer = 'Simple Energy Private Limited'
const slug = 'simple-energy-private-limited'
const companyId = 5705
const companyUuid = '4FDD8A6CE4'
const domain = 'simpleenergy.in'
const boardOrigin = 'https://jobs.pyjamahr.com'
const apiOrigin = 'https://api.pyjamahr.com'
export const BOARD_URL = `${boardOrigin}/${slug}`
const listing = `${apiOrigin}/api/career/jobs/?company_slug=${slug}`
const pageLimit = 12
const roleLimit = 55
const pageURL = page => `${listing}&page=${page}`
const roleURL = role => `${BOARD_URL}/${role.slug}`
const applyURL = role => `${roleURL(role)}/apply`
const safeSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const boardProgram = /^\/_next\/static\/chunks\/pages\/%5Bcompany%5D-[0-9a-f]+\.js$/
const apiProgram = /^\/_next\/static\/chunks\/pages\/_app-[0-9a-f]+\.js$/
const roleProgram = /^\/_next\/static\/chunks\/pages\/%5Bcompany%5D\/%5BjobId%5D-[0-9a-f]+\.js$/
const applyProgram = /^\/_next\/static\/chunks\/3923-[0-9a-f]+\.js$/
const identityParts = ['no 2 2', 'north gate phase 2', 'venkatala', 'yelahanka', 'bengaluru', '560064']

function check(condition, message) {
  if (!condition) throw firstPartyFailure(SOURCE, message, {
    failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function json(value) {
  try { return JSON.parse(value) } catch { check(false, 'The public board returned malformed native JSON.') }
}

function addressMatches(value) {
  const words = String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  return identityParts.every(part => words.includes(part))
}

function verifyHomepage(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const footer = doc.nodes(node => node.tag === 'footer').map(node => doc.text(node))
  check(isDeepStrictEqual(activeHead(html).titles, [COMPANY]) && canonical.length === 1 &&
    ['https://www.simpleenergy.in', HOMEPAGE_URL].includes(canonical[0].attrs.href) &&
    footer.some(text => text.includes('U29309KA2019PTC127859') && addressMatches(text)),
  'The corporate publisher name or registered address changed.')
}

function verifyPublisher(doc, url, role, application = false) {
  const data = doc.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__' &&
    node.attrs.type === 'application/json' && !node.attrs.src)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  check(data.length === 1 && (application && !canonical.length ||
    canonical.length === 1 && canonical[0].attrs.href === url),
    'The public board or role identity is unavailable.')
  const next = json(data[0].raw), props = next?.props?.pageProps, tenant = props?.companyDetails
  const page = role ? `/[company]/[jobId]${application ? '/apply' : ''}` : '/[company]'
  check(next?.page === page && next?.query?.company === slug &&
    (!role || next.query.jobId === role.slug) && props?.companySlug === slug && tenant?.slug === slug &&
    tenant.id === companyId && tenant.uuid === companyUuid && tenant.name === employer && tenant.url === HOMEPAGE_URL &&
    addressMatches(tenant.address?.address_line_1), 'The PyjamaHR tenant no longer matches Simple Energy.')
  return props
}

function declaredProgram(doc, pattern) {
  const scripts = doc.nodes(node => node.tag === 'script' && pattern.test(node.attrs.src ?? ''))
  check(scripts.length === 1, 'A public recruiting program declaration changed.')
  return new URL(scripts[0].attrs.src, BOARD_URL).href
}

function learnedURL(value, kind) {
  const url = new URL(value)
  if (kind === 'json') {
    const page = Number(url.searchParams.get('page'))
    return Number.isSafeInteger(page) && page >= 1 && page <= pageLimit && value === pageURL(page)
  }
  if (url.origin !== boardOrigin || url.search || url.hash) return false
  if (kind === 'javascript') return [boardProgram, apiProgram, roleProgram, applyProgram].some(pattern => pattern.test(url.pathname))
  if (kind !== 'html' || !value.startsWith(`${BOARD_URL}/`)) return false
  const rolePath = value.slice(BOARD_URL.length + 1).replace(/\/apply$/, '')
  return safeSlug.test(rolePath)
}

function readListingRow(row) {
  check(Number.isSafeInteger(row?.id) && row.id > 0 && typeof row.slug === 'string' && safeSlug.test(row.slug) &&
    typeof row.title === 'string' && row.title.trim() && row.published_internally === false,
  'A public vacancy row has an unqualified identity or publishing status.')
  return { id: row.id, slug: row.slug, title: row.title, nativeCountry: row.country, location: row.location,
    otherLocations: row.other_locations, country: countryName(row.country) }
}

async function readRoster(reader) {
  const rows = []
  let total
  for (let page = 1; page <= pageLimit; page++) {
    const url = pageURL(page)
    reader.allow(url, 'json')
    const data = json((await reader.read(url)).body)
    total ??= data?.count
    const previous = page === 1 ? [null] : page === 2 ? [listing, pageURL(1)] : [pageURL(page - 1)]
    check(Number.isSafeInteger(total) && total >= 0 && total <= roleLimit && data?.count === total &&
      previous.includes(data.previous) && Array.isArray(data.results) && (data.results.length || total === 0),
    'The public listing count or pagination changed.')
    rows.push(...data.results.map(readListingRow))
    check(rows.length <= total, 'The paginated vacancy records exceeded the reported count.')
    if (data.next === null) {
      check(rows.length === total && new Set(rows.map(row => row.id)).size === total &&
        new Set(rows.map(row => row.slug)).size === total, 'The public roster count, job IDs or role URLs did not reconcile.')
      return rows
    }
    check(data.next === pageURL(page + 1) && rows.length < total, 'The board supplied an unqualified next page.')
  }
  check(false, 'The configured public board exceeded the page limit.')
}

function indiaLocations(row) {
  const isIndia = value => typeof value === 'string' && /(?:^|,\s*)India$/i.test(value.trim())
  if (!isIndia(row.location) || !Array.isArray(row.otherLocations) || !row.otherLocations.every(isIndia)) return null
  return [...new Set([row.location, ...row.otherLocations])]
}

function timestamp(value) {
  if (!postingDate(value) || !value.includes('T') || Number(value.slice(11, 13)) > 23) return null
  const day = value.slice(0, 10), calendar = new Date(`${day}T00:00:00Z`)
  if (!Number.isFinite(+calendar) || calendar.toISOString().slice(0, 10) !== day) return null
  return Date.parse(value)
}

function readRole(html, row, locations, now) {
  const { document, candidate, errors } = readJobPosting(html)
  const url = roleURL(row), { jobDetails: job } = verifyPublisher(document, url, row)
  const schema = candidate?.model
  check(!errors.length && candidate?.syntax?.validJSON && job?.id === row.id && job.title === row.title &&
    typeof job.uuid === 'string' && /^[0-9A-F]{10}$/.test(job.uuid) &&
    job.published_internally === false && job.email_domain === domain && schema?.identifier?.value === row.id &&
    schema.title === row.title && schema.hiringOrganization?.name === employer &&
    schema.hiringOrganization.sameAs === HOMEPAGE_URL, 'The native role ID, title or employer disagrees with the public listing.')
  const places = [schema.jobLocation].flat().map(place => place?.address)
  check(job.country === row.nativeCountry && job.location === row.location &&
    isDeepStrictEqual(job.other_locations, row.otherLocations) &&
    places[0]?.addressLocality === row.location && places.every(address =>
      countryName(address?.addressCountry) === 'India' && locations.includes(address.addressLocality)),
  'The public job worksite does not match the listing.')
  const description = extractActiveDescription(job.description)
  const posted = timestamp(schema.datePosted), closes = timestamp(schema.validThrough)
  check(description && schema.description === job.description && posted !== null && closes !== null &&
    schema.datePosted === job.created_at && schema.validThrough === job.valid_through && posted <= now && closes > now,
  'The native posting is expired or its description and dates did not reconcile.')
  const apply = document.nodes(node => node.tag === 'a' && document.text(node) === 'Apply' &&
    URL.canParse(node.attrs.href ?? '', url)).map(node => new URL(node.attrs.href, url)).filter(target => (
    [applyURL(row), `${applyURL(row)}/`].includes(target.href) ||
    target.origin === boardOrigin && target.pathname === '/careers' && !target.username && !target.password &&
    target.searchParams.get('company') === employer && target.searchParams.get('job_id') === String(row.id) &&
    target.searchParams.get('apply_now') === 'true'))
  check(apply.length === 1, 'The public role no longer declares its own Apply action.')

  return { description, postingDate: schema.datePosted, closingDate: schema.validThrough,
    department: job.department_name ?? null, employmentType: schema.employmentType ?? null,
    nativeWorkplaceType: job.workplace_type ?? null, uuid: job.uuid,
    programs: [declaredProgram(document, roleProgram), declaredProgram(document, applyProgram)] }
}

function verifyApplication(html, row, detail) {
  const doc = readNativeDocument(html)
  const props = verifyPublisher(doc, applyURL(row), row, true), job = props.jobDetails
  const forms = doc.nodes(node => node.tag === 'form')
  check(job?.id === row.id && job.uuid === detail.uuid && job.title === row.title && job.country === row.nativeCountry &&
    job.published_internally === false && job.valid_through === detail.closingDate && forms.length === 1 &&
    doc.nodes(node => node.tag === 'input' && node.attrs.type !== 'hidden', forms[0]).length > 0 &&
    Array.isArray(props.applicationFormFields) && props.applicationFormFields.length > 0 &&
    Array.isArray(props.jobApplicationFormFields), 'The public application form is missing or belongs to a different role.')
}

async function readPrograms(reader, programs) {
  for (const program of programs) reader.allow(program, 'javascript')
  return [(await reader.read(programs[0])).body, (await reader.read(programs[1])).body]
}

export async function runCurrentBoard(options = {}) {
  const maxJobs = options.maxJobs ?? Infinity
  check(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'The output limit is invalid.')
  const reader = createCurrentNativeReader(options, { source: SOURCE, learnedURL, requestLimit: 252,
    admitted: [[HOMEPAGE_URL, 'html'], [BOARD_URL, 'html']] })
  try {
    async function snapshot(verifyPrograms = false) {
      verifyHomepage((await reader.read(HOMEPAGE_URL)).body)
      const board = readNativeDocument((await reader.read(BOARD_URL)).body)
      verifyPublisher(board, BOARD_URL)
      const programs = [declaredProgram(board, boardProgram), declaredProgram(board, apiProgram)]
      if (verifyPrograms) {
        const [publicList, apiClient] = await readPrograms(reader, programs)
        check(publicList.includes('.append("company_slug",') && publicList.includes('.append("page",') &&
          publicList.includes('.get("/api/career/jobs/?".concat(') && apiClient.includes(`baseURL:"${apiOrigin}"`),
        'The employer board no longer declares the configured native listing.')
      }
      return { programs, rows: await readRoster(reader) }
    }

    const opening = await snapshot(true), holds = [], candidates = []
    const now = () => +new Date(typeof options.now === 'function' ? options.now() : options.now ?? Date.now())
    let verifiedRolePrograms

    async function detail(row, locations) {
      try {
        const url = roleURL(row), application = applyURL(row)
        reader.allow(url, 'html')
        const native = await reader.read(url)
        const facts = readRole(native.body, row, locations, now())
        if (!verifiedRolePrograms) {
          const [roleClient, cardClient] = await readPrograms(reader, facts.programs)
          // The detail client activates the current card. That card appends /apply/ to the role URL.
          check(roleClient.includes('isNewJobDetailsPage:!0') && cardClient.includes('=e.isNewJobDetailsPage,') &&
            cardClient.includes('t.pathname.replace(/\\/$/,""),"/apply/"') && cardClient.includes('href:ge,'),
          'The role client no longer declares its own public application route.')
          verifiedRolePrograms = facts.programs
        }
        check(isDeepStrictEqual(verifiedRolePrograms, facts.programs), 'The public role client changed during collection.')
        reader.allow(application, 'html')
        verifyApplication((await reader.read(application)).body, row, facts)
        check(Date.parse(facts.closingDate) > now(), 'The native posting expired during collection.')
        return facts
      } catch (error) {
        reader.check()
        if (error.failureKind !== 'coverage_gap' && ![404, 410].includes(error.httpStatus)) throw error
        holds.push({ id: row.id, reason: error.message })
        return null
      }
    }

    for (const row of opening.rows) {
      if (row.country && row.country !== 'India') continue
      const locations = row.country === 'India' && indiaLocations(row)
      if (!locations) {
        holds.push({ id: row.id, reason: 'unverified-worksite' })
        continue
      }
      const initial = await detail(row, locations)
      if (initial) candidates.push({ row, locations, initial })
    }
    const closing = await snapshot()
    check(isDeepStrictEqual(opening, closing),
      'The public board program or full roster changed during collection.')

    const eligible = []
    for (const { row, locations, initial } of candidates) {
      const latest = await detail(row, locations)
      if (!latest) continue
      if (!isDeepStrictEqual(initial, latest)) {
        holds.push({ id: row.id, reason: 'role-details-changed' })
        continue
      }
      const url = roleURL(row), parts = locations.length === 1 ? row.location.split(',').map(part => part.trim()) : []
      eligible.push({ source: SOURCE, company: COMPANY, companyDomain: domain, companyCareerPage: BOARD_URL,
        atsPlatform: 'pyjamahr', title: row.title, jobId: String(row.id), requisitionId: null, country: 'India',
        city: parts.length === 3 ? parts[0] : null, state: parts.length === 3 ? parts[1] : null, location: row.location,
        locations, sourceUrl: url, link: url, applyUrl: applyURL(row),
        department: latest.department, employmentType: latest.employmentType, nativeWorkplaceType: latest.nativeWorkplaceType,
        jobDescription: latest.description, sourceDescription: latest.description, sourceClosingDateIsExact: true,
        postingDate: latest.postingDate, closingDate: latest.closingDate,
        sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
    }
    const observedAt = new Date(now()).toISOString(), jobs = eligible.slice(0, maxJobs)
    const complete = !holds.length && jobs.length === eligible.length
    for (const job of jobs) Object.assign(job, { sourceListingComplete: complete, scrapedAt: observedAt })
    const reads = reader.stats().requests
    const audit = { source: SOURCE, configuredPublicCount: opening.rows.length, verifiedIndiaCount: eligible.length, holds, reads,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit })
    if (options.onAudit) await options.onAudit(structuredClone(audit))
    reader.check()
    return attachInventoryEvidence(jobs, {
      status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
      surface: BOARD_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
      pagesFetched: reads, reportedTotal: complete && (jobs.length || !opening.rows.length) ? opening.rows.length : null,
      indiaFacetCount: complete ? jobs.length : null, verifiedAt: observedAt,
      reason: complete ? 'The publisher, paginated public board and India roles reconciled.'
        : 'The public board has unresolved or capped results.',
    })
  } finally {
    reader.close()
  }
}
