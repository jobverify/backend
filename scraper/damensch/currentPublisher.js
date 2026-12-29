import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { activeIframeDeclarations, activeRecruitmentNavigationDeclarations, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const HOMEPAGE_URL = 'https://www.damensch.com/'
export const ABOUT_URL = 'https://www.damensch.com/about-us'
const SOURCE = 'damensch'
const recruitingLabel = /\b(?:careers?|jobs?|vacancies|open positions|work with us)\b/i
const recruitingPath = /(?:^|\/)(?:careers?|jobs?|job-openings|work-with-us)(?:\/|$)/i
const recruitingHost = /(?:^|\.)(?:greenhouse\.io|ashbyhq\.com|lever\.co|myworkdayjobs\.com)$/i
const fail = (message, fields) => firstPartyFailure(SOURCE, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

function canonicalUrl(value, expected) {
  return URL.canParse(value) && new URL(value).href === expected
}

function checkPublisher(page) {
  const doc = readNativeDocument(page.body, { sourceRanges: true })
  const titles = doc.nodes(node => node.tag === 'title' && node.sourceNamespace !== 'svg')
    .map(node => decodeNativeEntities(node.raw).trim())
  if (titles.some(title => /^(?:just a moment|verify you are human|access denied)\b/i.test(title))
    || doc.nodes(node => node.tag === 'form' && node.attrs.id === 'challenge-form').length) {
    throw fail('Storefront returned a public access challenge', { httpStatus: page.status, responseUrl: page.url,
      accessChallenge: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
  }
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const structured = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      try { return [JSON.parse(node.raw)] } catch { return [] }
    })
  const org = structured.filter(node => node?.['@type'] === 'Organization')
  const localBusiness = structured.filter(node => node?.['@type'] === 'LocalBusiness')
  const matchesBrand = node => /^damensch$/i.test(node.name ?? '') && canonicalUrl(node.url, HOMEPAGE_URL)
  if (canonicals.length !== 1 || !canonicalUrl(canonicals[0].attrs.href, page.url)
    || titles.length !== 1 || !/\bDaMENSCH\b/i.test(titles[0])
    || org.length !== 1 || !matchesBrand(org[0])
    || localBusiness.length !== 1 || !matchesBrand(localBusiness[0])
    || !canonicalUrl(localBusiness[0]['@id'], HOMEPAGE_URL)) {
    throw fail('Official DaMENSCH storefront identity changed')
  }
  if (page.url === ABOUT_URL
    && !doc.nodes(node => /^h[1-3]$/.test(node.tag) && doc.text(node) === 'Fashion That Thinks').length) {
    throw fail('Official DaMENSCH company description changed')
  }

  const recruiting = doc.nodes(node => {
    if (node.tag === 'button') return /^(?:careers?|jobs?|work with us|open roles)$/i.test(doc.text(node))
    if (node.tag !== 'a' || !node.attrs.href || node.attrs.href.startsWith('#')
      || !URL.canParse(node.attrs.href, page.url)) return false
    const target = new URL(node.attrs.href, page.url)
    return ['http:', 'https:'].includes(target.protocol)
      && (recruitingLabel.test(doc.text(node)) || recruitingPath.test(target.pathname) || recruitingHost.test(target.hostname))
  })
  const recruitingFrame = activeIframeDeclarations(page.body).some(frame => {
    if (!URL.canParse(frame.href, page.url)) return false
    const target = new URL(frame.href, page.url)
    return recruitingLabel.test(frame.label) || recruitingPath.test(target.pathname) || recruitingHost.test(target.hostname)
  })
  if (recruiting.length || recruitingFrame || activeRecruitmentNavigationDeclarations(page.body).length
    || structured.some(node => node?.['@type'] === 'JobPosting')) {
    throw fail('Storefront now declares public recruiting information')
  }
  return { url: page.url, canonicalUrl: new URL(canonicals[0].attrs.href).href, organization: org[0].name }
}

export async function readCurrentDamenschPublisher(options = {}) {
  const reader = createCurrentNativeReader(options, {
    source: SOURCE, admitted: [[HOMEPAGE_URL, 'html'], [ABOUT_URL, 'html']],
  })
  const audit = () => ({
    source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    originalResponses: reader.stats().receipts.map(({ requestedUrl, status, finalUrl, bodyComplete, bytes, sha256 }) =>
      ({ requestedUrl, status, finalUrl, bodyComplete, bytes, sha256 })),
  })
  try {
    const homepage = checkPublisher(await reader.read(HOMEPAGE_URL))
    const about = checkPublisher(await reader.read(ABOUT_URL))
    reader.check()
    const result = attachInventoryEvidence([], {
      status: 'coverage-gap', surface: ABOUT_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 2, verifiedAt: new Date().toISOString(),
      reason: 'current-storefront-and-company-context-without-verified-vacancy-inventory',
    })
    Object.defineProperty(result, 'nativeCollectionEvidence', {
      value: { ...audit(), checkedPublisherPages: [homepage, about] }, configurable: true,
    })
    return result
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: audit(), configurable: true })
    }
    throw error
  } finally {
    reader.close()
  }
}
