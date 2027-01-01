import { createFirstPartyHTMLScraper } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {
  nativeCountryName, nativeDate, nativePostingJobs, oneNative, plainNativeHTML, requireNative,
} from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { SHIPCO_IT_CATALOG } from './catalog.js'

const { source, companyName, homepageUrl, companyCareerPage, jobsBoardUrl } = SHIPCO_IT_CATALOG
const origin = new URL(companyCareerPage).origin
const divisionId = '5589'
const indiaId = '6945'
const postingPath = /^\/en\/postings\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/
const label = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const numericId = value => typeof value === 'string' && /^\d+$/.test(value)
const contentKey = value => typeof value === 'string' ? plainNativeHTML(value).replace(/\s+/g, '') : ''

function verifyCompany(html) {
  const page = readNativeDocument(html)
  requireNative(page.nodes(n => n.tag === 'meta' && n.attrs.property === 'og:site_name' && n.attrs.content === 'Shipco-IT').length === 1,
    'Shipco IT corporate identity changed')
  requireNative(page.nodes(n => n.tag === 'a' && n.attrs.href === companyCareerPage && page.text(n) === 'Careers').length > 0,
    'Shipco IT no longer declares the configured careers board')
}

function verifyCareersBoard(html) {
  const page = readNativeDocument(html)
  requireNative(page.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical' && n.attrs.href === companyCareerPage).length === 1
    && page.nodes(n => n.tag === 'h1' && page.text(n) === 'Careers at Shipco IT').length === 1, 'Shipco IT careers identity changed')
  const script = oneNative(page.nodes(n => n.tag === 'script' && n.attrs.type === 'application/json' && !n.attrs.src
    && n.attrs['data-component-name'] === 'External::Jobs'), 'active Shipco IT jobs component')
  const mount = script.attrs['data-dom-id']
  requireNative(mount && page.nodes(n => n.tag === 'div' && n.attrs.id === mount).length === 1, 'Shipco IT jobs component mount missing')
  const props = JSON.parse(script.raw)
  requireNative(props.url === new URL(jobsBoardUrl).pathname && props.showPagination === false && props.pageSize === null
    && Array.isArray(props.excludeFilters) && props.excludeFilters.every(f => Array.isArray(f.values) && f.values.length === 0),
  'Shipco IT public postings feed or inventory scope changed')
}

function readPosting(row) {
  const uuid = typeof row?.path === 'string' && postingPath.exec(row.path)?.[1]
  requireNative(uuid && row.url === origin + row.path && numericId(row.id) && label(row.title), 'Missing Pinpoint posting identity')
  const division = row.job?.division
  requireNative(numericId(division?.id) && label(division.name)
    && (division.id === divisionId) === (division.name === 'Shipco IT'), 'Missing or conflicting Pinpoint division')
  const isShipco = division.id === divisionId
  const country = row.job?.structure_custom_group_one
  const countryName = nativeCountryName(country?.name)
  if (isShipco) requireNative(country?.title === 'Country' && numericId(country.id) && countryName
    && (country.id === indiaId) === (countryName === 'India'), 'Missing or conflicting Shipco IT posting country')
  return { id: row.id, uuid, url: row.url, title: label(row.title), candidate: isShipco && countryName === 'India', row }
}

function readTimestamp(value, options) {
  const offset = typeof value === 'string' && /[+-]\d{2}:\d{2}$/.test(value) && value.includes('T')
  if (!offset) return nativeDate(value, options)
  const local = nativeDate(value.slice(0, -6) + 'Z', options)
  const timestamp = new Date(value)
  requireNative(Number.isFinite(timestamp.getTime()), 'Invalid Pinpoint timestamp offset')
  return { ...local, raw: value, iso: timestamp.toISOString() }
}

