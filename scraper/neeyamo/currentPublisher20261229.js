import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { isNativeBareCityInPublicScope } from '../../scraper-support/shared/nativeCityScope.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const SOURCE = 'neeyamo'
const COMPANY = 'Neeyamo'
export const LISTING_URL = 'https://www.neeyamo.com/careers'
const ORIGIN = new URL(LISTING_URL).origin
const ROLE_PATH = /^\/job-postings\/[a-z\d-]+\/?$/i
const gap = (message, detail = {}) => firstPartyFailure(SOURCE, message, {
  source: SOURCE, code: 'NEEYAMO_PUBLIC_PUBLISHER_GAP', sourceScopeComplete: false, failureKind: 'surface_drift_or_fail_closed', ...detail,
})

function publicRole(value) {
  if (!URL.canParse(value)) return false
  const target = new URL(value)
  return target.origin === ORIGIN && ROLE_PATH.test(target.pathname) && !target.username && !target.password && !target.search && !target.hash
}

function titleAndDocument(body, url) {
  const { titles, metas } = activeHead(body)
  const document = readNativeDocument(body)
  if (titles.some(title => /^(?:just a moment|access denied|request blocked|attention required|forbidden|log in|sign in)/i.test(title))
    || document.nodes(node => node.tag === 'form' && /^(?:challenge-form|cf-challenge-form)$/i.test(node.attrs.id ?? '')).length) {
    throw gap('Neeyamo’s public Careers returned an HTTP 200 access challenge', {
      status: 200, httpStatus: 200, requestedUrl: url, responseUrl: url,
      accessChallenge: true, failureKind: 'blocked_or_access_denied',
    })
  }
  const canonicals = document.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))
  if (titles.length !== 1 || canonicals.length !== 1 || canonicals[0].attrs.href !== url
    || !metas.some(meta => meta.property === 'og:site_name' && meta.content === COMPANY)) {
    throw gap('Neeyamo’s public publisher identity or canonical changed', { requestedUrl: url })
  }
  return { title: titles[0], document }
}

function listingCards(body) {
  const { title, document } = titleAndDocument(body, LISTING_URL)
  if (title !== 'Careers | Neeyamo') throw gap('Neeyamo’s current Careers heading changed')
  const anchors = document.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, LISTING_URL)
    && publicRole(new URL(node.attrs.href, LISTING_URL).href))
  const cards = new Map()
  for (const node of anchors) {
    const url = new URL(node.attrs.href, LISTING_URL).href
    const titles = document.nodes(child => document.hasClass(child, 'field-careers-title'), node).map(child => document.text(child))
    const labels = document.nodes(child => document.hasClass(child, 'field-careers-location'), node).map(child => document.text(child))
    if (titles.length !== 1 || labels.length !== 1 || !titles[0] || !labels[0]) {
      throw gap('Neeyamo’s native Careers role identities or workplace labels changed', { requestedUrl: LISTING_URL })
    }
    const prior = cards.get(url)
    if (prior && (prior.title !== titles[0] || prior.locationLabel !== labels[0])) throw gap('Neeyamo’s repeated role declaration disagrees')
    cards.set(url, { url, title: titles[0], locationLabel: labels[0] })
  }
  if (!cards.size || cards.size > 80) throw gap('Neeyamo’s current Careers roster is unavailable or exceeds its public bounds')
  return [...cards.values()]
}

