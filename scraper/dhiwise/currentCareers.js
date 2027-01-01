import { createPublicIO } from '../../scraper-support/native-sources/publicIO.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { PROVIDER_METADATA } from './catalog.js'

const { source, companyCareerPage, delegatedCareersUrl } = PROVIDER_METADATA
const rocketCanonical = new URL('/careers', delegatedCareersUrl).href
const publicPages = new Set([companyCareerPage, delegatedCareersUrl, rocketCanonical])
const postingPath = /^\/(?:careers?|jobs|openings|positions)\/[^/]+/i
const knownJobBoard = /^(?:jobs\.lever\.co|jobs\.ashbyhq\.com|apply\.workable\.com|(?:boards|job-boards)\.greenhouse\.io)$/i

function readCareersPage(io, page, canonical, titlePattern) {
  if (!page?.usable || !page.transportQualified) return null

  try {
    const document = readNativeDocument(page.originalText, { sourceRanges: true })
    const matches = (node, tag) => node.sourceNamespace === 'html' && node.tag === tag
    const heads = document.nodes(node => matches(node, 'head'))
    if (heads.length === 1) {
      const titles = document.nodes(node => matches(node, 'title'), heads[0])
      const links = document.nodes(node => matches(node, 'link') && node.attrs.rel === 'canonical', heads[0])
      if (titles.length === 1 && titlePattern.test(titles[0].raw)
        && links.length === 1 && links[0].attrs.href === canonical) return document
    }
  } catch (error) {
    io.issue('unreadable-careers-document', { url: page.url, message: error.message })
    return null
  }
  io.issue('unqualified-careers-document', { url: page.url })
  return null
}

function hasJobPostingSchema(document) {
  return document.nodes(node => node.sourceNamespace === 'html' && node.tag === 'script'
    && !node.attrs.src && node.attrs.type === 'application/ld+json')
    .some(node => /"@type"\s*:\s*(?:"JobPosting"|\[[^\]]*"JobPosting")/.test(node.raw))
}

function postingSignals(document, canonical) {
  if (!document) return []
  const signals = hasJobPostingSchema(document) ? [{ kind: 'job-posting-schema', url: canonical }] : []
  const publisher = new URL(canonical)
  const seen = new Set()
  for (const node of document.nodes(node => node.sourceNamespace === 'html' && node.tag === 'a' && node.attrs.href)) {
    if (!URL.canParse(node.attrs.href, canonical)) continue
    const url = new URL(node.attrs.href, canonical)
    if (url.protocol !== 'https:' || url.username || url.password) continue
    const publisherPosting = url.origin === publisher.origin && postingPath.test(url.pathname)
    if (!publisherPosting && !knownJobBoard.test(url.host)) continue
    const href = url.origin + url.pathname
    if (!seen.has(href)) signals.push({ kind: 'job-link', url: href })
    seen.add(href)
  }
  return signals
}

async function loadRocketPage(io) {
  const page = await io.load(delegatedCareersUrl)
  const location = page?.headers?.location
  if (page?.transportQualified && [301, 302, 303, 307, 308].includes(page.status)
    && location && URL.canParse(location, delegatedCareersUrl)
    && new URL(location, delegatedCareersUrl).href === rocketCanonical) return io.load(rocketCanonical)
  return page
}

export async function runCurrentCareers({ fetchPage, fetchText, signal } = {}) {
  const io = createPublicIO({ fetchPage, fetchText, signal, allowed: url => publicPages.has(url.href) })
  const publisherPage = await io.load(companyCareerPage)
  const publisher = readCareersPage(io, publisherPage, companyCareerPage, /\bDhiWise\b/i)
  const handoff = publisher?.nodes(node => node.sourceNamespace === 'html' && node.tag === 'a'
    && node.attrs.href === delegatedCareersUrl && publisher.text(node) === 'Careers').length > 0

  const rocketPage = handoff ? await loadRocketPage(io) : null
  const rocketDocument = readCareersPage(io, rocketPage, rocketCanonical, /\bCareers at Rocket\b/i)
  const signals = [...postingSignals(publisher, companyCareerPage), ...postingSignals(rocketDocument, rocketCanonical)]
  signal?.throwIfAborted()

  let reason = 'The current DhiWise careers publisher could not be verified.'
  if (publisher && !handoff) reason = 'The DhiWise careers page does not currently declare the known Rocket careers link.'
  if (handoff && !rocketDocument) reason = 'DhiWise declares the Rocket careers page, but its current public response could not be verified.'
  if (rocketDocument) reason = 'Both careers pages were read. Neither exposed an enumerable vacancy inventory.'
  if (signals.length) reason += ' Public job signals require review before any vacancies can be published.'

  const summary = {
    source,
    recordKind: 'hiring-signals',
    observedRecordCount: signals.length + Number(handoff),
    observedVacancyCount: 0,
    sourceScopeComplete: false,
    companyGlobalTotal: null,
    companyIndiaTotal: null,
    lifecycleCleanupAllowed: false,
  }
  const jobs = attachInventoryEvidence([], {
    status: 'coverage-gap',
    surface: rocketPage?.url ?? companyCareerPage,
    firstParty: Boolean(handoff ? rocketDocument : publisher),
    listingComplete: false,
    lifecycleCleanupAllowed: false,
    pagesFetched: io.rawPages.filter(page => page.usable && page.transportQualified).length,
    reason,
  })
  attachSourceObservationEvidence(jobs, summary)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...summary,
    observedAt: new Date().toISOString(),
    handoff: handoff ? delegatedCareersUrl : null,
    postingSignals: signals,
    responses: io.rawPages.map(({ url, status, transportQualified, bodySHA256 }) =>
      ({ url, status: status ?? null, transportQualified, bodySHA256: bodySHA256 ?? null })),
    issues: io.issues,
  } })
  return jobs
}
