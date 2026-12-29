import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'apollo247'
export const APOLLO_247_HOMEPAGE = 'https://www.apollo247.com/'
export const APOLLO_247_ABOUT = `${APOLLO_247_HOMEPAGE}AboutUs`
const HOME = APOLLO_247_HOMEPAGE
const ABOUT = APOLLO_247_ABOUT
const HOME_TITLE = 'Apollo 247 - Online Doctor Consultation & Book Lab Tests at Home'
const RECRUITMENT = /\b(?:careers?|recruit(?:ment|ing)?|jobs?|vacancies|openings?|join (?:us|our team)|work with us|apply now)\b/i
const ACCESS_PAGE = /<(?:title|h1)\b[^>]*>\s*(?:access denied|request blocked|attention required|just a moment|forbidden|sign in|log in)|cf-chl-|\/cdn-cgi\/challenge-platform|datadome\.co\/captcha|id=["']challenge-form/i

const gap = (message, fields = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE,
  code: 'APOLLO_247_PUBLISHER_COVERAGE_GAP',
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

function inspectPublisher(html, url) {
  const doc = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  const ogUrl = metas.filter(meta => meta.property === 'og:url')
  const ogName = metas.filter(meta => meta.property === 'og:site_name')
  const description = metas.filter(meta => meta.name === 'description')
  const sameUrl = value => URL.canParse(value) && new URL(value).href === url
  if (titles.length !== 1 || titles[0] !== (url === HOME ? HOME_TITLE : 'About Us')
    || canonicals.length !== 1 || !sameUrl(canonicals[0].attrs.href)
    || ogUrl.length !== 1 || !sameUrl(ogUrl[0].content)
    || ogName.length !== 1 || ogName[0].content !== 'Apollo 24|7' || description.length !== 1) {
    throw gap('Apollo 24/7 current digital publisher identity changed', { failureKind: 'surface_drift_or_fail_closed' })
  }

  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, url))
    .map(node => ({ target: new URL(node.attrs.href, url), label: doc.text(node) }))
  const aboutDeclared = anchors.some(link => link.target.href === ABOUT && link.label === 'About Us')
  const recruitingLink = anchors.some(link => RECRUITMENT.test(`${link.label} ${link.target.hostname}${link.target.pathname}`))
  const recruitingFrame = activeIframeDeclarations(html).some(frame => RECRUITMENT.test(`${frame.label} ${frame.href}`))
  const roles = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /\bJobPosting\b/.test(node.raw ?? ''))
  const recruitingForms = doc.nodes(node => node.tag === 'form' && /career|apply|application|candidate/i.test(node.attrs.action ?? ''))
  if (recruitingLink || recruitingFrame || roles.length || recruitingForms.length || activeRecruitmentNavigationDeclarations(html).length) {
    throw gap('Apollo 24/7 current recruiting declaration requires review', {
      failureKind: 'surface_drift_or_fail_closed',
      publisherVerified: true,
    })
  }

  const publisher = { url, canonical: url, brand: 'Apollo 24/7', recruitmentDeclared: false }
  if (url === HOME) {
    if (!aboutDeclared || !/^Apollo 24\|7 helps you/.test(description[0].content ?? '')) {
      throw gap('Apollo 24/7 current homepage About Us declaration changed', { failureKind: 'surface_drift_or_fail_closed' })
    }
    return { ...publisher, aboutPageDeclared: ABOUT }
  }

  const headings = doc.nodes(node => /^h[1-3]$/.test(node.tag)).map(node => doc.text(node))
  if (!/^Apollo 247 is a part of the multi-specialty healthcare group Apollo Hospitals\./.test(description[0].content ?? '')
    || !headings.includes('About Apollo 247')) {
    throw gap('Apollo 24/7 current product About Us scope changed', { failureKind: 'surface_drift_or_fail_closed' })
  }
  return { ...publisher, declaredGroupAffiliation: 'Apollo Hospitals', recruitingDelegationDeclared: false }
}

export async function runCurrentApollo247(options = {}) {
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
        context: 'Apollo 24/7 official publisher',
        signal: init.signal,
        callerSignal: options.signal ?? null,
      })
      return response
    },
  }, { source: SOURCE, urls: [HOME, ABOUT] })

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
      throw gap('Apollo 24/7 publisher returned an HTTP 200 access challenge', {
        status: 200, httpStatus: 200, requestedUrl: url, responseUrl: url,
        accessChallenge: true, failureKind: 'blocked_or_access_denied',
      })
    }
    return inspectPublisher(body, url)
  }

  try {
    const homepage = await inspect(HOME)
    firstParty = true
    const about = await inspect(ABOUT)
    const audit = evidence()
    const jobs = []
    attachInventoryEvidence(jobs, inventory(audit.requests, true, 'Apollo 24/7 verifies its own product publication. Current vacancy totals are unknown.'))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...audit, homepage, about } })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    const keys = ['status', 'httpStatus', 'requestedUrl', 'responseUrl', 'failureKind', 'accessChallenge', 'retryDelayMs']
    const fields = Object.fromEntries(keys.filter(key => error?.[key] !== undefined).map(key => [key, error[key]]))
    const failure = error?.code === 'APOLLO_247_PUBLISHER_COVERAGE_GAP' || error?.name === 'TimeoutError'
      ? error
      : gap('Apollo 24/7 official publisher is unavailable', fields)
    const audit = evidence()
    Object.assign(failure, {
      softFailure: true,
      abortRetries: true,
      lifecycleCleanupAllowed: false,
      inventoryEvidence: inventory(audit.requests, firstParty || failure.publisherVerified === true, failure.message),
      nativeCollectionEvidence: audit,
    })
    throw failure
  } finally {
    io.close()
  }
}