function roleDetails(body, card, scrapedAt) {
  const { title, document } = titleAndDocument(body, card.url)
  const headings = document.nodes(node => node.tag === 'h1').map(node => document.text(node))
  const sections = document.nodes(node => document.hasClass(node, 'careers-sections'))
  if (title !== `${card.title} | Neeyamo` || headings.length !== 1 || headings[0] !== card.title || sections.length !== 1) {
    throw gap('Neeyamo’s native role identity or description section changed', { requestedUrl: card.url })
  }
  const descriptions = document.nodes(node => document.hasClass(node, 'careers-tab-pane') && /^tab-\d+$/.test(node.attrs.id ?? ''), sections[0])
  const completeText = extractActiveDescription(descriptions.map(node => document.text(node)).filter(Boolean).join('\n'))
  if (!completeText || !descriptions.length || new Set(descriptions.map(node => node.attrs.id)).size !== descriptions.length
    || /\b(?:no longer accepting applications|job (?:is )?(?:closed|expired)|position (?:is )?(?:closed|filled))\b/i.test(completeText)) {
    throw gap('Neeyamo’s active public role description changed', { requestedUrl: card.url })
  }

  const cities = document.nodes(node => document.hasClass(node, 'careers-city')).map(node => document.text(node)).filter(Boolean)
  const departments = document.nodes(node => document.hasClass(node, 'careers-department')).map(node => document.text(node)).filter(Boolean)
  const countries = document.nodes(node => document.hasClass(node, 'field--name-field-careers-location')).map(node => document.text(node)).filter(Boolean)
  if (cities.length > 1 || departments.length > 1 || countries.some(country => nativeCountryName(country) !== 'India')
    || cities.some(city => !isNativeBareCityInPublicScope(city))) {
    throw gap('Neeyamo’s active India role workplace or department needs review', { requestedUrl: card.url })
  }
  const applyLink = document.nodes(node => node.tag === 'a' && node.attrs.href === '#apply-now' && /^Apply Now!?$/i.test(document.text(node)))
  const applyTarget = document.nodes(node => node.attrs.id === 'apply-now')
  if (applyLink.length !== 1 || applyTarget.length !== 1) throw gap('Neeyamo’s published in-page application declaration changed', { requestedUrl: card.url })

  const slug = new URL(card.url).pathname.split('/').filter(Boolean).at(-1)
  const applyUrl = new URL(applyLink[0].attrs.href, card.url).href
  const city = cities[0] ?? null
  return {
    source: SOURCE, company: COMPANY, title: card.title, department: departments[0] ?? null, country: 'India',
    location: [city, 'India'].filter(Boolean).join(', '), city, jobId: slug, requisitionId: slug, sourceUrl: card.url, applyUrl, link: applyUrl,
    jobDescription: completeText, sourceDescription: completeText,
    experienceRequired: descriptions.map(node => document.text(node).match(/\b\d+\s*[-–]\s*\d+\s+years\b/i)?.[0]).find(Boolean) ?? null,
    requiredSkills: [], postingDate: null, closingDate: null,
    sourceDetailComplete: true, sourceAvailabilityVerified: true, sourceActive: true, publicRolePageFetched: true,
    sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false, applicationActionPerformed: false, scrapedAt,
  }
}

export async function runCurrentNeeyamo(options, maxJobs) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const observations = []
  let firstParty = false
  let nativeRoleCount = null
  let indiaCardCount = null
  let rosterReconciled = false
  const io = createFirstPartyDocumentReader({
    ...options,
    sourceTimeoutMs: options.sourceTimeoutMs ?? 45000,
    async fetchImpl(url, init) {
      const observation = {}
      observations.push(observation)
      const response = await fetchImpl(url, { ...init, headers: { ...init.headers, Accept: 'text/html' } })
      Object.assign(observation, { status: response.status, finalUrl: response.url, retryAfter: response.headers.get('retry-after') })
      await requireNativeHttpResponse(response, url, { context: 'Neeyamo official Careers', signal: init.signal, callerSignal: options.signal ?? null })
      return response
    },
  }, { source: SOURCE, urls: [LISTING_URL], roleURL: publicRole })
  const audit = () => {
    const stats = io.stats()
    return { source: SOURCE, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false, sourceScopeComplete: false,
      observedNativeCards: nativeRoleCount, observedIndiaCards: indiaCardCount, rosterReconciled,
      ...stats, receipts: stats.receipts.map((row, index) => ({ ...row, ...observations[index] })) }
  }
  const inventory = (reason, evidence) => normalizeInventoryEvidence({ status: 'coverage-gap', surface: LISTING_URL,
    firstParty, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: evidence.requests,
    reportedTotal: null, indiaFacetCount: null, reason })

  try {
    const opening = listingCards((await io.read(LISTING_URL)).body)
    firstParty = true
    const india = opening.filter(card => nativeCountryName(card.locationLabel) === 'India')
    nativeRoleCount = opening.length
    indiaCardCount = india.length
    const now = options.now ? options.now() : new Date()
    const scrapedAt = new Date(now).toISOString()
    const jobs = []
    for (const card of maxJobs > 0 ? india.slice(0, maxJobs) : india) {
      io.allowRole(card.url)
      jobs.push(roleDetails((await io.read(card.url)).body, card, scrapedAt))
    }
    const closing = listingCards((await io.read(LISTING_URL)).body)
    if (JSON.stringify(opening) !== JSON.stringify(closing)) throw gap('Neeyamo’s public role cards changed before roster reconciliation')
    rosterReconciled = true
    const evidence = audit()
    attachInventoryEvidence(jobs, inventory('Neeyamo’s public Careers cards establish an observed roster. Wider company vacancy coverage remains unknown.', evidence))
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: evidence, configurable: true })
    return jobs
  } catch (cause) {
    options.signal?.throwIfAborted()
    const error = cause instanceof Error ? cause : gap('Neeyamo’s official public Careers could not be read')
    const transportCode = error.cause?.code ?? (error.code === 'NEEYAMO_PUBLIC_PUBLISHER_GAP' ? null : error.code)
    const evidence = audit()
    Object.assign(error, { abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      ...(error.httpStatus == null && (transportCode || error.name === 'TimeoutError') ? {
        softFailure: true, failureKind: 'network_or_timeout', ...(transportCode ? { transportCode } : {}),
      } : {}), inventoryEvidence: inventory(error.message, evidence), nativeCollectionEvidence: evidence })
    throw error
  } finally {
    io.close()
  }
}
