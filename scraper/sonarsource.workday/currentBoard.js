import { isDeepStrictEqual } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'
import { boardLocations, qualifySonarWorksites } from './currentWorksites.js'

const SOURCE = 'sonarsource'
const CONTACT = 'https://www.sonarsource.com/company/contact/'
const CAREERS = 'https://www.sonarsource.com/company/careers/'
const BOARD = 'https://jobs.lever.co/sonarsource'
const FEED = 'https://api.lever.co/v0/postings/sonarsource?mode=json'
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const orderedLabels = labels => [...new Set(labels.map(clean).filter(Boolean))].sort((left, right) => left.localeCompare(right))
const byID = (left, right) => left.id.localeCompare(right.id)
const requireCurrent = (condition, message, details) => {
  if (!condition) throw Object.assign(new Error(`Sonar current Careers: ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false, ...details,
  })
}

function officialPage(html, url, title) {
  const original = readNativeDocument(html), doc = readVisibleNativeDocument(html, { strict: true })
  const canonicals = original.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, [title]) && isDeepStrictEqual(canonicals, [url])
    && !original.nodes(node => node.tag === 'base').length, 'the official publisher title or authority changed')
  return doc
}

function hostedCards(html) {
  const original = readNativeDocument(html), doc = readVisibleNativeDocument(html, { strict: true })
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, ['Sonar']) && !original.nodes(node => node.tag === 'base').length,
    'the current Sonar Lever board identity changed')
  const cards = doc.nodes(node => node.tag === 'div' && doc.hasClass(node, 'posting')).map(card => {
    const id = card.attrs['data-qa-posting-id']
    const links = original.nodes(node => node.tag === 'a' && doc.hasClass(node, 'posting-title'), card)
    const headings = original.nodes(node => node.attrs['data-qa'] === 'posting-name', card)
    const places = original.nodes(node => doc.hasClass(node, 'sort-by-location'), card)
    requireCurrent(UUID.test(id ?? '') && links.length === 1 && links[0].attrs.href === `${BOARD}/${id}`
      && headings.length === 1 && clean(doc.text(headings[0])) && places.length === 1, 'a visible job card has incomplete identity')
    return { id, title: clean(doc.text(headings[0])), locations: orderedLabels(doc.text(places[0]).split(' / ')) }
  }).sort(byID)
  requireCurrent(cards.length && new Set(cards.map(card => card.id)).size === cards.length, 'the visible board roster is empty or has duplicate IDs')
  return cards
}

function nativeRoster(body, cards) {
  let rows
  try { rows = JSON.parse(body) } catch { requireCurrent(false, 'the native response is not valid JSON') }
  requireCurrent(Array.isArray(rows) && rows.length === cards.length && rows.every(row => UUID.test(row?.id ?? '')
    && clean(row.text) && row.hostedUrl === `${BOARD}/${row.id}` && row.applyUrl === `${row.hostedUrl}/apply`
    && /^[A-Z]{2}$/.test(row.country ?? '') && ['onsite', 'hybrid', 'remote'].includes(row.workplaceType)
    && row.categories && (row.categories.location == null || typeof row.categories.location === 'string')
    && (row.categories.allLocations == null || Array.isArray(row.categories.allLocations)
      && row.categories.allLocations.every(place => typeof place === 'string'))),
  'the native employer envelope, posting identity or workplace fields changed')
  const ordered = rows.toSorted(byID)
  requireCurrent(ordered.every((row, position) => row.id === cards[position].id && clean(row.text) === cards[position].title
    && isDeepStrictEqual(boardLocations(row), cards[position].locations)), 'the exact hosted and native job rosters do not reconcile')
  return ordered
}

export async function runCurrentSonarSource(options = {}) {
  const roles = new Set()
  const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[CONTACT, 'html']],
    learnedURL: (url, kind) => kind === 'html' && (url === CAREERS || url === BOARD || roles.has(url)) || kind === 'json' && url === FEED })
  async function readHTML(url) {
    const packet = await reader.read(url), doc = readNativeDocument(packet.body)
    const challengeTitle = activeHead(packet.body).titles.some(title =>
      /^(?:Just a moment|Access denied|Forbidden|Attention required|Verify (?:that )?you are human)/i.test(title))
    const challengeForm = doc.nodes(node => node.tag === 'form' && (node.attrs.id === 'challenge-form'
      || /^(?:https?:\/\/[^/]+)?\/cdn-cgi\/challenge-platform\//i.test(node.attrs.action ?? ''))).length > 0
    requireCurrent(!challengeTitle && !challengeForm, 'the public source returned an active access challenge',
      { httpStatus: packet.status, requestUrl: url, accessChallenge: true, failureKind: 'blocked_or_access_denied' })
    return packet.body
  }
  async function snapshot() {
    const contact = officialPage(await readHTML(CONTACT), CONTACT, 'Contact Sonar, Formerly Sonarsource | Sonar')
    const links = contact.nodes(node => node.tag === 'a' && ['/company/careers/', CAREERS].includes(node.attrs.href))
    const businessAddresses = ['Austin, Texas', 'Geneva, Switzerland'].map(value => contact.nodes(node => node.tag === 'h3'
      && contact.hasClass(node, 'snr-locations-card-city') && contact.text(node) === value).length > 0)
    requireCurrent(links.length && businessAddresses.every(Boolean), 'the official Careers and named office declarations changed')
    reader.allow(CAREERS, 'html')
    const careers = officialPage(await readHTML(CAREERS), CAREERS, 'Careers | Sonar')
    requireCurrent(careers.nodes(node => node.tag === 'a' && node.attrs.href === BOARD).length,
      'the official Careers page no longer declares the Sonar Lever board')
    reader.allow(BOARD, 'html')
    const cards = hostedCards(await readHTML(BOARD))
    reader.allow(FEED, 'json')
    const records = nativeRoster((await reader.read(FEED)).body, cards)
    roles.clear()
    for (const row of records) roles.add(row.hostedUrl)
    const detailReads = []
    const scope = await qualifySonarWorksites(records, async row => {
      requireCurrent(detailReads.length < 16, 'current worksite checks exceed the permitted positive posting scope')
      detailReads.push(row.id)
      reader.allow(row.hostedUrl, 'html')
      return readHTML(row.hostedUrl)
    })
    return { cards, records, scope, detailReads }
  }

  try {
    const opening = await snapshot(), closing = await snapshot()
    requireCurrent(isDeepStrictEqual(opening, closing), 'the public posting roster or exact worksite evidence changed during verification')
    const mapped = await createPublishingGapAtsScraper({ source: SOURCE, companyName: 'SonarSource', companyDomain: 'sonarsource.com',
      companyCareerPage: CAREERS, atsPlatform: 'lever', boardToken: SOURCE, sourceScopeComplete: closing.scope.held.length === 0 })
      .run({ signal: options.signal, async fetchJson(url) {
        requireCurrent(url === FEED, 'mapping asked for a different Lever board')
        return closing.scope.mapped
      } })
    const evidence = readInventoryEvidence(mapped)
    const originalById = new Map(closing.records.map(row => [row.id, row]))
    const jobs = mapped.filter(job => closing.scope.proofs.get(String(job.jobId))?.sites.some(site => site.country === 'IN'))
    const complete = evidence.listingComplete && closing.scope.held.length === 0 && mapped.length === jobs.length
    for (const job of jobs) Object.assign(job, { nativeSourceRecord: structuredClone(originalById.get(String(job.jobId))),
      sourceListingComplete: complete, sourceScopeComplete: false, sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false })
    const transport = reader.stats(), count = closing.records.length
    const audit = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: count, observedVacancyCount: count,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
      nativeRecords: closing.records, transport, nativeOfficeEvidence: closing.scope.nativeOfficeEvidence,
      heldWorksites: closing.scope.held, detailReads: closing.detailReads,
      worksiteProofs: [...closing.scope.proofs].filter(([, proof]) => proof.source !== 'exact-native-posting-country') }
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { ...evidence, status: complete ? evidence.status : 'coverage-gap',
      listingComplete: complete, indiaFacetCount: complete ? evidence.indiaFacetCount : null, reportedTotal: count,
      pagesFetched: transport.requests, lifecycleCleanupAllowed: false,
      reason: complete ? 'current-sonar-lever-posting-and-worksite-roster-reconciled'
        : `current-sonar-public-roster-reconciled-worksite-scope-unresolved;${evidence.reason}` })
  } finally {
    reader.close()
  }
}
