import { parse } from 'acorn'
import { createFirstPartyHTMLScraper } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { nativeCountryName, nativeDate, nativeLocationCountryName, oneNative, requireNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

export const CAREERS = 'https://www.openprisetech.com/careers'
export const BOARD = 'https://openprise.applytojob.com/apply'
export const WIDGET = 'https://app.jazz.co/widgets/basic/create/openprise'
const COMPANY = 'Openprise'
const boardOrigin = new URL(BOARD).origin
const rolePath = /^\/apply\/([A-Za-z0-9]{10})\/[A-Za-z0-9-]+$/
const label = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
const assert = (condition, detail) => requireNative(condition, 'Openprise: ' + detail)
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)

function readRoleURL(value, widget = false) {
  const url = new URL(value, BOARD)
  const parts = rolePath.exec(url.pathname)
  assert(url.origin === boardOrigin && parts && !url.username && !url.password && !url.hash, 'unreviewed public posting URL')
  assert(widget ? url.searchParams.size === 1 && url.searchParams.get('source') === 'Our Career Page Widget' : !url.search,
    'unreviewed posting query')
  url.search = ''
  return { id: parts[1], url: url.href }
}

function readWidget(html) {
  const urls = new Set()
  function inspect(node) {
    const fragment = node.type === 'TemplateElement' ? node.value.cooked : node.type === 'Literal' ? node.value : null
    if (typeof fragment === 'string' && fragment.includes('resumator-job-link')) {
      const doc = readNativeDocument(fragment)
      for (const link of doc.nodes(el => el.tag === 'a' && doc.hasClass(el, 'resumator-job-link'))) {
        urls.add(readRoleURL(link.attrs.href, true).url)
      }
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.filter(value => value?.type).forEach(inspect)
      else if (child?.type) inspect(child)
    }
  }
  inspect(parse(html, { ecmaVersion: 'latest' }))
  return [...urls].sort()
}

function companyDocument(html) {
  const doc = readNativeDocument(html, { sourceRanges: true })
  const brands = doc.nodes(node => node.tag === 'h1' && doc.hasClass(node, 'brand-text'))
  assert(brands.length === 1 && doc.text(brands[0]) === COMPANY, 'public board employer identity changed')
  return doc
}

function countryFromPosting(posting, row, worksiteText) {
  const address = posting.jobLocation?.address
  assert(posting.jobLocation?.['@type'] === 'Place' && address?.['@type'] === 'PostalAddress'
    && label(address.addressLocality) && label(address.addressRegion), 'native worksite incomplete')
  const names = row.locations[0].split(',').map(label)
  const typedCountry = address.addressCountry && nativeCountryName(typeof address.addressCountry === 'string'
    ? address.addressCountry : address.addressCountry.name)

  if (names.length === 1 && names[0] === 'remote') {
    const scope = posting.applicantLocationRequirements
    const country = nativeCountryName(scope?.name)
    assert(posting.jobLocationType === 'TELECOMMUTE' && scope?.['@type'] === 'Country' && country
      && (!address.addressCountry || typedCountry === country), 'remote role lacks corroborated country eligibility')
    return { country, address, location: 'Remote, ' + country, city: null, remoteStatus: 'Remote' }
  }

  assert(names[0] === label(address.addressLocality) && names[1] === label(address.addressRegion), 'listing and native worksite disagree')
  const country = nativeLocationCountryName(row.locations[0])
    || (names.length === 2 && names[0] === 'san mateo' && names[1] === 'ca' && /^944\d{2}$/.test(address.postalCode) ? 'United States' : null)
  assert(country && (!address.addressCountry || typedCountry === country), 'listing and native worksite country unresolved')
  const remote = country === 'India' && /\bLocation:\s*Remote \(India\)/i.test(worksiteText)
  return { country, address, location: row.locations[0], city: address.addressLocality, remoteStatus: remote ? 'Remote' : null }
}

