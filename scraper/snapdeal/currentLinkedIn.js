import { setTimeout as delay } from 'node:timers/promises'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'snapdeal'
export const SNAPDEAL_HOMEPAGE = 'https://www.snapdeal.com/'
export const LINKEDIN_COMPANY = 'https://www.linkedin.com/company/snapdeal/'
export const DECLARED_LINKEDIN_JOBS = 'https://www.linkedin.com/jobs/snapdeal-jobs-worldwide?f_C=2100709&trk=top-card_top-card-primary-button-top-card-primary-cta'
const COMPANY_CANONICAL = 'https://in.linkedin.com/company/snapdeal'
const COMPANY_URN = 'urn:li:organization:2100709'
const HOMEPAGE_TITLE = 'Online shopping for Men, Women & Kids Fashion, Home Decor, lifestyle & More'
const ACCESS_STATUSES = new Set([401, 403, 429, 451, 999])
const CHALLENGE_TITLE = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Verify you are human)/i
const AUTH_PATH = /\/(?:authwall|checkpoint|login|signin)(?:[/?#]|$)/i

function organizations(document) {
  const scripts = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && !node.attrs.src)
  return scripts.flatMap(node => {
    try {
      const value = JSON.parse(node.raw)
      const records = Array.isArray(value?.['@graph']) ? value['@graph'] : [value]
      return records.filter(record => record?.['@type'] === 'Organization' && record.name === 'Snapdeal')
    } catch {
      return []
    }
  })
}

function exactPageIdentity(html, document, title, canonical) {
  const { titles } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && titles[0] === title
    && canonicals.length === 1 && canonicals[0].attrs.href === canonical
    && document.nodes(node => node.tag === 'base').length === 0
}

function hasExactLink(document, label, url) {
  const anchors = document.nodes(node => node.tag === 'a' && document.text(node) === label)
  return anchors.length === 1 && anchors[0].attrs.href === url
}

function hasPublisherDeclaration(html) {
  const document = readNativeDocument(html)
  const [organization, duplicate] = organizations(document)
  return exactPageIdentity(html, document, HOMEPAGE_TITLE, 'https://www.snapdeal.com')
    && !duplicate && organization?.url === SNAPDEAL_HOMEPAGE
    && Array.isArray(organization.sameAs) && organization.sameAs.includes(COMPANY_CANONICAL)
    && hasExactLink(document, 'Careers', LINKEDIN_COMPANY)
}

function hasLinkedInDeclaration(html) {
  const document = readNativeDocument(html)
  const [organization, duplicate] = organizations(document)
  return exactPageIdentity(html, document, 'Snapdeal | LinkedIn', COMPANY_CANONICAL)
    && !duplicate && organization?.url === COMPANY_CANONICAL
    && ['http://www.snapdeal.com', SNAPDEAL_HOMEPAGE].includes(organization.sameAs)
    && document.nodes(node => node.tag === 'section' && node.attrs['data-entity-id'] === COMPANY_URN).length === 1
    && hasExactLink(document, 'See jobs', DECLARED_LINKEDIN_JOBS)
}

const accessBoundary = page => ACCESS_STATUSES.has(page.status) || page.headers['cf-mitigated'] === 'challenge'
  || page.headers['x-amzn-waf-action'] === 'challenge' || AUTH_PATH.test(page.headers.location ?? '')
  || CHALLENGE_TITLE.test(page.html)

const isQualifiedHtml = page => page.status === 200 && /^text\/html\b/i.test(page.headers['content-type'] ?? '')

function hold(page, { stage, pagesFetched, publisherVerified, companyVerified, now }) {
  const blocked = accessBoundary(page)
  let reason = `snapdeal-${stage}-vacancy-inventory-unverified`
  if (page.status === 429) reason = `snapdeal-${stage}-rate-limited-http-429`
  else if (blocked) reason = `snapdeal-${stage}-access-boundary-http-${page.status}`
  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: SOURCE, publisherVerified, companyVerified, linkedinOrganizationId: companyVerified ? '2100709' : null,
    surfaceStatus: page.status, rateLimited: page.status === 429, accessBoundary: blocked,
    ...(blocked ? { failureKind: 'blocked_or_access_denied' } : {}),
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: page.url, firstParty: publisherVerified,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, verifiedAt: now(), reason })
}

export async function runCurrentSnapdealLinkedIn({ fetchImpl = globalThis.fetch, signal, now }) {
  let pagesFetched = 0
  let publisherVerified = false
  let companyVerified = false
  const read = async url => {
    signal?.throwIfAborted()
    if (pagesFetched) await delay(500, undefined, { signal })
    const response = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
      overflowError: firstPartyFailure(SOURCE, 'Original public response exceeded its body budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      } }),
    })
    if (response.url !== url) throw firstPartyFailure(SOURCE, 'Original public response changed destination')
    pagesFetched++
    return { ...response, html: Buffer.from(response.bodyBase64, 'base64').toString('utf8') }
  }
  const held = (page, stage) => hold(page, { stage, pagesFetched, publisherVerified, companyVerified, now })

  const publisher = await read(SNAPDEAL_HOMEPAGE)
  if (accessBoundary(publisher)) return held(publisher, 'publisher')
  if (!isQualifiedHtml(publisher) || !hasPublisherDeclaration(publisher.html)) {
    throw firstPartyFailure(SOURCE, 'Official Snapdeal homepage identity or active Careers link changed')
  }
  publisherVerified = true

  const company = await read(LINKEDIN_COMPANY)
  if (accessBoundary(company)) return held(company, 'linkedin-company')
  if (!isQualifiedHtml(company) || !hasLinkedInDeclaration(company.html)) {
    throw firstPartyFailure(SOURCE, 'Official Snapdeal LinkedIn identity or active See jobs declaration changed')
  }
  companyVerified = true

  return held(await read(DECLARED_LINKEDIN_JOBS), 'linkedin-jobs')
}
