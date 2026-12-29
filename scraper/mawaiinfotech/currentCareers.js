import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const topics = ['Enterprise Architecture Specialists', 'Agile Delivery Leaders', 'Growth & Partnerships Strategists', 'Core Systems Engineering Experts']
const incomplete = { failureKind: 'coverage_gap', abortRetries: true, softFailure: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
const hold = message => Object.assign(new Error('Mawai Infotech ' + message), incomplete)

export async function readMawaiCareers(url, { fetchImpl, signal }) {
  const page = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: 15000, overflowError: hold('public careers page exceeded the body limit'),
    fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
      headers: { Accept: 'text/html,application/xhtml+xml' } }),
  })
  const response = { ...page, headers: new Headers(page.headers) }
  const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
  if (page.url !== url) throw hold('public careers response left the configured route')
  const challenge = isHttpAccessChallenge(response)
    || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\b_?cf_chl_opt\b/i.test(html)
  if (challenge || accessStatuses.has(page.status)) throw Object.assign(buildHttpError(response, url), {
    ...incomplete, accessChallenge: challenge, upstreamOutage: true, failureKind: 'blocked_or_access_denied',
  })
  if (page.status !== 200) throw Object.assign(buildHttpError(response, url), incomplete)
  if (!/^text\/html\b/i.test(page.headers['content-type'] ?? '')) throw hold('public careers response changed content type')
  return html
}

export function extractMawaiCareerAreas(html, url) {
  const document = readNativeDocument(html)
  const visible = readVisibleNativeDocument(html, { strict: true })
  const title = activeHead(html).titles
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const site = document.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name')
  const main = document.nodes(node => node.tag === 'main' && node.attrs.id === 'main')
  if (title.length !== 1 || title[0] !== 'Careers - Mawai' || canonical.length !== 1 || canonical[0].attrs.href !== url
    || site.length !== 1 || site[0].attrs.content !== 'Mawai -' || main.length !== 1
    || !visible.nodes(node => node.tag === 'h1').some(node => visible.text(node) === 'SAP Careers and Jobs at Mawai')) {
    throw hold('current careers publisher identity changed')
  }
  const otherRoutes = document.nodes(node => ['form', 'iframe'].includes(node.tag) || node.tag === 'a' && node.attrs.href, main[0])
  const postings = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && /"JobPosting"/.test(node.raw ?? ''))
  if (otherRoutes.length || postings.length || /\b(?:job code|requisition id)\s*:/i.test(document.text(main[0]))) {
    throw hold('career areas require a new public role or handoff review')
  }
  const lists = document.nodes(node => node.tag === 'div' && node.attrs.id === 'why-2' && document.hasClass(node, 'why-list'), main[0])
  if (lists.length !== 1) throw hold('current career area accordion changed')
  const controls = document.nodes(node => node.tag === 'button', lists[0])
  const visibleAreas = visible.nodes(node => node.tag === 'button' && visible.hasClass(node, 'why-item__btn')).map(visible.text)
  if (controls.length !== topics.length || visibleAreas.length !== topics.length) throw hold('current career area membership changed')
  return controls.map((control, index) => {
    const panelId = `why-2-${index}`
    const panels = document.nodes(node => node.tag === 'div' && node.attrs.id === panelId && document.hasClass(node, 'collapse'), lists[0])
    const title = document.text(control)
    if (title !== topics[index] || visibleAreas[index] !== title || control.attrs.type !== 'button'
      || control.attrs['data-bs-toggle'] !== 'collapse' || control.attrs['data-bs-target'] !== '#' + panelId
      || control.attrs['aria-controls'] !== panelId || panels.length !== 1 || !document.text(panels[0])) {
      throw hold('current career area and accordion panel no longer agree')
    }
    return title
  })
}

export function retainMawaiCareerAreas(categories, { url, source, now }) {
  const jobs = attachSourceObservationEvidence([], { source, recordKind: 'role-areas', observedRecordCount: categories.length,
    observedVacancyCount: 0, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source, categories, observedRecordCount: categories.length, observedVacancyCount: 0, sourceScopeComplete: false,
    companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: url, firstParty: true, listingComplete: false,
    pagesFetched: 1, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), lifecycleCleanupAllowed: false,
    reason: 'mawai-current-career-areas;vacancy-and-company-inventory-unverified',
  })
}
