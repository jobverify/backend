import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { identifyPublicAtsBoard } from '../../scraper-support/utils/publicAtsIdentity.js'
import { LAZYPAY_CATALOG } from './catalog.js'

const { source, officialBrandName, aboutPageUrl, homepageUrl } = LAZYPAY_CATALOG
const documents = [
  { name: 'about', url: aboutPageUrl, canonical: aboutPageUrl, title: /^About Us \| Read More - LazyPay$/ },
  { name: 'homepage', url: homepageUrl, canonical: 'https://lazypay.in/', title: /\bLazyPay\b/ },
]
const accessStatuses = new Set([401, 403, 429, 451])
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const loginLocation = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const hiringLabel = /^jobs?$|\b(?:careers?|job (?:openings?|listings?|opportunities|search|board)|vacanc(?:y|ies)|open (?:roles?|positions?)|join our team|we(?:'re| are) hiring)\b/i
const hiringPath = /\/(?:careers?|jobs?|vacanc(?:y|ies)|openings?|work-with-us|join-us)(?:[/?#]|$)/i
const groupAffiliation = /\bLazyPay Private Limited is a part of PayU group\b/i
const lendingPartner = /\bLending done by our Lending Partner\s*[\u2013\u2014:-]?\s*PayU Finance India Private Limited\b/i
const userAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

function hasHiringDeclaration(html, document, base) {
  const relevant = (href, labels) => {
    if (labels.some(label => hiringLabel.test(label?.trim() ?? ''))) return true
    if (!href || !URL.canParse(href, base)) return false
    const target = new URL(href, base)
    return ['http:', 'https:'].includes(target.protocol)
      && (hiringPath.test(target.pathname) || Boolean(identifyPublicAtsBoard(target.href)))
  }
  const controls = document.nodes(node => ['a', 'button', 'form', 'h1', 'h2', 'h3'].includes(node.tag))
  return controls.some(node => relevant(node.attrs.href || node.attrs.action,
    [document.text(node), node.attrs['aria-label'], node.attrs.title]))
    || activeIframeDeclarations(html).some(frame => relevant(frame.href, [frame.label]))
    || activeRecruitmentNavigationDeclarations(html).length !== 0
    || document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
      && /"@type"\s*:\s*(?:"(?:https?:\/\/schema\.org\/)?JobPosting"|\[[^\]]*"JobPosting")/i.test(node.raw ?? '')).length !== 0
}

function verifyPublisher(html, { title, canonical, name, url }) {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const siteNames = metas.filter(meta => meta.property === 'og:site_name')
  const publisherText = document.nodes(node => ['p', 'span', 'strong'].includes(node.tag)).map(node => document.text(node))
  if (titles.length !== 1 || !title.test(titles[0]) || canonicals.length !== 1 || canonicals[0].attrs.href !== canonical
    || siteNames.length !== 1 || siteNames[0].content !== 'LazyPay Website'
    || document.nodes(node => node.tag === 'base').length !== 0
    || !publisherText.some(copy => groupAffiliation.test(copy))
    || !publisherText.some(copy => lendingPartner.test(copy))) {
    throw firstPartyFailure(source, `The verified LazyPay ${name} corporate publisher identity has changed`)
  }
  if (name === 'homepage' && !document.nodes(node => node.tag === 'a' && node.attrs.href === aboutPageUrl
    && document.text(node) === 'About').length) {
    throw firstPartyFailure(source, 'The homepage no longer declares the verified LazyPay About page')
  }
  if (hasHiringDeclaration(html, document, url)) {
    throw firstPartyFailure(source, 'The LazyPay publisher now declares a public hiring surface that needs employer verification')
  }
}

function coverageHold(page, publisherVerified, checkedResponses, boundary, now) {
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source, publisherVerified, checkedResponses,
    ...(publisherVerified ? { publisherName: officialBrandName, groupAffiliation: 'PayU',
      lendingPartner: 'PayU Finance India Private Limited' } : {}),
    ...(boundary ? { failureKind: 'blocked_or_access_denied', surfaceStatus: page.status } : {}),
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: page.url, firstParty: publisherVerified, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: checkedResponses.length, verifiedAt: now(),
    reason: boundary ? `lazypay-corporate-${boundary}-http-${page.status}`
      : 'lazypay-no-declared-public-vacancy-inventory',
  })
}

export async function runCurrentLazyPay({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  let publisherVerified = false
  const receipts = []
  for (const profile of documents) {
    const page = await boundedDeclaredPublicGet(profile.url, {
      signal, timeoutMs: 15000, overflowError: firstPartyFailure(source, 'Corporate response exceeds the byte budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store',
        headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
      }),
    })
    if (page.url !== profile.url) throw firstPartyFailure(source, 'The corporate response changed final URL')
    receipts.push({ url: page.url, status: page.status })
    const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
    const challenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => page.headers[header]?.trim().toLowerCase() === 'challenge') || challengeTitle.test(html)
    const login = page.status >= 300 && page.status < 400 && loginLocation.test(page.headers.location ?? '')
    const boundary = challenge ? 'access-challenge' : login ? 'login-required' : accessStatuses.has(page.status) ? 'access-denied' : null
    if (boundary) return coverageHold(page, publisherVerified, receipts, boundary, now)
    if (page.status !== 200 || !/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(page.headers['content-type'] ?? '')) {
      throw firstPartyFailure(source, `The verified LazyPay ${profile.name} response status or MIME has changed`, { status: page.status })
    }
    verifyPublisher(html, profile)
    publisherVerified = true
  }
  return coverageHold({ url: aboutPageUrl }, publisherVerified, receipts, null, now)
}
