import { isDeepStrictEqual } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { NATIVE_INDIA_LOCATION } from '../../scraper-support/utils/greenhouseLocations.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE = 'plaid'
const CAREERS = 'https://plaid.com/careers/'
const BOARD = 'https://jobs.ashbyhq.com/plaid'
const FEED = 'https://api.ashbyhq.com/posting-api/job-board/plaid'
const KEY = /^(?:[a-z0-9][a-z0-9-]*\/){1,3}[a-z0-9][a-z0-9-]*$/
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const siteSet = places => [...new Set(places.map(clean))].sort()
const byID = (left, right) => left.id.localeCompare(right.id)
const canonical = doc => doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
const requireCurrent = (condition, message) => {
  if (!condition) throw Object.assign(new Error(`Plaid current Careers: ${message}`), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
}
const parseJSON = value => {
  try { return JSON.parse(value) } catch { return null }
}

function publishedRoles(html) {
  const doc = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true })
  const lists = visible.nodes(node => node.tag === 'section' && node.attrs.id === 'search')
  requireCurrent(isDeepStrictEqual(activeHead(html).titles, ['Plaid Careers: Explore jobs | Plaid'])
    && isDeepStrictEqual(canonical(doc), [CAREERS]) && !doc.nodes(node => node.tag === 'base').length
    && lists.length === 1 && visible.nodes(node => node.tag === 'a' && node.attrs.href === '#search' && visible.text(node) === 'See open roles').length,
  'the employer or active role section changed')
  const scripts = doc.nodes(node => node.tag === 'script' && node.attrs.id === '__NEXT_DATA__' && node.attrs.type === 'application/json')
  const model = scripts.length === 1 ? parseJSON(scripts[0].raw) : null
  const components = model?.props?.pageProps?.fields?.components
  const widgets = Array.isArray(components) ? components.filter(component => component?.sys?.contentType?.sys?.id === 'placeholder'
    && Array.isArray(component.fields?.jobsData)) : []
  requireCurrent(model?.page === '/[...id]' && isDeepStrictEqual(model?.query?.id, ['careers']) && widgets.length === 1,
    'the first-party role list declaration changed')
  const rows = widgets[0].fields.jobsData, root = lists[0]
  const officeSelectors = doc.nodes(node => node.tag === 'select', root).map(node => doc.nodes(child => child.tag === 'option', node))
    .filter(options => options.some(option => option.attrs.value === '' && doc.text(option) === 'All locations'))
  requireCurrent(officeSelectors.length === 1 && officeSelectors[0].every(option => option.attrs.value === '' || !Object.hasOwn(option.attrs, 'selected')),
    'the employer location selector is not in its all-location state')
  const labels = new Set(officeSelectors[0].map(option => clean(option.attrs.value)))
  const cards = new Map(), openingLink = node => node.tag === 'a' && node.attrs.href?.startsWith('/careers/openings/')
  for (const card of doc.nodes(node => node.tag === 'li' && doc.nodes(openingLink, node).length, root)) {
    const links = doc.nodes(openingLink, card)
    const titles = doc.nodes(node => node.tag === 'p' && node.attrs['data-text-node'] === 'p', card)
    const locations = doc.nodes(node => node.tag === 'p' && node.attrs['data-text-node'] === 'p4', card)
    requireCurrent(links.length === 1 && doc.text(links[0]) === 'See role' && titles.length === 1 && locations.length === 1
      && !cards.has(links[0].attrs.href), 'an active role card has incomplete or duplicate identity')
    cards.set(links[0].attrs.href, { title: doc.text(titles[0]), sites: siteSet(doc.text(locations[0]).split(',')) })
  }
  requireCurrent(rows.length && cards.size === rows.length && doc.nodes(openingLink, root).length === cards.size
    && new Set(rows.map(row => row?.id)).size === rows.length && new Set(rows.map(row => row?.key)).size === rows.length,
  'the visible cards and first-party posting list do not reconcile')
  return rows.map(row => {
    requireCurrent(UUID.test(row?.id ?? '') && KEY.test(row?.key ?? '') && clean(row.title) && clean(row.department)
      && Array.isArray(row.locations) && row.locations.length && row.locations.every(site => clean(site) && labels.has(clean(site))),
    'a first-party posting has incomplete identity or locations')
    const path = `/careers/openings/${row.key}/`, sites = siteSet(row.locations), title = clean(row.title)
    const card = cards.get(path)
    requireCurrent(card?.title === title && isDeepStrictEqual(card.sites, sites), 'a visible card disagrees with its first-party posting')
    return { id: row.id, url: new URL(path, CAREERS).href, title, department: clean(row.department), sites }
  })
}

