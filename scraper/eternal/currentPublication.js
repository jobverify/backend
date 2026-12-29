import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const ORIGIN = 'https://www.eternal.com'
const ORGANIZATION_URL = 'https://eternal.com'
export const CURRENT_CAREERS_URL = ORIGIN + '/careers/'
export const ZOMATO_BRAND_URL = ORIGIN + '/our-businesses/zomato/'
export const CURRENT_CAREERS_MODULE = ORIGIN + '/_astro/careers.C7YyDy5S.js'
const REVIEWED_CAREERS_MODULE_DIGEST = '635d7c6e2aa41f27ce1e46680c88d9d461f6863e570774035da5210974519bfd'
const CAREERS_PATH = '/careers'
const BRAND_PATH = '/our-businesses/zomato'

const boundDocument = (receipt, { title, pathname }, fail) => {
  const doc = readNativeDocument(receipt.body)
  const head = activeHead(receipt.body)
  if (head.titles.some(value => /^(?:just a moment|verify you are human|access denied)\b/i.test(value))
    || doc.nodes(node => node.tag === 'form' && node.attrs.id === 'challenge-form').length) {
    throw fail('Public publisher returned an access challenge', {
      httpStatus: receipt.status, responseUrl: receipt.url, accessChallenge: true, upstreamOutage: true,
      failureKind: 'blocked_or_access_denied',
    })
  }
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const org = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      try { return [JSON.parse(node.raw)] } catch { return [] }
    })
  if (head.titles.length !== 1 || head.titles[0] !== title || canonical.length !== 1
    || canonical[0].attrs.href !== ORGANIZATION_URL + pathname || org.length !== 1
    || org[0]?.['@type'] !== 'Organization' || org[0].name !== 'Eternal' || org[0].url !== ORGANIZATION_URL) {
    throw fail('Official publisher identity changed')
  }
  return doc
}

const hasLink = (doc, label, path) => doc.nodes(node => node.tag === 'a' && doc.text(node) === label
  && [path, path + '/', ORIGIN + path, ORIGIN + path + '/'].includes(node.attrs.href)).length > 0
const receiptSummary = (reader) => reader.stats().receipts.map(({ requestedUrl, method, finalUrl, status, bodyComplete, bytes, sha256 }) =>
  ({ requestedUrl, method, finalUrl, status, bodyComplete, bytes, sha256 }))

export async function readEternalPublication(source, options = {}) {
  if (!['eternal', 'zomato'].includes(source)) throw new Error('Unknown Eternal publisher registration')
  const brandScoped = source === 'zomato'
  const fail = (message, fields) => firstPartyFailure(source, message, {
    failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
  })
  const reader = createCurrentNativeReader(options, {
    source,
    admitted: [[CURRENT_CAREERS_URL, 'html'], ...(brandScoped ? [[ZOMATO_BRAND_URL, 'html']] : [])],
    learnedURL: (url, kind) => url === CURRENT_CAREERS_MODULE && kind === 'javascript',
  })
  try {
    const careers = await reader.read(CURRENT_CAREERS_URL)
    const doc = boundDocument(careers, { title: 'Careers - Hiring at Eternal', pathname: CAREERS_PATH }, fail)
    if (!hasLink(doc, 'Careers', CAREERS_PATH) || !hasLink(doc, 'Zomato', BRAND_PATH)) {
      throw fail('Employer recruitment or business navigation changed')
    }
    const island = doc.nodes(node => node.tag === 'astro-island'
      && /(?:^|\/)careers[.-][A-Za-z0-9_-]+\.js$/.test(node.attrs['component-url'] ?? ''))
    if (island.length !== 1 || island[0].attrs['component-url'] !== new URL(CURRENT_CAREERS_MODULE).pathname
      || island[0].attrs['component-export'] !== 'default' || island[0].attrs.client !== 'only'
      || island[0].attrs.props !== '{}' || !Object.hasOwn(island[0].attrs, 'ssr')
      || doc.nodes(node => node.tag === 'form').length) {
      throw fail('Expected reviewed referral-only Careers publication')
    }
    if (brandScoped) {
      const brand = await reader.read(ZOMATO_BRAND_URL)
      const brandDoc = boundDocument(brand, { title: 'Zomato | Eternal', pathname: BRAND_PATH }, fail)
      const relationship = brandDoc.nodes(node => node.tag === 'p'
        && /\bEternal \(formerly Zomato\) has expanded its focus beyond food delivery\b/.test(brandDoc.text(node)))
      if (relationship.length !== 1 || !hasLink(brandDoc, 'Careers', CAREERS_PATH)) {
        throw fail('Published Zomato and Eternal relationship changed')
      }
    }
    reader.allow(CURRENT_CAREERS_MODULE, 'javascript')
    const module = await reader.read(CURRENT_CAREERS_MODULE)
    if (module.sha256 !== REVIEWED_CAREERS_MODULE_DIGEST
      || !module.body.includes('we only accept applications through ')
      || !module.body.includes(' employee referrals')) {
      throw fail('Published referral hiring module changed')
    }
    reader.check()
    const jobs = attachSourceObservationEvidence([], {
      source, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0, sourceScopeComplete: false,
    })
    const originalResponses = receiptSummary(reader)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      value: { ...jobs.nativeCollectionEvidence, referralOnlyPolicyVerified: true, originalResponses,
        organization: 'Eternal', ...(brandScoped ? { business: 'Zomato', businessPublisher: ZOMATO_BRAND_URL } : {}),
        lifecycleCleanupAllowed: false },
      configurable: true,
    })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: CURRENT_CAREERS_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: originalResponses.length, verifiedAt: new Date().toISOString(),
      reason: brandScoped ? 'verified-parent-referral-policy-brand-vacancy-inventory-unavailable'
        : 'verified-referral-policy-company-vacancy-inventory-unavailable',
    })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', {
        value: { source, originalResponses: receiptSummary(reader), sourceScopeComplete: false, lifecycleCleanupAllowed: false },
        configurable: true,
      })
    }
    throw error
  } finally {
    reader.close()
  }
}
