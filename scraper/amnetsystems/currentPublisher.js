import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { identifyPublicAtsBoard } from '../../scraper-support/utils/publicAtsIdentity.js'
import { AMNET_SYSTEMS_CATALOG } from './catalog.js'

const { source, homepageUrl, companyCareerPage } = AMNET_SYSTEMS_CATALOG
const publisherPages = [
  { url: homepageUrl, title: 'Amnet | Content, Learning, Accessibility and AI Solutions' },
  { url: companyCareerPage, title: 'Life at Amnet | Careers, Culture & Growth' },
]
const intakeText = 'CURRENT OPENINGS Scale new career heights with us. Send us your résumé and tell us where you would like to grow. Many of our senior people joined as freshers. Email your résumé [email protected]'
const accessStatuses = new Set([401, 403, 429, 451])
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const loginLocation = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const rolePath = /\/(?:jobs?|openings|current-openings|vacanc(?:y|ies)|careers)(?:[/?#]|$)/i
const userAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

function verifyPage(html, { url, title }) {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const ogUrl = metas.filter(meta => meta.property === 'og:url')
  const siteName = metas.filter(meta => meta.property === 'og:site_name')
  if (titles.length !== 1 || titles[0] !== title || canonical.length !== 1 || canonical[0].attrs.href !== url
    || ogUrl.length !== 1 || ogUrl[0].content !== url || siteName.length !== 1 || siteName[0].content !== 'Amnet'
    || document.nodes(node => node.tag === 'base').length !== 0) {
    throw firstPartyFailure(source, 'The first-party Amnet publisher identity has changed')
  }
  if (url === homepageUrl) {
    if (!document.nodes(node => node.tag === 'a' && node.attrs.href === '/life-at-amnet'
      && document.text(node) === 'Life at Amnet').length) {
      throw firstPartyFailure(source, 'The Amnet homepage no longer declares its canonical careers page')
    }
    return
  }

  const sections = document.nodes(node => node.tag === 'section' && node.attrs.id === 'careers'
    && node.attrs['aria-labelledby'] === 'cr-h')
  const anchors = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string')
  if (sections.length !== 1 || document.text(sections[0]) !== intakeText
    || !anchors.some(node => node.attrs.href === '#careers' && document.text(node) === 'See current openings')
    || document.nodes(node => node.tag === 'a' && document.text(node) === 'Email your résumé'
      && node.attrs.href?.startsWith('/cdn-cgi/l/email-protection#'), sections[0]).length !== 1) {
    throw firstPartyFailure(source, 'The verified general résumé intake section has changed')
  }

  const declaredRole = href => {
    if (!URL.canParse(href, url)) return false
    const target = new URL(href, url)
    return ['http:', 'https:'].includes(target.protocol)
      && (rolePath.test(target.pathname) || Boolean(identifyPublicAtsBoard(target.href)))
  }
  if (anchors.some(node => declaredRole(node.attrs.href))
    || activeIframeDeclarations(html).some(frame => declaredRole(frame.href) || /jobs?|career|recruit/i.test(frame.label))
    || activeRecruitmentNavigationDeclarations(html).length !== 0
    || document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
      && /"@type"\s*:\s*(?:"(?:https?:\/\/schema\.org\/)?JobPosting"|\[[^\]]*"JobPosting")/i.test(node.raw ?? '')).length !== 0) {
    throw firstPartyFailure(source, 'The Amnet careers page now declares a public job or recruiting surface')
  }
}

function hold({ page, checkedResponses, publisherVerified, boundary, now }) {
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source, checkedResponses, publisherVerified,
    ...(boundary ? { failureKind: 'blocked_or_access_denied', surfaceStatus: page.status }
      : { genericResumeIntake: true, contactAddressVerified: false }),
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: page.url, firstParty: publisherVerified, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: checkedResponses.length, verifiedAt: now(),
    reason: boundary ? `amnet-corporate-${boundary}-http-${page.status}`
      : 'amnet-resume-intake-vacancy-inventory-unverified',
  })
}

export async function runCurrentAmnet({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  const checkedResponses = []
  let publisherVerified = false
  for (const profile of publisherPages) {
    const page = await boundedDeclaredPublicGet(profile.url, {
      signal, timeoutMs: 15000, overflowError: firstPartyFailure(source, 'Corporate response exceeds the byte budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store',
        headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
      }),
    })
    if (page.url !== profile.url) throw firstPartyFailure(source, 'The corporate response changed final URL')
    checkedResponses.push({ url: page.url, status: page.status })
    const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
    const challenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => page.headers[header]?.trim().toLowerCase() === 'challenge') || challengeTitle.test(html)
    const login = page.status >= 300 && page.status < 400 && loginLocation.test(page.headers.location ?? '')
    const boundary = challenge ? 'access-challenge' : login ? 'login-required' : accessStatuses.has(page.status) ? 'access-denied' : null
    if (boundary) return hold({ page, checkedResponses, publisherVerified, boundary, now })
    if (page.status !== 200 || !/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(page.headers['content-type'] ?? '')) {
      throw firstPartyFailure(source, 'The verified corporate response status or MIME has changed', { status: page.status })
    }
    verifyPage(html, profile)
    publisherVerified = true
    if (profile.url === companyCareerPage) return hold({ page, checkedResponses, publisherVerified, now })
  }
}