function proveRole(html, role) {
  const doc = readNativeDocument(html), visible = readVisibleNativeDocument(html, { strict: true })
  const models = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .map(node => parseJSON(node.raw)).filter(model => model?.['@type'] === 'JobPosting')
  const posting = models[0], employer = posting?.hiringOrganization, applyUrl = `${BOARD}/${role.id}/application`
  requireCurrent(isDeepStrictEqual(canonical(doc), [role.url]) && !doc.nodes(node => node.tag === 'base').length
    && models.length === 1 && employer?.name === 'Plaid' && employer['@id'] === 'https://plaid.com/#organization'
    && clean(posting.title) === role.title && isDeepStrictEqual(visible.nodes(node => node.tag === 'h1').map(visible.text), [role.title])
    && visible.nodes(node => node.tag === 'a' && node.attrs.href === applyUrl && /^Apply\b/i.test(visible.text(node))).length,
  'a linked role no longer proves the employer and exact Ashby posting')
  const places = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation]
  const sites = places.map(place => ({ location: clean(place?.address?.addressLocality), country: clean(place?.address?.addressCountry) }))
  requireCurrent(isDeepStrictEqual(siteSet(sites.map(site => site.location)), role.sites)
    && new Set(sites.map(site => JSON.stringify(site))).size === role.sites.length, 'a linked role disagrees with the published worksites')
  return { ...role, applyUrl, sites, description: posting.description, datePosted: clean(posting.datePosted) || null }
}

function readNativeInventory(body) {
  const payload = parseJSON(body), records = payload?.jobs
  requireCurrent(!publicAtsInventoryError(payload) && payload?.apiVersion === '1' && Array.isArray(records)
    && payload.hasMore !== true && [payload.next, payload.nextPage, payload.nextCursor].every(value => value == null),
  'the native posting envelope is incomplete')
  requireCurrent(records.every(record => UUID.test(record?.id ?? '') && typeof record.isListed === 'boolean'
    && (record.secondaryLocations == null || Array.isArray(record.secondaryLocations))
    && (!record.isListed || record.jobUrl === `${BOARD}/${record.id}` && record.applyUrl === `${record.jobUrl}/application`))
    && new Set(records.map(record => record.id)).size === records.length, 'the native tenant or posting identities changed')
  return { ...payload, jobs: records.toSorted(byID) }
}

const authoredCountry = site => ['United States', 'United Kingdom', 'India'].includes(site.country)
  && !/\b(?:anywhere|global|worldwide|APAC|EMEA|LATAM)\b/i.test(site.location)
  && !(site.country !== 'India' && NATIVE_INDIA_LOCATION.test(site.location))

