import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'aliensgroup'
export const ALIENS_GROUP_HOMEPAGE = 'https://www.aliensgroup.in/'
const CONTACT = `${ALIENS_GROUP_HOMEPAGE}contactus`
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings?|join (?:us|our team)|work with us|apply now)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'ALIENS_GROUP_PUBLISHER_COVERAGE_GAP',
  partial: true,
  sourceScopeComplete: false,
  sourceListingComplete: false,
  ...fields,
})

const inventory = (pagesFetched, firstParty, reason) => normalizeInventoryEvidence({
  status: 'coverage-gap',
  surface: ALIENS_GROUP_HOMEPAGE,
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
  const canonical = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const ogUrl = metas.filter(meta => meta.property === 'og:url')
  const ogName = metas.filter(meta => meta.property === 'og:site_name')
  const canonicalHome = value => URL.canParse(value) && new URL(value).href === ALIENS_GROUP_HOMEPAGE
  const pageText = doc.nodes(node => node.tag === 'body').map(node => doc.text(node)).join(' ')
  const headings = doc.nodes(node => /^h[1-3]$/.test(node.tag)).map(node => doc.text(node).toUpperCase())
  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, ALIENS_GROUP_HOMEPAGE))
    .map(node => ({ target: new URL(node.attrs.href, ALIENS_GROUP_HOMEPAGE), label: doc.text(node) }))
  const officialContact = anchors.some(link => link.target.href === CONTACT && /^contact us$/i.test(link.label))
  if (titles.length !== 1 || titles[0] !== 'Aliens Group'
    || canonical.length !== 1 || !canonicalHome(canonical[0].attrs.href)
    || ogUrl.length !== 1 || !canonicalHome(ogUrl[0].content)
    || ogName.length !== 1 || ogName[0].content !== 'Aliens Group'
    || !headings.includes('ABOUT ALIENS GROUP') || !headings.includes('OUR PROJECTS')
    || !/\bHyderabad\b/i.test(pageText) || !officialContact) {
    throw gap('Aliens Group current corporate publisher changed', { failureKind: 'surface_drift_or_fail_closed' })
  }

  const recruitmentLinks = anchors.some(link => RECRUITMENT.test(`${link.label} ${link.target.hostname}${link.target.pathname}`))
  const frames = activeIframeDeclarations(body).some(frame => RECRUITMENT.test(`${frame.label} ${frame.href}`))
  const jobSchemas = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const candidateForms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? ''))
  if (recruitmentLinks || frames || jobSchemas.length || candidateForms.length || activeRecruitmentNavigationDeclarations(body).length) {
    throw gap('Aliens Group current recruiter declaration requires review', {
      failureKind: 'surface_drift_or_fail_closed',
      publisherVerified: true,
    })
  }

  return {
    corporateBrand: 'Aliens Group',
    canonical: ALIENS_GROUP_HOMEPAGE,
    context: 'Hyderabad property projects',
    corporateContact: CONTACT,
    recruitmentDeclared: false,
  }
}

export async function runCurrentAliensGroup(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let original
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      original = { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') }
      await requireNativeHttpResponse(response, url, {
        context: 'Aliens Group official publisher',
        signal: init.signal,
        callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [ALIENS_GROUP_HOMEPAGE] })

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
    const { body } = await io.read(ALIENS_GROUP_HOMEPAGE)
    if (ACCESS_PAGE.test(body)) {
      throw gap('Aliens Group homepage returned an HTTP 200 access challenge', {
        status: 200, httpStatus: 200, requestedUrl: ALIENS_GROUP_HOMEPAGE, responseUrl: ALIENS_GROUP_HOMEPAGE,
        accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
    }
    const publisher = inspectPublisher(body)
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'Aliens Group homepage verifies a corporate publisher. Current vacancy totals are unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, publisher } })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const transportCode = error?.cause?.code ?? error?.code
    if (!original && transportCode && transportCode !== 'ALIENS_GROUP_PUBLISHER_COVERAGE_GAP') {
      Object.assign(fields, { failureKind: 'network_or_timeout', transportCode })
    }
    const failure = error?.code === 'ALIENS_GROUP_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('Aliens Group official homepage is unavailable', fields)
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
