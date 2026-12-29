import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'bplgroup'
export const BPL_LIMITED_PUBLISHER_URL = 'https://bpllimited.com/'
const HOME = BPL_LIMITED_PUBLISHER_URL
const INVESTORS = `${HOME}investor-relations/`
const CONTACT = `${HOME}contact-us/`
const BUSINESSES = [
  { name: 'BPL Medical Technologies', url: 'https://www.bplmedicaltechnologies.com/' },
  { name: 'BPL Printed Circuit Board', url: 'https://bplpcb.com/' },
  { name: 'BPL Telecom', url: 'http://bpltelecom.com/' },
]
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings?|join (?:us|our team)|work with us|apply now)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'BPL_LIMITED_PUBLISHER_COVERAGE_GAP',
  partial: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  ...fields,
})

const inventory = (pagesFetched, firstParty, reason) => normalizeInventoryEvidence({
  status: 'coverage-gap',
  surface: HOME,
  firstParty,
  listingComplete: false,
  lifecycleCleanupAllowed: false,
  pagesFetched,
  reportedTotal: null,
  indiaFacetCount: null,
  verifiedAt: null,
  reason,
})

function inspectCorporatePublisher(body) {
  const doc = readNativeDocument(body)
  const { titles } = activeHead(body)
  const canonicals = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const pageText = doc.nodes(node => node.tag === 'body').map(node => doc.text(node)).join(' ')
  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, HOME))
    .map(node => ({ target: new URL(node.attrs.href, HOME), label: doc.text(node) }))
  const investorLink = links.some(link => link.target.href === INVESTORS && link.label === 'Investor Relations')
  const corporateContact = links.some(link => link.target.href === CONTACT && link.label === 'Contact')
  if (titles.length !== 1 || titles[0] !== 'BPL Limited | Believe in the Best'
    || canonicals.length !== 1 || canonicals[0].attrs.href !== HOME || !/\bBPL Limited\b/.test(pageText)
    || !/\bRegistered Office\b/i.test(pageText) || !/\bPalakkad\b/i.test(pageText) || !investorLink || !corporateContact) {
    throw gap('BPL Limited current corporate identity changed', { failureKind: 'surface_drift_or_fail_closed' })
  }

  const recruitmentLinks = links.some(link => RECRUITMENT.test(`${link.label} ${link.target.hostname}${link.target.pathname}`))
  const frames = activeIframeDeclarations(body).some(frame => RECRUITMENT.test(`${frame.label} ${frame.href}`))
  const jobSchemas = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const candidateForms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? ''))
  if (recruitmentLinks || frames || jobSchemas.length || candidateForms.length || activeRecruitmentNavigationDeclarations(body).length) {
    throw gap('BPL Limited current hiring declaration requires review', {
      failureKind: 'surface_drift_or_fail_closed',
      publisherVerified: true,
    })
  }

  return {
    officialLegalName: 'BPL Limited',
    corporateHomepage: HOME,
    legalOfficeLocality: 'Palakkad',
    corporateContact: CONTACT,
    investorRelations: INVESTORS,
    separatelyNamedBusinesses: BUSINESSES.filter(business => links.some(link => link.target.href === business.url)),
    retailPartnerDeclared: links.some(link => link.target.hostname === 'www.reliancedigital.in'),
    recruitmentDeclared: false,
  }
}

export async function runCurrentBplLimited(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let original
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      original = { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') }
      await requireNativeHttpResponse(response, url, {
        context: 'BPL Limited corporate publisher',
        signal: init.signal,
        callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [HOME] })

  const evidence = () => {
    const audit = io.stats()
    return {
      source: SOURCE,
      companyIndiaTotal: null,
      companyGlobalTotal: null,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      ...audit,
      receipts: audit.receipts.map(receipt => ({ ...receipt, ...original })),
    }
  }

  try {
    const { body } = await io.read(HOME)
    if (ACCESS_PAGE.test(body)) {
      throw gap('BPL Limited publisher returned an HTTP 200 access challenge', {
        status: 200, httpStatus: 200, requestedUrl: HOME, responseUrl: HOME,
        accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
    }
    const publisher = inspectCorporatePublisher(body)
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'BPL Limited corporate publication leaves current vacancy totals unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, publisher } })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const transportCode = error?.cause?.code ?? error?.code
    if (!original && transportCode && transportCode !== 'BPL_LIMITED_PUBLISHER_COVERAGE_GAP') {
      Object.assign(fields, { failureKind: 'network_or_timeout', transportCode })
    }
    const failure = error?.code === 'BPL_LIMITED_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('BPL Limited corporate publisher is unavailable', fields)
    const audit = evidence()
    Object.assign(failure, {
      softFailure: true,
      abortRetries: true,
      lifecycleCleanupAllowed: false,
      inventoryEvidence: inventory(audit.requests, failure.publisherVerified === true, failure.message),
      nativeCollectionEvidence: audit,
    })
    throw failure
  } finally {
    io.close()
  }
}