export async function runCurrentPlaid(options = {}) {
  const owned = new Set()
  const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[CAREERS, 'html']],
    learnedURL: (url, kind) => kind === 'json' && url === FEED || kind === 'html' && owned.has(url) })
  async function snapshot() {
    const cards = publishedRoles((await reader.read(CAREERS)).body)
    owned.clear()
    for (const card of cards) owned.add(card.url)
    const prove = async card => {
      reader.allow(card.url, 'html')
      return proveRole((await reader.read(card.url)).body, card)
    }
    const witness = await prove(cards[0])
    reader.allow(FEED, 'json')
    const feed = readNativeInventory((await reader.read(FEED)).body)
    const active = new Map(feed.jobs.filter(job => job.isListed).map(job => [job.id, job]))
    const publisherOnly = cards.filter(card => !active.has(card.id))
    requireCurrent(publisherOnly.length <= 16, 'the publisher-only detail scope exceeds the bounded verification limit')
    const additional = []
    for (const card of publisherOnly) additional.push(card.id === witness.id ? witness : await prove(card))
    const overlap = cards.filter(card => active.has(card.id))
    requireCurrent(overlap.length && overlap.every(card => {
      const native = active.get(card.id)
      const sites = [native.location, ...(native.secondaryLocations ?? []).map(site => site?.location)]
      return card.title === clean(native.title) && isDeepStrictEqual(card.sites, siteSet(sites))
    }), 'the employer and native records disagree at a shared posting identity')
    return { cards: cards.toSorted(byID), feed, witness, additional: additional.toSorted(byID), overlap: overlap.length, active: active.size }
  }

  try {
    const opening = await snapshot(), closing = await snapshot()
    requireCurrent(isDeepStrictEqual(opening, closing), 'the publisher, role proofs or native records changed during verification')
    const allEmployerSitesQualified = closing.additional.every(role => role.sites.every(authoredCountry))
    const jobs = await createPublishingGapAtsScraper({ source: SOURCE, companyName: 'Plaid', companyDomain: 'plaid.com',
      companyCareerPage: CAREERS, atsPlatform: 'ashby', boardToken: 'plaid', sourceScopeComplete: allEmployerSitesQualified })
      .run({ signal: options.signal, async fetchJson(url) {
        requireCurrent(url === FEED, 'mapping asked for an unbound native feed')
        return closing.feed
      } })
    const inventory = readInventoryEvidence(jobs)
    let listingsQualified = inventory.listingComplete
    for (const role of closing.additional) {
      const site = role.sites.find(site => site.country === 'India' && authoredCountry(site))
      if (!site) continue
      if (!extractActiveDescription(role.description)) {
        listingsQualified = false
        continue
      }
      jobs.push({ source: SOURCE, company: 'Plaid', title: role.title, department: role.department, jobId: role.id, requisitionId: role.id,
        location: site.location, country: site.country, sourceUrl: role.url, applyUrl: role.applyUrl, link: role.applyUrl,
        postingDate: role.datePosted, sourceDescription: role.description, jobDescription: role.description, scrapedAt: new Date().toISOString() })
    }
    for (const job of jobs) Object.assign(job, { sourceListingComplete: listingsQualified, sourceScopeComplete: false,
      sourceCompanyWideScopeComplete: false, lifecycleCleanupAllowed: false })
    const transport = reader.stats(), observed = closing.active + closing.additional.length
    const audit = { ...jobs.nativeCollectionEvidence, source: SOURCE, recordKind: 'vacancy-rows',
      observedRecordCount: observed, observedVacancyCount: observed, sourceScopeComplete: false, companyGlobalTotal: null,
      companyIndiaTotal: null, lifecycleCleanupAllowed: false, transport, publisherCardCount: closing.cards.length,
      nativeListedCount: closing.active, sharedPostingCount: closing.overlap, additionalEmployerRoles: closing.additional,
      nativeOnlyCount: closing.active - closing.overlap }
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    return attachInventoryEvidence(jobs, { ...inventory, status: listingsQualified ? 'complete-inventory' : 'coverage-gap',
      listingComplete: listingsQualified, reportedTotal: observed, indiaFacetCount: listingsQualified ? jobs.length : null,
      pagesFetched: transport.requests, lifecycleCleanupAllowed: false,
      reason: listingsQualified ? 'current-plaid-employer-and-ashby-public-rosters-reconciled'
        : `current-plaid-public-roster-country-or-content-unresolved;${inventory.reason}` })
  } finally {
    reader.close()
  }
}
