import { document, norm } from '../../scraper-support/shared/rmkNativePairHtml.js'
import {
  hasClass, nativeCountryName, nativeDate, nativeLocationCountryName, oneNative, plainNativeHTML, requireNative,
} from '../../scraper-support/shared/nativeJobPosting.js'

export const SOURCE = 'barracudanetworks'
export const COMPANY = 'Barracuda Networks'
export const CORPORATE = 'https://www.barracuda.com/company/careers'
export const ORIGIN = 'https://jobs.jobvite.com'
export const BOARD = ORIGIN + '/barracuda-networks-inc/jobs'
export const TENANT = 'qTN9Vfwu'

const ensure = (condition, message) => requireNative(condition, 'Barracuda: ' + message)
const idPattern = /^[A-Za-z0-9]{6,32}$/
const roleURL = id => ORIGIN + '/barracuda-networks-inc/job/' + id
const isRoleLink = node => node.tag === 'a' && /^\/barracuda-networks-inc\/job\/[A-Za-z0-9]+$/.test(node.attrs.href ?? '')
const key = value => norm(value).toLowerCase()
const contentKey = html => plainNativeHTML(html).replace(/\s+/g, '')
const object = value => value && typeof value === 'object' && !Array.isArray(value)
const single = (doc, predicate, label) => oneNative(doc.nodes(predicate), 'Barracuda ' + label)

function verifyTenant(doc) {
  ensure(doc.text(single(doc, node => node.tag === 'h1', 'native board heading')) === 'Barracuda Networks Inc. Careers',
    'Native brand heading changed')
  const values = doc.nodes(node => node.tag === 'script' && !node.attrs.src
    && ['', 'text/javascript', 'application/javascript'].includes(node.attrs.type || ''))
    .flatMap(node => [...node.raw.matchAll(/\bcompanyEId\s*:\s*['"]([^'"]+)['"]/g)].map(match => match[1]))
  ensure(values.length > 0 && values.every(value => value === TENANT), 'Native tenant identity changed')
}

const writtenCountry = value => nativeLocationCountryName(value)
  || nativeCountryName(String(value ?? '').match(/^Remote\s*[-–]\s*(.+)$/i)?.[1])

function agreesWithWrittenLocation(label, address) {
  const country = writtenCountry(label)
  if (!country || country === address.country) return true
  const parts = label.split(',').map(part => part.trim()).filter(Boolean)
  return parts.length > 1 && key(parts[0]) === key(address.raw.addressLocality)
    && key(parts.at(-1)) === key(address.raw.addressRegion)
}

const requiresDetail = row => {
  const country = nativeCountryName(row.nativeCorporateSummary.country)
  return !country || country === 'India' || row.nativeLocationCount > 1
    || /^(?:remote|anywhere|global|international|multiple locations)$/i.test(row.nativeBoardLocation)
    || [row.nativeBoardLocation, row.nativeCorporateSummary.location].map(writtenCountry).some(label => label && label !== country)
}

function readCorporateRows(raw) {
  const payload = JSON.parse(raw)
  ensure(object(payload) && Array.isArray(payload.jobs) && payload.jobs.length <= 1000
    && Array.isArray(payload.locations) && Array.isArray(payload.categories) && !payload.error && payload.success !== false,
  'Native corporate feed missing or failed')
  const rows = new Map()
  for (const role of payload.jobs) {
    ensure(object(role) && idPattern.test(role.eId ?? '') && !rows.has(role.eId) && typeof role.title === 'string'
      && norm(role.title) && typeof role.location === 'string' && role.location.trim()
      && role.postingType === 'External' && Array.isArray(role.customField), 'Malformed/duplicate public corporate role')
    ensure(role.detailLink === 'https://app.jobvite.com/CompanyJobs/Job.aspx?j=' + role.eId
      && role.applyLink === 'https://app.jobvite.com/CompanyJobs/Careers.aspx?k=Apply&j=' + role.eId + '&c=' + TENANT,
    'Corporate native role/tenant identity conflict')
    const fields = name => role.customField.filter(field => field.key === name).map(field => field.value)
    const countries = fields('Country/Territory')
    const designations = fields('Work Designation')
    ensure(countries.length <= 1 && designations.length <= 1, 'Ambiguous native country/work designation')
    rows.set(role.eId, {
      id: role.eId, title: norm(role.title), location: role.location, category: role.category,
      postingType: role.postingType, lastUpdatedDate: role.lastUpdatedDate, detailLink: role.detailLink,
      applyLink: role.applyLink, country: countries[0] ?? null, workDesignation: designations[0] ?? null,
    })
  }
  return rows
}

