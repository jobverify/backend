import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { AIRCEL_CATALOG } from './catalog.js'

const { source: SOURCE, companyCareerPage: HOME } = AIRCEL_CATALOG
const DISCLOSURE = `${HOME}0_webportal_2022/nclt.html`
const DISCLOSURE_HREF = /\bhref\s*=\s*(["']?)(?:https:\/\/aircel\.com\/|\/)?0_webportal_2022\/nclt\.html\1(?=\s|>)/i
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings?|join (?:us|our team)|work with us|apply now)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'AIRCEL_PUBLISHER_COVERAGE_GAP',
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

function inspectPublisher(body) {
  const doc = readNativeDocument(body)
  const { titles, metas } = activeHead(body)
  const descriptions = metas.filter(meta => meta.name === 'description')
  if (titles.length !== 1 || titles[0] !== 'Aircel - Moile Service Provider'
    || descriptions.length !== 1 || descriptions[0].content !== 'Aircel website' || !DISCLOSURE_HREF.test(body)) {
    throw gap('Aircel current registered publisher identity changed', { failureKind: 'surface_drift_or_fail_closed' })
  }

  const links = doc.nodes(node => ['a', 'area'].includes(node.tag) && node.attrs.href && URL.canParse(node.attrs.href, HOME))
    .map(node => ({ tag: node.tag, target: new URL(node.attrs.href, HOME), label: `${doc.text(node)} ${node.attrs.alt ?? ''} ${node.attrs.title ?? ''}` }))
  const recruitmentLinks = links.some(link => RECRUITMENT.test(`${link.label} ${link.target.hostname}${link.target.pathname}`))
  const frames = activeIframeDeclarations(body).some(frame => RECRUITMENT.test(`${frame.label} ${frame.href}`))
  const jobSchemas = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const forms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? ''))
  if (recruitmentLinks || frames || jobSchemas.length || forms.length || activeRecruitmentNavigationDeclarations(body).length) {
    throw gap('Aircel current recruiting declaration requires review', {
      failureKind: 'surface_drift_or_fail_closed',
      publisherVerified: true,
    })
  }

  return {
    brand: 'Aircel',
    url: HOME,
    disclosureHrefReference: DISCLOSURE,
    disclosureImageMapArea: links.some(link => link.tag === 'area' && link.target.href === DISCLOSURE),
    disclosureRequests: 0,
    recruitmentDeclared: false,
  }
}

export async function runCurrentAircel(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let original
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      original = { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') }
      await requireNativeHttpResponse(response, url, {
        context: 'Aircel official publisher',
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
      throw gap('Aircel publisher returned an HTTP 200 access challenge', {
        status: 200, httpStatus: 200, requestedUrl: HOME, responseUrl: HOME,
        accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
    }
    const publisher = inspectPublisher(body)
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'The verified Aircel publisher leaves current vacancy totals unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, publisher } })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const failure = error?.code === 'AIRCEL_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('Aircel official publisher is unavailable', fields)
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
