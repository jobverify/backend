import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { KREDITBEE_CATALOG } from './catalog.js'

const { source, homepageUrl, companyCareerPage, publicPortalUrl, nativeCompanyConfigUrl } = KREDITBEE_CATALOG
const publisherRuntime = '/react/runtime-main.c18c8069240bca6289d2.js'
const publisherClient = '/react/main.b8751244a78fa7155845.js'
const portalBase = '/ms/candidatev2/'
const portalRuntime = 'runtime.47073b166a19c9cc.js'
const portalClient = 'main.2a0dc5d1712b3138.js'
const htmlMime = /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i
const scriptMime = /^(?:text|application)\/javascript(?:;|$)/i
const jsonMime = /^application\/(?:[a-z.+-]+\+)?json(?:;|$)/i
const accessStatuses = new Set([401, 403, 429, 451])
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const loginLocation = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const userAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

function hasDeclaredClients(document, names, sourcePattern, scriptType) {
  const scripts = document.nodes(node => node.tag === 'script' && sourcePattern.test(node.attrs.src ?? ''))
  return scripts.length === names.length && scripts.every((node, index) =>
    node.attrs.src === names[index] && !Object.hasOwn(node.attrs, 'nomodule') && scriptType(node.attrs))
}

function isPublisherShell(html) {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  return titles.length === 1 && titles[0] === 'KreditBee'
    && document.nodes(node => node.tag === 'base').length === 0
    && document.nodes(node => node.tag === 'div' && node.attrs.id === 'app').length === 1
    && hasDeclaredClients(document, [publisherRuntime, publisherClient], /\/react\/(?:runtime-main|main)\.[a-f0-9]+\.js(?:$|[?#])/,
      attrs => !attrs.type && Object.hasOwn(attrs, 'defer') && !Object.hasOwn(attrs, 'async'))
}

function isPortalShell(html) {
  const document = readNativeDocument(html)
  const bases = document.nodes(node => node.tag === 'base')
  return bases.length === 1 && bases[0].attrs.href === portalBase
    && document.nodes(node => node.tag === 'app-root').length === 1
    && hasDeclaredClients(document, [portalRuntime, portalClient], /(?:^|\/)(?:runtime|main)\.[a-f0-9]+\.js(?:$|[?#])/,
      attrs => attrs.type === 'module' && !Object.hasOwn(attrs, 'async'))
}

const readSurfaces = [
  { stage: 'publisher', url: companyCareerPage, mime: htmlMime, check: isPublisherShell,
    changed: 'The official careers shell or its active program declaration has changed' },
  // The reviewed publisher client binds the visible Careers anchor to the exact Darwinbox tenant.
  { stage: 'publisher-client', url: new URL(publisherClient, homepageUrl).href, mime: scriptMime,
    digest: 'a095d76dab39fa24601ab69f0ee04012bd2063824d36bd5f380d008e116704eb',
    changed: 'The reviewed careers navigation binding has changed' },
  { stage: 'board', url: publicPortalUrl, mime: htmlMime, check: isPortalShell,
    changed: 'The published Darwinbox shell or its active program declaration has changed' },
  // The reviewed portal client requests its public configuration for companyId=main with preview disabled.
  { stage: 'portal-client', url: new URL(portalClient, new URL(portalBase, publicPortalUrl)).href, mime: scriptMime,
    digest: '60fc5b0fdb8ba4c79d5741874ea1fc9b7d6a46bc49c809781d81e82ebab6290d',
    changed: 'The reviewed Darwinbox company configuration binding has changed' },
  { stage: 'company-configuration', url: nativeCompanyConfigUrl, mime: jsonMime,
    changed: 'The public Darwinbox company configuration response has changed' },
]

function coverageHold({ page, reads, stage, publisherVerified, challenge, denied, login, now }) {
  const boundary = challenge ? 'access-challenge' : login ? 'login-required' : 'access-denied'
  const reason = denied ? `kreditbee-darwinbox-${stage}-${boundary}-http-${page.status}`
    : 'kreditbee-darwinbox-vacancy-inventory-unverified'
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source, stage, publisherVerified, surfaceStatus: page.status, accessChallenge: challenge,
    ...(publisherVerified ? { publishedPortalUrl: publicPortalUrl } : {}),
    ...(denied ? { failureKind: 'blocked_or_access_denied' } : {}),
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: page.url, firstParty: publisherVerified, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: reads, verifiedAt: now(), reason,
  })
}

export async function runCurrentKreditBee({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  let publisherVerified = false
  for (const [index, surface] of readSurfaces.entries()) {
    const { url, stage, mime, check, digest, changed } = surface
    const accept = mime === jsonMime ? 'application/json,text/plain,*/*'
      : mime === scriptMime ? 'application/javascript,text/javascript,*/*;q=0.8'
        : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    const page = await boundedDeclaredPublicGet(url, {
      signal, timeoutMs: 15000, overflowError: firstPartyFailure(source, 'Public response exceeds the byte budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
        'User-Agent': userAgent, Accept: accept, ...(mime === jsonMime ? { 'Accept-Language': 'en' } : {}),
      } }),
    })
    if (page.url !== url) throw firstPartyFailure(source, 'The current public employment response changed destination')

    const bytes = Buffer.from(page.bodyBase64, 'base64')
    const body = bytes.toString('utf8')
    const challenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => page.headers[header] === 'challenge') || challengeTitle.test(body)
    const login = page.status >= 300 && page.status < 400 && loginLocation.test(page.headers.location ?? '')
    const denied = challenge || login || accessStatuses.has(page.status)
    const hold = () => coverageHold({ page, reads: index + 1, stage, publisherVerified, challenge, denied, login, now })
    if (denied) return hold()

    if (page.status !== 200 || !mime.test(page.headers['content-type'] ?? '')
      || (check && !check(body)) || (digest && createHash('sha256').update(bytes).digest('hex') !== digest)) {
      throw firstPartyFailure(source, changed, { status: page.status })
    }
    if (stage === 'publisher-client') publisherVerified = true
    if (stage === 'company-configuration') return hold()
  }
}
