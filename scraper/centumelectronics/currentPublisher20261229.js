import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CENTUM_ELECTRONICS_CATALOG } from './catalog.js'

const { source: SOURCE, companyCareerPage: HOME, observedIndiaCareersHandoffUrl: INDIA_HANDOFF } = CENTUM_ELECTRONICS_CATALOG
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings|join us|apply)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'CENTUM_PUBLISHER_COVERAGE_GAP',
  partial: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  ...fields,
})

const inventory = (requests, firstParty, reason) => normalizeInventoryEvidence({
  status: 'coverage-gap',
  surface: HOME,
  firstParty,
  listingComplete: false,
  lifecycleCleanupAllowed: false,
  pagesFetched: requests,
  reportedTotal: null,
  indiaFacetCount: null,
  verifiedAt: null,
  reason,
})

function publisherEvidence(html) {
  const doc = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const bodyText = doc.nodes(node => node.tag === 'body').map(node => doc.text(node)).join(' ')
  const heading = doc.nodes(node => /^h[1-3]$/.test(node.tag))
    .some(node => doc.text(node) === 'Global Presence, Innovative Engineering, Advanced Manufacturing')
  if (titles.length !== 1 || titles[0] !== 'Centum – TEAM WORK | TECHNOLOGY | TRUST'
    || canonicals.length !== 1 || canonicals[0].attrs.href !== HOME
    || !heading || !/\bCentum Electronics Limited\b/.test(bodyText)) {
    throw gap('Centum Electronics Limited current corporate identity changed', { failureKind: 'surface_drift_or_fail_closed' })
  }

  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, HOME))
    .map(node => ({ target: new URL(node.attrs.href, HOME), label: doc.text(node) }))
    .filter(link => RECRUITMENT.test(link.label) || RECRUITMENT.test(link.target.hostname + link.target.pathname))
  const indiaHandoff = links.find(link => link.target.href === INDIA_HANDOFF && /^Careers\s*[–-]\s*India$/i.test(link.label))
  const unexpected = links.some(link => link.target.href !== INDIA_HANDOFF
    && !(link.label === 'Careers' && [`${HOME}#`, `${HOME}index.html#`].includes(link.target.href)))
  const frames = activeIframeDeclarations(html).some(frame => RECRUITMENT.test(`${frame.label} ${frame.href}`))
  const jobSchema = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const forms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? ''))
  if (!indiaHandoff || unexpected || frames || jobSchema.length || forms.length || activeRecruitmentNavigationDeclarations(html).length) {
    throw gap('Centum Electronics recruiting declarations changed', {
      failureKind: 'surface_drift_or_fail_closed',
      publisherVerified: true,
    })
  }
  return {
    officialLegalName: 'Centum Electronics Limited',
    canonical: HOME,
    indiaCareersHandoff: indiaHandoff.target.href,
    secureIndiaCareersDeclaration: false,
    careersHandoffHttpRequests: 0,
  }
}

export async function runCurrentCentum(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let originalResponse
  const io = createFirstPartyDocumentReader({
    ...options,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      originalResponse = { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') }
      await requireNativeHttpResponse(response, url, {
        context: 'Centum Electronics official homepage',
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
      receipts: audit.receipts.map(receipt => ({ ...receipt, ...originalResponse })),
    }
  }

  try {
    const { body } = await io.read(HOME)
    if (ACCESS_PAGE.test(body)) {
      throw gap('Centum Electronics homepage returned an HTTP 200 access challenge', {
        status: 200,
        httpStatus: 200,
        requestedUrl: HOME,
        responseUrl: HOME,
        accessChallenge: true,
        failureKind: 'blocked_or_access_denied',
      })
    }
    const publisher = publisherEvidence(body)
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'Centum Electronics declares an HTTP-only India Careers handoff. Current vacancy totals are unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, publisher } })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const transportCode = error?.cause?.code ?? error?.code
    if (!originalResponse && transportCode && error?.code !== 'CENTUM_PUBLISHER_COVERAGE_GAP') {
      Object.assign(fields, { failureKind: 'network_or_timeout', transportCode })
    }
    const failure = error?.code === 'CENTUM_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('Centum Electronics official homepage is unavailable', fields)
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
