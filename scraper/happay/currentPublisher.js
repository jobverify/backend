import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { HAPPAY_CATALOG } from './catalog.js'

const { source, companyCareerPage, contactPageUrl } = HAPPAY_CATALOG
const vacancyPath = /(?:^|\/)(?:jobs|openings|vacancies|positions|apply)(?:\/|$)/i
const vacancyLabel = /\b(?:apply now|view (?:job|position)|view (?:all )?(?:openings|jobs)|job details)\b/i
const fail = (message, fields) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

const exactLink = (node, from, target) => typeof node.attrs.href === 'string' && URL.canParse(node.attrs.href, from)
  && new URL(node.attrs.href, from).href === target

function inspectPage(page, titlePrefix) {
  const titles = activeHead(page.body).titles
  if (titles.some(title => /^(?:just a moment|access denied|verify you are human)\b/i.test(title))) {
    throw fail('Public publisher returned an access challenge', { failureKind: 'blocked_or_access_denied',
      httpStatus: page.status, responseUrl: page.url, accessChallenge: true, upstreamOutage: true })
  }
  const doc = readNativeDocument(page.body)
  if (titles.length !== 1 || !titles[0].startsWith(titlePrefix)
    || doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical'
      && exactLink(node, page.url, page.url)).length !== 1
    || !doc.nodes(node => node.tag === 'img' && node.attrs.alt === 'Happay-MMT Logo').length) {
    throw fail('Current Happay publisher identity changed')
  }
  return doc
}

function verifyCareers(page) {
  const doc = inspectPage(page, 'Careers - Expense Management Software')
  const headlines = doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Current Openings')
  const activeInventory = doc.nodes(node => /(?:^|\/)JobPosting$/.test(node.attrs.itemtype ?? '')
    || node.tag === 'script' && node.attrs.type === 'application/ld+json' && /"JobPosting"/.test(node.raw ?? '')
    || node.tag === 'iframe' && node.attrs.src || node.tag === 'a' && node.attrs.href
      && URL.canParse(node.attrs.href, page.url) && (vacancyPath.test(new URL(node.attrs.href, page.url).pathname)
        || vacancyLabel.test(doc.text(node))))
  if (headlines.length !== 1 || activeInventory.length) throw fail('Current Happay vacancy publication changed')
  if (!doc.nodes(node => node.tag === 'a' && /contact us/i.test(doc.text(node))
    && exactLink(node, page.url, contactPageUrl)).length) throw fail('Careers no longer declares the Happay Contact page')
}

function verifyHiringContact(page) {
  const doc = inspectPage(page, 'Contact Us - Expense Management Software')
  const body = doc.nodes(node => node.tag === 'body').map(node => doc.text(node)).join(' ')
  if (!/To join the Happay team/i.test(body) || !/MakeMyTrip \(India\) Limited/i.test(body)
    || !doc.nodes(node => node.tag === 'a' && node.attrs.href?.toLowerCase() === 'mailto:careers@happay.in').length
    || !doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Careers'
      && exactLink(node, page.url, companyCareerPage)).length) {
    throw fail('Current Happay general hiring contact changed')
  }
}

export async function runCurrentHappay(options = {}) {
  const verifiedAt = options.now?.() ?? new Date().toISOString()
  const reader = createCurrentNativeReader(options, { source, requestLimit: 2,
    admitted: [[companyCareerPage, 'html'], [contactPageUrl, 'html']] })
  const evidence = () => ({ source, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    originalResponses: reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bytes, sha256 }) =>
      ({ url: requestedUrl, finalUrl, status, bytes, sha256 })) })
  try {
    verifyCareers(await reader.read(companyCareerPage))
    verifyHiringContact(await reader.read(contactPageUrl))
    reader.check()
    const jobs = []
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: evidence() })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: companyCareerPage, firstParty: true,
      pagesFetched: 2, listingComplete: false, lifecycleCleanupAllowed: false, verifiedAt,
      reason: 'current-happay-openings-heading-and-general-hiring-contact-without-vacancy-inventory' })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: evidence() })
    }
    throw error
  } finally {
    reader.close()
  }
}