export function createSourceConfig({ now = () => new Date().toISOString() } = {}) {
  const current = Date.parse(now())
  ensure(Number.isFinite(current), 'Invalid observation clock')
  const allowedDetails = new Set()
  let endpoint, feed
  const companyFeed = {
    get url() { return endpoint },
    verify(raw) { feed = readCorporateRows(raw) },
  }

  return {
    source: SOURCE, companyName: COMPANY, boardURL: BOARD,
    sameReadIdentity: (left, right) => left === right,
    expectedContentType: url => url === endpoint ? 'application/json' : 'text/html',
    validateURL(url) {
      ensure([CORPORATE, BOARD, endpoint].filter(Boolean).includes(url) || allowedDetails.has(url),
        'Unqualified public listing/detail read')
    },
    handoffs: [{
      url: CORPORATE,
      verify(html) {
        const doc = document(html)
        ensure(doc.text(single(doc, node => node.tag === 'h1', 'corporate careers heading')) === 'Your Barracuda career starts here',
          'Current corporate brand changed')
        const container = single(doc, node => node.attrs['data-cmp-hook-careers-room'] === 'cardsContainerFeatured'
          && node.attrs['data-panel-endpoint'], 'advertised public jobs feed')
        const path = container.attrs['data-panel-endpoint']
        ensure(path.startsWith('/content/barracuda-corp/us/en/company/careers/') && path.endsWith('.careers.json')
          && !/[?#]/.test(path) && !path.includes('..'), 'Public feed path changed scope')
        endpoint = new URL(path, CORPORATE).href
        ensure(new URL(endpoint).origin === new URL(CORPORATE).origin, 'Foreign corporate jobs feed')
      },
    }, companyFeed],
    closingHandoffs: [companyFeed],

    parseListing(html, url) {
      ensure(url === BOARD && feed instanceof Map, 'Missing public corporate feed binding')
      const doc = document(html)
      verifyTenant(doc)
      ensure(!doc.nodes(node => node.tag === 'base').length, 'Unreviewed native base URL')
      ensure(!doc.nodes(node => node.tag === 'a'
        && (/\b(?:next|prev)\b/i.test(node.attrs.rel ?? '') || /[?&]page=|\/page\//i.test(node.attrs.href ?? ''))).length,
      'Unreviewed native pagination')
      const links = doc.nodes(isRoleLink)
      const rows = doc.nodes(node => node.tag === 'tr' && doc.nodes(isRoleLink, node).length > 0)
      const seen = new Set()
      const records = rows.map(row => {
        const anchor = oneNative(doc.nodes(isRoleLink, row), 'Barracuda visible role')
        const id = anchor.attrs.href.split('/').at(-1)
        const summary = feed.get(id)
        ensure(idPattern.test(id) && !seen.has(id) && summary && norm(doc.text(anchor)) === summary.title,
          'Native/corporate public role identity conflict')
        const location = doc.text(oneNative(doc.nodes(node => node.tag === 'td' && hasClass(node, 'jv-job-list-location'), row),
          'Barracuda visible roster location'))
        const grouped = /^(\d+)\s+locations?$/i.exec(location)
        const nativeLocationCount = grouped ? Number(grouped[1]) : 1
        ensure(location && Number.isSafeInteger(nativeLocationCount) && nativeLocationCount > 0,
          'Native roster location missing')
        seen.add(id)
        const role = roleURL(id)
        allowedDetails.add(role)
        return {
          id, title: summary.title, url: role, locations: [summary.location], nativeCorporateSummary: summary,
          nativeBoardLocation: location, nativeLocationCount,
        }
      })
      ensure(links.length === records.length && seen.size === feed.size, 'Corporate/native role sets do not reconcile')
      return { pageNumber: 1, lastPage: 1, reportedTotal: null, observedRows: records.length, records,
        nextURL: null, terminationKnown: true }
    },
    pageFingerprint: page => JSON.stringify(page.records.map(row => [
      row.id, row.title, row.url, row.nativeBoardLocation, row.nativeLocationCount, row.nativeCorporateSummary.location,
      row.nativeCorporateSummary.country, row.nativeCorporateSummary.workDesignation,
    ])),
    candidateForIndia: requiresDetail,
    isCompleteIndiaScope: result => result.exclusions.every(role => role.exclusionReason === 'native-role-addresses-outside-india'),

    parseDetail(html, row) {
      const doc = document(html)
      verifyTenant(doc)
      ensure(!doc.nodes(node => node.tag === 'base').length, 'Unreviewed role base URL')
      const schemas = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
        .map(node => JSON.parse(node.raw))
      const posting = oneNative(schemas.filter(item => item['@type'] === 'JobPosting'), 'native JobPosting')
      ensure(posting.identifier === row.id && posting.title === row.title, 'Native structured role identity conflict')
      const employer = typeof posting.hiringOrganization === 'string' ? posting.hiringOrganization : posting.hiringOrganization?.name
      ensure(employer === 'Barracuda Networks Inc.', 'Native employer mismatch')
      ensure(doc.nodes(node => node.tag === 'h2' && doc.text(node) === row.title).length === 1, 'Visible/native title mismatch')

      const locations = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation]
      ensure(locations.length > 0 && locations.length <= 32
        && (row.nativeLocationCount === 1 || locations.length === row.nativeLocationCount),
      'Native typed job locations missing or incomplete')
      const addresses = locations.map(location => {
        const raw = location?.address
        const country = nativeCountryName(raw?.addressCountry)
        ensure(object(raw) && country, 'Native country unavailable')
        return { raw, country, nativeCountryRaw: raw.addressCountry }
      })
      const corporateCountry = nativeCountryName(row.nativeCorporateSummary.country)
      const labels = [row.nativeCorporateSummary.location, row.nativeBoardLocation]
      ensure((!corporateCountry || addresses.some(address => address.country === corporateCountry))
        && labels.every(label => addresses.some(address => agreesWithWrittenLocation(label, address))), 'Corporate/native country conflict')
      const indiaAddresses = addresses.filter(address => address.country === 'India')
      if (!indiaAddresses.length) return {
        id: row.id, title: row.title, excluded: true, exclusionReason: 'native-role-addresses-outside-india',
        nativeCountryAddresses: addresses, nativeListingRecord: row,
      }

      const description = single(doc, node => hasClass(node, 'jv-job-detail-description'), 'complete role description')
      const visible = doc.inner(description)
      ensure(typeof posting.description === 'string' && plainNativeHTML(posting.description).length >= 180
        && doc.text(description).length >= 180 && contentKey(visible) === contentKey(posting.description),
      'Missing/mismatched full native description')
      ensure(!/\b(?:this (?:job|position) is no longer (?:available|active)|position has been filled)\b/i.test(doc.text(description)),
        'Native role visibly closed')
      const posted = nativeDate(posting.datePosted, { required: true })
      const closing = nativeDate(posting.validThrough)
      ensure(Date.parse(posted.iso) <= current && (!closing.iso || closing.iso >= posted.iso), 'Native publication/expiry invalid or future')
      if (row.nativeLocationCount === 1 && indiaAddresses.length === 1) {
        const primary = indiaAddresses[0].raw
        ensure(typeof primary.addressLocality === 'string'
          && key(primary.addressLocality) === key(row.nativeCorporateSummary.location.split(',')[0]), 'Corporate/native locality conflict')
        ensure(doc.text(single(doc, node => hasClass(node, 'jv-job-detail-meta'), 'visible role location')).includes(norm(primary.addressLocality)),
          'Visible native locality missing')
      }
      const apps = [...new Set(doc.nodes(node => node.tag === 'a' && hasClass(node, 'jv-button-apply'))
        .map(node => new URL(node.attrs.href, row.url).href))]
      ensure(apps.length === 1 && apps[0] === row.url + '/apply', 'Native application/public role identity conflict')
      const reqs = [...new Set([...doc.text(description).slice(0, 250).matchAll(/\bJob\s*ID\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9-]{1,63})\b/gi)].map(match => match[1]))]
      ensure(reqs.length <= 1, 'Conflicting native requisition labels')
      return {
        id: row.id, title: row.title, sourceURL: row.url, nativeListingRecord: row, nativeJobPosting: posting,
        nativeJobPostingIdentifier: posting.identifier, nativeHiringOrganization: { name: employer, nativeRaw: posting.hiringOrganization },
        nativeCountryAddresses: indiaAddresses, nativeAdvertisedCountryAddresses: addresses,
        nativeVisibleLocationTexts: [row.nativeBoardLocation], nativeSchemaDescription: posting.description,
        nativeVisibleDescriptionHTML: visible, nativePostedDate: posted, nativeValidThrough: closing,
        nativeApplicationURL: apps[0], sourceRequisitionID: reqs[0] ?? null, nativeCorporateSummary: row.nativeCorporateSummary,
        applicationsVisited: false, firstEverPublication: null, legalEmployer: null, sourceScopeComplete: false,
      }
    },
  }
}