function readRole(html, posting, asOf) {
  const page = readNativeDocument(html)
  const { row, uuid, title, url, id } = posting
  requireNative(page.nodes(n => n.tag === 'base').length === 0, 'Unreviewed Shipco IT role base URL')
  requireNative(page.nodes(n => n.tag === 'link' && n.attrs.rel === 'canonical'
    && n.attrs.href === origin + '/postings/' + uuid).length === 1
    && page.nodes(n => n.tag === 'meta' && n.attrs.property === 'og:url' && n.attrs.content === url).length === 1
    && page.nodes(n => n.tag === 'h1' && label(page.text(n)) === title).length === 1,
  'Shipco IT listing and role identity conflict')
  requireNative(page.nodes(n => n.tag === 'a' && n.attrs.href === '/en/shipco-it#js-careers-jobs-block'
    && page.text(n) === 'View all opportunities at Shipco IT').length === 1, 'Role does not belong to the Shipco IT board')

  const schema = oneNative(page.nodes(n => n.tag === 'script' && n.attrs.type === 'application/ld+json')
    .map(n => JSON.parse(n.raw)).filter(p => p?.['@type'] === 'JobPosting'), 'Pinpoint JobPosting')
  requireNative(label(schema.title) === title && schema.identifier?.value === uuid && schema.identifier?.name === 'Pinpoint Job Posting ID'
    && schema.hiringOrganization?.name === 'Scan-Group' && schema.hiringOrganization.sameAs === 'https://www.scan-group.com',
  'Shipco IT structured role identity conflict')
  const address = schema.jobLocation?.address
  requireNative(address && nativeCountryName(address.addressCountry) === 'India' && label(row.location?.city)
    && address.addressLocality === row.location.city && address.addressRegion === row.location.province
    && label(address.postalCode) === label(row.location.postal_code), 'Shipco IT role worksite conflict')

  const description = contentKey(schema.description)
  const sections = [row.description, row.key_responsibilities, row.skills_knowledge_expertise].map(contentKey)
  const benefits = contentKey(row.benefits)
  requireNative(description.length >= 100 && sections.every(section => section && description.includes(section))
    && (!benefits || description.includes(benefits)), 'Incomplete or conflicting Shipco IT description')

  const posted = readTimestamp(schema.datePosted, { required: true })
  const detailDeadline = readTimestamp(schema.validThrough)
  const listingDeadline = readTimestamp(row.deadline_at)
  requireNative(!detailDeadline.iso || !listingDeadline.iso || detailDeadline.iso === listingDeadline.iso,
    'Shipco IT listing and role deadlines conflict')
  const closing = detailDeadline.iso ? detailDeadline : listingDeadline
  const stillOpen = !closing.iso || (closing.exact
    ? Date.parse(closing.iso) > asOf
    : closing.iso.slice(0, 10) >= new Date(asOf).toISOString().slice(0, 10))
  requireNative(Date.parse(posted.iso) <= asOf && stillOpen, 'Shipco IT role publication or expiry invalid')

  const applyPath = row.path + '/applications/new'
  const applyLinks = page.nodes(n => n.tag === 'a' && page.text(n) === 'Apply Now')
  requireNative(applyLinks.length > 0 && applyLinks.every(n => n.attrs.href === applyPath), 'Missing or conflicting Shipco IT application link')
  return {
    id, title, sourceURL: url, sourceRequisitionID: row.job.requisition_id || null,
    nativeListingRecord: row, nativeJobPosting: schema, nativeHiringOrganization: schema.hiringOrganization,
    nativeCountryAddresses: [{ raw: address, country: 'India', nativeCountryRaw: address.addressCountry }],
    nativePostedDate: posted, nativeValidThrough: closing, nativeSchemaDescription: schema.description,
    nativeApplicationURL: origin + applyPath, nativeDirectApplyFlag: schema.directApply ?? null, applicationsVisited: false,
  }
}

export function runShipcoItBoard(options = {}) {
  const { now = () => new Date().toISOString() } = options
  const asOf = Date.parse(typeof now === 'function' ? now() : now)
  requireNative(Number.isFinite(asOf), 'Invalid Shipco IT observation time')
  const allowed = new Set([homepageUrl, companyCareerPage, jobsBoardUrl])
  const handoffs = [{ url: homepageUrl, verify: verifyCompany }, { url: companyCareerPage, verify: verifyCareersBoard }]
  const expectedContentType = url => url === jobsBoardUrl ? 'application/json' : 'text/html'
  const config = {
    source, companyName, boardURL: jobsBoardUrl, handoffs, closingHandoffs: handoffs, expectedContentType,
    validateURL: url => requireNative(allowed.has(url), 'Unexpected Shipco IT public read URL'),
    sameReadIdentity: (a, b) => a === b,
    detailConcurrency: 3, recheckAllListingPages: true, allowPartialOnClosingFailure: true, compactResponseReferences: true,
    parseListing(body) {
      const payload = JSON.parse(body)
      requireNative(payload && Object.keys(payload).length === 1 && Array.isArray(payload.data) && payload.data.length <= 1000,
        'Unsupported Pinpoint postings response or pagination')
      const records = [], errors = []
      for (const row of payload.data) {
        try {
          const record = readPosting(row)
          if (record.candidate) allowed.add(record.url)
          records.push(record)
        } catch (error) {
          errors.push({ message: error.message, rawCandidate: row })
        }
      }
      return { pageNumber: 1, lastPage: 1, reportedTotal: payload.data.length, observedRows: payload.data.length,
        records, errors, nextURL: null, terminationKnown: true }
    },
    pageFingerprint: page => JSON.stringify([page.observedRows, page.errors.length, page.records
      .map(({ id, url, row, candidate }) => [id, url, row.job.division, row.job.structure_custom_group_one, candidate ? row : null])
      .sort((a, b) => a[0].localeCompare(b[0]))]),
    candidateForIndia: posting => posting.candidate,
    parseDetail: (html, posting) => readRole(html, posting, asOf),
    isCompleteIndiaScope: result => result.jobs.length > 0 && result.exclusions.length === 0,
    projectJobs: result => nativePostingJobs(result, config).map(job => ({
      ...job, requisitionId: job.nativeFacts.sourceRequisitionID,
      jobDescription: job.nativeSchemaDescription, sourceDescription: job.nativeSchemaDescription,
      postingDate: job.nativeFacts.nativePostedDate.iso, postedAt: job.nativeFacts.nativePostedDate.iso,
      closingDate: job.nativeFacts.nativeValidThrough.iso,
      state: job.nativeCountryAddresses[0].raw.addressRegion,
      department: job.nativeFacts.nativeListingRecord.job.department?.name ?? null,
      employmentType: job.nativeFacts.nativeListingRecord.employment_type_text ?? null,
      workArrangement: job.nativeFacts.nativeListingRecord.workplace_type_text ?? null,
    })),
  }
  const scraper = createFirstPartyHTMLScraper(config)
  if (!options.fetchText || options.transport) return scraper.run(options)
  return scraper.run({ ...options, transport: async (url, request) => ({
    url, status: 200, headers: { 'content-type': expectedContentType(url) },
    body: Buffer.from(await options.fetchText(url, request)), bodyComplete: true,
  }) })
}
