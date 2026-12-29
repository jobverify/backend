import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ALOK_INDUSTRIES_CATALOG } from './catalog.js'

const { source: SOURCE, legalEntityName, officialHomepageUrl: HOME, companyCareerPage: CAREERS, officialResumeEmail } = ALOK_INDUSTRIES_CATALOG
const RESUME = `mailto:${officialResumeEmail}`
const HOME_TITLE = 'Best Quality Fabric & Textile Manufacturing Company In India | Largest Fully Integrated & Cutting Edge Solutions - Alok Industries'
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings?|join us|apply now)\b/i
const VACANCIES = /\b(?:current openings|open positions|job openings|view jobs|apply now|job description|job vacancy)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'ALOK_PUBLISHER_COVERAGE_GAP',
  partial: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  ...fields,
})

const inventory = (pagesFetched, firstParty, reason) => normalizeInventoryEvidence({
  status: 'coverage-gap',
  surface: CAREERS,
  firstParty,
  listingComplete: false,
  lifecycleCleanupAllowed: false,
  pagesFetched,
  reportedTotal: null,
  indiaFacetCount: null,
  verifiedAt: null,
  reason,
})

function inspectPublisher(body, url) {
  const homepage = url === HOME
  const doc = readNativeDocument(body)
  const { titles } = activeHead(body)
  const canonicals = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const documentText = doc.nodes(node => node.tag === 'body').map(node => doc.text(node)).join(' ')
  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, url))
    .map(node => ({ target: new URL(node.attrs.href, url), label: doc.text(node) }))
  const careersLink = links.find(link => link.target.href === CAREERS && link.label === 'Careers')
  const resumeLink = links.find(link => link.target.href === RESUME && link.label === officialResumeEmail)
  const otherHandoff = links.some(link => ![CAREERS, RESUME].includes(link.target.href)
    && (RECRUITMENT.test(link.label) || RECRUITMENT.test(link.target.hostname + link.target.pathname)))
  const activeRecruitmentFrame = activeIframeDeclarations(body).some(frame => RECRUITMENT.test(`${frame.label} ${frame.href}`))
  const listedRoles = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const forms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? '')
    || node.tag === 'input' && node.attrs.type?.toLowerCase() === 'file')
  if (otherHandoff || activeRecruitmentFrame || listedRoles.length || forms.length
    || activeRecruitmentNavigationDeclarations(body).length || VACANCIES.test(documentText)) {
    throw gap('Alok Industries public recruiting declarations changed', { failureKind: 'surface_drift_or_fail_closed' })
  }

  if (homepage) {
    if (titles.length !== 1 || titles[0] !== HOME_TITLE || canonicals.length !== 1 || canonicals[0].attrs.href !== HOME
      || !/welcome to Alok Industries Limited/i.test(documentText) || !/India.s largest vertically integrated textile compan/i.test(documentText)
      || !careersLink || resumeLink) {
      throw gap('Alok Industries Limited current employer or exact Careers handoff changed', { failureKind: 'surface_drift_or_fail_closed' })
    }
    return { url, canonical: HOME, legalEntityName, declaredCareersUrl: CAREERS }
  }

  const validCanonical = !canonicals.length || canonicals.length === 1 && canonicals[0].attrs.href === CAREERS
  if (titles.length !== 1 || titles[0] !== 'Careers at Alok Industries' || !validCanonical
    || !/\bOur Work Values\b/i.test(documentText) || !/take the first step towards an extraordinary career, email us at/i.test(documentText)
    || !resumeLink) {
    throw gap('Alok Industries Careers résumé intake changed', { failureKind: 'surface_drift_or_fail_closed' })
  }
  return { url, resumeIntakeOnly: true, declaredResumeEmail: officialResumeEmail, applicationReads: 0 }
}

export async function runCurrentAlok(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const observed = new Map()
  let firstParty = false
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      observed.set(url, { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') })
      await requireNativeHttpResponse(response, url, {
        context: 'Alok Industries official publisher',
        signal: init.signal,
        callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [HOME, CAREERS] })

  const evidence = () => {
    const audit = io.stats()
    return {
      source: SOURCE,
      companyIndiaTotal: null,
      companyGlobalTotal: null,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      ...audit,
      receipts: audit.receipts.map(receipt => ({ ...receipt, ...observed.get(receipt.requestedUrl) })),
    }
  }
  const inspect = async url => {
    const { body } = await io.read(url)
    if (ACCESS_PAGE.test(body)) {
      throw gap('Alok Industries publisher returned an HTTP 200 access challenge', {
        status: 200, httpStatus: 200, requestedUrl: url, responseUrl: url,
        accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
    }
    return inspectPublisher(body, url)
  }

  try {
    const homepage = await inspect(HOME)
    firstParty = true
    const careers = await inspect(CAREERS)
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'Alok Industries Careers declares general résumé intake. Current vacancy totals are unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, homepage, careers } })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const transportCode = error?.cause?.code ?? error?.code
    if (error?.httpStatus === undefined && transportCode && transportCode !== 'ALOK_PUBLISHER_COVERAGE_GAP') {
      Object.assign(fields, { failureKind: 'network_or_timeout', transportCode })
    }
    const failure = error?.code === 'ALOK_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('Alok Industries official publisher is unavailable', fields)
    const audit = evidence()
    Object.assign(failure, {
      softFailure: true,
      abortRetries: true,
      lifecycleCleanupAllowed: false,
      inventoryEvidence: inventory(audit.requests, firstParty, failure.message),
      nativeCollectionEvidence: audit,
    })
    throw failure
  } finally {
    io.close()
  }
}
