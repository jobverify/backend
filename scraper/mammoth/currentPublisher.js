import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { identifyPublicAtsBoard } from '../../scraper-support/utils/publicAtsIdentity.js'
import { structuredRecruitmentPublisherState } from '../../scraper-support/utils/recruitmentPublisher.js'
import { MAMMOTH_CATALOG } from './catalog.js'

const { source, officialBrandName, companyCareerPage, officialAboutUrl, historicalCareersUrl } = MAMMOTH_CATALOG
const slashCareersUrl = `${historicalCareersUrl}/`
const accessStatuses = new Set([401, 403, 429, 451])
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const loginLocation = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const hiringText = /^jobs?$|\b(?:careers?|job (?:openings?|opportunities|listings?|search|board)|jobs? at Mammoth|vacanc(?:y|ies)|(?:current|view) openings?|open (?:roles?|positions?)|join (?:us|our team)|we(?:'re| are) hiring|apply now)\b/i
const hiringPath = /\/(?:careers?|jobs?|vacanc(?:y|ies)|openings?|join-us|open-positions)(?:[/?#]|$)/i
const userAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const steps = [
  { url: companyCareerPage, status: 200, title: 'Mammoth Analytics: Data Prep, Automation & Dashboards' },
  { url: historicalCareersUrl, status: 308, destination: slashCareersUrl },
  { url: slashCareersUrl, status: 301, destination: officialAboutUrl },
  { url: officialAboutUrl, status: 200, title: 'About \u00b7 Mammoth' },
]

function hasHiringDeclaration(html, document, url) {
  const nodes = document.nodes(node => ['a', 'button', 'form', 'h1', 'h2', 'h3'].includes(node.tag))
  const matches = (href, labels) => {
    if (labels.some(label => hiringText.test(label?.trim() ?? ''))) return true
    if (!href || !URL.canParse(href, url)) return false
    const target = new URL(href, url)
    return ['http:', 'https:'].includes(target.protocol)
      && (hiringPath.test(target.pathname) || Boolean(identifyPublicAtsBoard(target.href)))
  }
  return nodes.some(node => matches(node.attrs.href || node.attrs.action,
    [document.text(node), node.attrs['aria-label'], node.attrs.title]))
    || activeIframeDeclarations(html).some(frame => matches(frame.href, [frame.label]))
    || activeRecruitmentNavigationDeclarations(html).length !== 0
    || document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
      && /"@type"\s*:\s*(?:"(?:https?:\/\/schema\.org\/)?JobPosting"|\[[^\]]*"JobPosting")/i.test(node.raw ?? '')).length !== 0
}

function verifyCorporateDocument(html, { url, title }) {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const openGraphUrl = metas.filter(meta => meta.property === 'og:url')
  const publisher = structuredRecruitmentPublisherState(document, url)
  if (titles.length !== 1 || titles[0] !== title || canonical.length !== 1 || canonical[0].attrs.href !== url
    || document.nodes(node => node.tag === 'base').length !== 0
    || openGraphUrl.length !== 1 || openGraphUrl[0].content !== url
    || !publisher.complete || publisher.conflictingIdentities.length !== 0
    || !publisher.publishers.some(candidate => candidate.url === companyCareerPage
      && candidate.names.some(name => name.field === 'name' && name.name === officialBrandName))) {
    throw firstPartyFailure(source, 'The current Mammoth Analytics corporate publisher identity has changed')
  }
  if (url === companyCareerPage && !document.nodes(node => node.tag === 'a' && node.attrs.href === '/about/'
    && document.text(node) === 'About').length) {
    throw firstPartyFailure(source, 'The current homepage About declaration has changed')
  }
  if (hasHiringDeclaration(html, document, url)) {
    throw firstPartyFailure(source, 'The current first-party publisher now declares a public hiring surface')
  }
}

function hold({ page, publisherVerified, receipts, accessChallenge, accessBoundary, now }) {
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source, publisherVerified, accessChallenge, surfaceStatus: page.status, checkedResponses: receipts,
    ...(accessBoundary ? { failureKind: 'blocked_or_access_denied' } : {}),
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: page.url, firstParty: publisherVerified, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: receipts.length, verifiedAt: now(),
    reason: accessBoundary ? `mammoth-corporate-${accessBoundary}-http-${page.status}`
      : 'mammoth-careers-redirects-to-corporate-about-vacancy-inventory-unverified',
  })
}

export async function runCurrentMammoth({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  const receipts = []
  let lastPage
  let publisherVerified = false
  for (const step of steps) {
    const page = await boundedDeclaredPublicGet(step.url, {
      signal, timeoutMs: 15000, overflowError: firstPartyFailure(source, 'Corporate response exceeds the byte budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
        'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
      } }),
    })
    if (page.url !== step.url) throw firstPartyFailure(source, 'The corporate response changed final URL')
    const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
    const location = page.headers.location
    receipts.push({ url: page.url, status: page.status, ...(location ? { location } : {}) })
    const accessChallenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => page.headers[header]?.trim().toLowerCase() === 'challenge') || challengeTitle.test(html)
    const login = page.status >= 300 && page.status < 400 && loginLocation.test(location ?? '')
    const accessBoundary = accessChallenge ? 'access-challenge' : login ? 'login-required'
      : accessStatuses.has(page.status) ? 'access-denied' : null
    if (accessBoundary) return hold({ page, publisherVerified, receipts, accessChallenge, accessBoundary, now })
    if (page.status !== step.status) throw firstPartyFailure(source, 'The verified corporate response status has changed', { status: page.status })
    if (step.destination) {
      if (!URL.canParse(location, page.url) || new URL(location, page.url).href !== step.destination) {
        throw firstPartyFailure(source, 'The verified historical careers redirect has changed')
      }
    } else {
      if (!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(page.headers['content-type'] ?? '')) {
        throw firstPartyFailure(source, 'The verified corporate document MIME has changed')
      }
      verifyCorporateDocument(html, step)
      publisherVerified = true
    }
    lastPage = page
  }
  return hold({ page: lastPage, publisherVerified, receipts, accessChallenge: false, now })
}
