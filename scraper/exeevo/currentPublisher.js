import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeIframeDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const CAREER_PAGE_URL = 'https://exeevo.com/about-us/careers/'
export const ABOUT_URL = 'https://www.exeevo.com/about'
export const HOMEPAGE_URL = 'https://www.exeevo.com/'

const CANONICAL_HOME = 'https://exeevo.com/'
const ROUTE = [
  CAREER_PAGE_URL,
  'https://www.exeevo.com/about-us/careers/',
  'https://www.exeevo.com/about-us/careers',
  ABOUT_URL,
]
const REDIRECTS = new Set([301, 302, 303, 307, 308])
const ACCESS_DENIALS = new Set([401, 402, 403, 406, 407, 429, 451])
const HIRING_LINK = /\b(?:careers?|jobs?|vacanc(?:y|ies)|recruit(?:ment|ing)|job openings?|open positions?)\b|bamboohr\.com|workable\.com|greenhouse\.io|ashbyhq\.com|lever\.co/i

const absolute = (value, base) => {
  if (typeof value !== 'string' || !value.trim()) return null
  try { return new URL(value, base).href } catch { return null }
}

const inventoryHold = (now, reason, pagesFetched) => ({
  status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: pagesFetched > 0, listingComplete: false,
  lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), reason,
})

function readPublisher(html, currentUrl) {
  const document = readNativeDocument(html)
  const { nodes, text } = document
  const canonicalUrl = currentUrl === ABOUT_URL ? 'https://exeevo.com/about' : CANONICAL_HOME
  const head = nodes(node => node.tag === 'head')
  const canonical = head.length === 1 ? nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical', head[0]) : []
  const publisher = head.length === 1 ? nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name', head[0]) : []
  const entities = nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
    try {
      const value = JSON.parse(node.raw)
      return Array.isArray(value?.['@graph']) ? value['@graph'] : Array.isArray(value) ? value : [value]
    } catch {
      return []
    }
  })
  const hasIdentity = canonical.length === 1 && absolute(canonical[0].attrs.href, currentUrl) === canonicalUrl
    && publisher.length === 1 && publisher[0].attrs.content === 'Exeevo'
    && entities.some(entity => entity?.['@type'] === 'Organization' && entity.name === 'Exeevo'
      && absolute(entity.url, currentUrl) === CANONICAL_HOME)
  if (!hasIdentity) throw new Error('Exeevo current corporate publisher identity could not be verified')
  const links = nodes(node => node.tag === 'a' && node.attrs.href)
  return {
    linksHome: links.some(link => absolute(link.attrs.href, currentUrl) === HOMEPAGE_URL),
    declaresHiring: links.some(link => HIRING_LINK.test(link.attrs.href + ' ' + text(link)))
      || activeIframeDeclarations(html).some(frame => HIRING_LINK.test(frame.attrs?.src ?? frame.src ?? ''))
      || entities.some(entity => entity?.['@type'] === 'JobPosting'
        || Array.isArray(entity?.['@type']) && entity['@type'].includes('JobPosting')),
  }
}

export async function runCurrentPublisher({ fetchImpl = fetch, signal, now = () => new Date().toISOString() } = {}) {
  let verifiedPages = 0
  const read = async (url) => {
    const response = await boundedDeclaredPublicGet(url, {
      signal, timeoutMs: 15000, overflowError: Error('Exeevo public response exceeded the read limit'),
      fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
        headers: { Accept: 'text/html,application/xhtml+xml' } }),
    })
    const html = Buffer.from(response.bodyBase64, 'base64').toString('utf8')
    const accessChallenge = response.headers['cf-mitigated'] === 'challenge'
      || response.headers['x-amzn-waf-action'] === 'challenge'
      || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i.test(html)
    if (accessChallenge || ACCESS_DENIALS.has(response.status)) {
      const reason = 'Exeevo public read stopped at HTTP ' + response.status + ' with restricted access.'
      throw Object.assign(new Error(reason), {
        status: response.status, requestUrl: url, accessChallenge, retryAfter: response.headers['retry-after'] ?? null,
        abortRetries: true, softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied',
        inventoryEvidence: inventoryHold(now, reason, verifiedPages),
      })
    }
    if (response.url !== url) throw new Error('Exeevo public response left its exact requested route')
    return { ...response, html }
  }
  const verifiedPublisher = (page) => {
    if (page.status !== 200 || !/^text\/html\b/i.test(page.headers['content-type'] ?? '')) {
      throw Object.assign(new Error('Exeevo current corporate publisher returned HTTP ' + page.status), { status: page.status })
    }
    const publisher = readPublisher(page.html, page.url)
    verifiedPages += 1
    return publisher
  }

  let page = await read(CAREER_PAGE_URL)
  while (page.url !== ABOUT_URL) {
    const target = absolute(page.headers.location, page.url)
    if (!REDIRECTS.has(page.status) || ROUTE.indexOf(target) <= ROUTE.indexOf(page.url)) {
      throw new Error('Exeevo configured careers redirect no longer reaches the verified corporate publisher')
    }
    page = await read(target)
  }
  const about = verifiedPublisher(page)
  if (!about.linksHome) throw new Error('Exeevo current About page no longer declares its verified homepage')
  const home = verifiedPublisher(await read(HOMEPAGE_URL))
  const reason = about.declaresHiring || home.declaresHiring
    ? 'The verified Exeevo publisher declares recruitment content whose current vacancy inventory is unverified.'
    : 'The configured Exeevo careers URL reaches verified corporate pages with no declared public recruitment handoff. Employer vacancy counts are unverified.'
  return attachInventoryEvidence([], inventoryHold(now, reason, verifiedPages))
}