function parseDetail(html, row, now) {
  const doc = companyDocument(html)
  const canonical = oneNative(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'), 'Openprise role canonical')
  assert(canonical.attrs.href === row.url, 'canonical belongs to another posting')
  const posting = oneNative(doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .map(node => JSON.parse(node.raw)).filter(node => node?.['@type'] === 'JobPosting'), 'Openprise JobPosting')
  assert(posting.url === row.url && posting.hiringOrganization?.name === COMPANY && label(posting.title) === label(row.title),
    'native employer or role identity mismatched')
  const content = oneNative(doc.nodes(node => node.tag === 'div' && node.attrs.id === 'job-description'), 'Openprise public role description')
  assert(Number.isInteger(content.sourceCloseStart), 'native role description is unclosed')
  const description = doc.text(content)
  const descriptionHTML = html.slice(content.sourceOpenEnd, content.sourceCloseStart)
  const structured = readNativeDocument(posting.description ?? '')
  assert(description.length >= 180 && label(description) === label(structured.text(structured.nodes(node => node.tag === 'root')[0]))
    && !/\b(?:this (?:job|position) is no longer available|this position has been filled)\b/i.test(description), 'native role content missing, closed or contradictory')
  const published = nativeDate(posting.datePosted, { required: true })
  const closing = nativeDate(posting.validThrough)
  assert(Date.parse(published.iso) <= now
    && (!closing.iso || Date.parse(closing.iso) >= Date.parse(published.iso)), 'native posting dates contradict role status')
  if (closing.iso && Date.parse(closing.iso) + (closing.precision === 'day' ? 86400000 : 0) <= now) {
    return { excluded: true, reason: 'native-posting-expired', publicId: row.id }
  }
  const { country, address, location, city, remoteStatus } = countryFromPosting(posting, row, description)
  if (country !== 'India') return { excluded: true, reason: 'native-worksite-outside-India', publicId: row.id, country }
  return {
    jobId: row.id, requisitionId: null, source: 'openprise', company: COMPANY, title: row.title, country,
    city, location, locations: [location], remoteStatus, employmentType: posting.employmentType ?? null,
    sourceUrl: row.url, applyUrl: row.url, link: row.url, applicationSubmitted: false,
    postingDate: published.raw, closingDate: closing.raw, sourceClosingDateIsExact: closing.exact,
    nativePublicJobCode: posting.uniqueJobCode ?? null, nativeAddress: address,
    sourceDescription: descriptionHTML, jobDescription: descriptionHTML, sourceDetailComplete: true,
    sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export function runNative(options = {}) {
  const clock = typeof options.now === 'function' ? options.now() : options.now
  const now = clock == null ? Date.now() : new Date(clock).getTime()
  assert(Number.isFinite(now), 'invalid observation clock')
  const details = new Set()
  let widgetURLs
  const handoffs = [
    { url: CAREERS, verify(html) {
      const doc = readNativeDocument(html)
      const widget = doc.nodes(node => node.tag === 'script' && node.attrs.src === WIDGET
        && (!node.attrs.type || /^(?:text|application)\/javascript$/i.test(node.attrs.type)))
      assert(widget.length === 1 && doc.nodes(node => node.tag === 'h2' && label(doc.text(node)) === 'open positions').length === 1,
        'official careers page does not publish this JazzHR widget')
    } },
    { url: WIDGET, verify(body) {
      const urls = readWidget(body)
      assert(urls.length && (!widgetURLs || same(widgetURLs, urls)), 'publisher widget roster missing or changed')
      widgetURLs = urls
    } },
  ]
  const config = {
    source: 'openprise', companyName: COMPANY, boardURL: BOARD, handoffs, closingHandoffs: handoffs,
    recheckAllListingPages: true, allowPartialOnClosingFailure: true, detailConcurrency: 3,
    expectedContentType: url => url === WIDGET ? 'text/javascript' : 'text/html',
    validateURL(url) { assert([CAREERS, WIDGET, BOARD].includes(url) || details.has(url), 'unexpected public read') },
    sameReadIdentity: (opening, closing) => opening === closing,
    parseListing(html) {
      const doc = companyDocument(html)
      assert(doc.nodes(node => node.tag === 'h2' && label(doc.text(node)) === 'current openings').length === 1, 'missing current roster heading')
      const cards = doc.nodes(node => node.tag === 'li' && doc.hasClass(node, 'list-group-item'))
      const records = cards.map(card => {
        const heading = oneNative(doc.nodes(node => node.tag === 'h3' && doc.hasClass(node, 'list-group-item-heading'), card), 'Openprise listing heading')
        const link = oneNative(doc.nodes(node => node.tag === 'a', heading), 'Openprise role link')
        const locationList = oneNative(doc.nodes(node => node.tag === 'ul' && doc.hasClass(node, 'list-group-item-text'), card), 'Openprise listed location')
        const location = doc.text(doc.nodes(node => node.tag === 'li', locationList)[0])
        assert(location && doc.text(link), 'listing title or location missing')
        const identity = readRoleURL(link.attrs.href)
        details.add(identity.url)
        return { ...identity, title: doc.text(link), locations: [location] }
      })
      assert(same(records.map(record => record.url).sort(), widgetURLs), 'board disagrees with the official widget roster')
      return { pageNumber: 1, lastPage: 1, reportedTotal: records.length, observedRows: cards.length,
        records, errors: [], nextURL: null, terminationKnown: true }
    },
    pageFingerprint: page => JSON.stringify(page.records),
    candidateForIndia: () => true,
    parseDetail: (html, row) => parseDetail(html, row, now),
    projectJobs: result => result.jobs,
    isCompleteIndiaScope: result => result.exclusions.every(role => ['native-worksite-outside-India', 'native-posting-expired'].includes(role.reason)),
  }
  return createFirstPartyHTMLScraper(config).run(options)
}
