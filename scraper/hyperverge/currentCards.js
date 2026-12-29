import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'hyperverge'
const INDIA_CITIES = new Set(['bengaluru', 'bangalore', 'coimbatore', 'chennai', 'mumbai'])
const ACCESS_STATUSES = new Set([401, 403, 406, 407, 423, 429, 451])
const ACCESS_PATH = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const fail = (message, fields = {}) => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', ...fields })
const need = (condition, message) => {
  if (!condition) throw fail(message)
}

function applicationDeclaration(url) {
  if (!URL.canParse(url)) return { kind: 'invalid', url }
  const target = new URL(url)
  if (target.protocol !== 'https:' || target.username || target.password || target.hash || target.port) return { kind: 'invalid', url }
  if (target.origin === 'https://www.linkedin.com' && /^\/jobs\/view\/\d{3,14}\/?$/.test(target.pathname)) {
    return { kind: 'public-job-view', url }
  }
  if (target.origin === 'https://docs.google.com' && /^\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform\/?$/.test(target.pathname)) {
    return { kind: 'application-form', url }
  }
  return { kind: 'invalid', url }
}

function exactText(document, nodes, name) {
  need(nodes.length === 1, 'The active HyperVerge card has an ambiguous ' + name)
  const text = document.text(nodes[0])
  need(text.length > 0, 'The active HyperVerge card is missing ' + name)
  return text
}

function cardLabel(document, card, imageLabel) {
  const descriptions = document.nodes(node => node.tag === 'p', card).filter(node =>
    document.nodes(child => child.tag === 'img' && imageLabel.test(child.attrs.alt ?? ''), node).length === 1)
  need(descriptions.length === 1, 'The active HyperVerge card has an ambiguous worksite or contract label')
  return exactText(document, document.nodes(node => node.tag === 'span', descriptions[0]), 'worksite or contract label')
}

export function currentCards(html, url) {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const sections = document.nodes(node => node.tag === 'section' && node.attrs.id === 'jobOpenings')
  need(titles.length === 1 && titles[0] === 'HyperVerge Career Opportunity' && canonicals.length === 1
    && canonicals[0].attrs.href === url && sections.length === 1 && !document.nodes(node => node.tag === 'base').length,
  'The verified HyperVerge careers publisher or active jobs section changed')
  const panels = document.nodes(node => node.attrs.role === 'tabpanel' && document.hasClass(node, 'tab-pane'), sections[0])
  const navigation = document.nodes(node => node.tag === 'a' && node.attrs.role === 'tab' && typeof node.attrs['data-tab'] === 'string', sections[0])
  const panelById = new Map(panels.map(panel => [panel.attrs.id, panel]))
  const declaredTabs = navigation.map(link => link.attrs['data-tab'])
  need(declaredTabs.length > 0 && declaredTabs.every(id => id && panelById.has(id))
    && panelById.size === panels.length && new Set(declaredTabs).size === declaredTabs.length, 'The active HyperVerge jobs tabs changed')
  const cards = declaredTabs.map(id => panelById.get(id)).flatMap(panel => document.nodes(node => document.hasClass(node, 'job-col'), panel).map(card => {
    const title = exactText(document, document.nodes(node => document.hasClass(node, 'job-title'), card), 'title')
    const authoredWorksite = cardLabel(document, card, /\bjob location$/i)
    const employmentType = cardLabel(document, card, /\bjob$/i)
    const actions = document.nodes(node => node.tag === 'a' && /^Apply Now$/i.test(document.text(node)), card)
    need(actions.length === 1 && typeof actions[0].attrs.href === 'string', 'The active HyperVerge card application declaration changed')
    return { title, authoredWorksite, employmentType, declaration: applicationDeclaration(actions[0].attrs.href), tab: panel.attrs.id,
      indiaCity: INDIA_CITIES.has(authoredWorksite.toLowerCase()), explicitOtherCountry: /\bVietnam\b/i.test(title) ? 'Vietnam' : null }
  }))
  need(cards.length > 0 && cards.length <= 120, 'The active HyperVerge role count changed beyond the supported bounds')
  const unique = new Map()
  for (const { tab, ...card } of cards) {
    const key = JSON.stringify(card)
    const previous = unique.get(key)
    if (previous) previous.tabs.push(tab)
    else unique.set(key, { ...card, tabs: [tab], sourceDetailComplete: false, applicationUrlQualified: false })
  }
  return { authoredCards: cards.length, positions: [...unique.values()] }
}

export function holdHyperVergeCards(url, { positions, authoredCards }, { verifiedAt, evidence, firstParty }) {
  const jobs = attachInventoryEvidence([], {
    status: 'coverage-gap', surface: url, firstParty, listingComplete: false, lifecycleCleanupAllowed: false,
    pagesFetched: evidence?.requests ?? 1, reportedTotal: null, indiaFacetCount: null, verifiedAt,
    reason: 'HyperVerge publishes role cards and application declarations. Individually qualified role details and company vacancy totals remain unavailable.',
  })
  const observation = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: positions.length,
    observedVacancyCount: positions.length, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...observation, authoredCards, duplicateCards: authoredCards - positions.length, positions,
    openingClosingMatched: Boolean(evidence), publicRequestReceipts: evidence?.receipts ?? [], lifecycleCleanupAllowed: false,
  } })
  return jobs
}

export async function readCurrentHyperVerge(options, url) {
  const request = options.fetchImpl ?? fetch
  const reader = createFirstPartyDocumentReader({ ...options, fetchImpl: async (requested, init) => {
    const response = await request(requested, init)
    if (ACCESS_STATUSES.has(response.status) || isHttpAccessChallenge(response)
      || response.headers.get('x-vercel-mitigated') === 'challenge' || ACCESS_PATH.test(response.headers.get('location') ?? '')) {
      await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
      throw fail('Public careers access is restricted', { requestedUrl: requested, status: response.status,
        failureKind: 'blocked_or_access_denied', upstreamOutage: true })
    }
    return response
  } }, { source: SOURCE, urls: [url] })
  try {
    const opening = currentCards((await reader.read(url)).body, url)
    const closing = currentCards((await reader.read(url)).body, url)
    need(JSON.stringify(opening) === JSON.stringify(closing), 'The opening and closing HyperVerge role declarations changed')
    const timestamp = typeof options.now === 'function' ? options.now() : options.now
    reader.check()
    return holdHyperVergeCards(url, opening, { verifiedAt: timestamp ?? new Date().toISOString(), evidence: reader.stats(), firstParty: true })
  } finally {
    reader.close()
  }
}
