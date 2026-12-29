import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { greenhouseCountryLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const CAREERS_URL = 'https://careers.learnupon.com/'
export const ABOUT_URL = 'https://www.learnupon.com/about/'
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/learnupon/jobs?content=true'
const BOARD_URL = 'https://job-boards.greenhouse.io/learnupon'
const company = 'LearnUpon'
const careersTitle = 'LearnUpon Careers - Work, Learn, Have Fun!'

const publishedTitles = new Map([
  ['Customer Success Manager, Mid Market', 'Customer Success Manager, Mid-Market'],
  ['Technical Support Representative (9 month FTC)', 'Technical Support Representative'],
])
const reviewedOffices = new Map([
  [4023937002, { city: 'Philadelphia', name: 'Philadelphia', address: 'Philadelphia, Pennsylvania, United States', country: 'US' }],
  [4047354002, { city: 'Salt Lake City', name: 'Salt Lake City', address: 'Utah, United States', country: 'US' }],
  [4023565002, { city: 'Dublin', name: 'Dublin', address: 'Dublin, Dublin, Ireland', country: 'IE' }],
  [4023938002, { city: 'Sydney', name: 'Sydney Australia', address: 'Sydney, New South Wales, Australia', country: 'AU' }],
  [4023671002, { city: 'Belgrade', name: 'Belgrade', address: null, country: 'RS' }],
])

const normalized = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
const exactTitle = (html, title) => isDeepStrictEqual(activeHead(html).titles, [title])
const canonicals = document => document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
const unavailable = reason => Object.assign(new Error(`LearnUpon current careers: ${reason}`), {
  abortRetries: true, softFailure: true, failureKind: 'coverage_gap', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

function readPublisher(html) {
  const document = readNativeDocument(html)
  const programs = document.nodes(node => node.attrs.id === 'open-positions' && document.hasClass(node, 'open-pos'))
  if (!exactTitle(html, careersTitle) || !isDeepStrictEqual(canonicals(document), [CAREERS_URL]) || programs.length !== 1) {
    throw unavailable('The employer careers programme changed')
  }
  const cards = document.nodes(node => document.hasClass(node, 'job-card'), programs[0])
  const declarations = document.nodes(node => node.tag === 'a' && document.hasClass(node, 'job-card__link'), programs[0])
  if (declarations.length !== cards.length) throw unavailable('Job cards do not reconcile')
  const seen = new Set()
  const records = cards.map(card => {
    const links = document.nodes(node => node.tag === 'a' && document.hasClass(node, 'job-card__link'), card)
    const titles = document.nodes(node => node.tag === 'h5', card)
    const url = links[0]?.attrs.href
    const id = Number(url?.split('/').at(-1))
    const title = titles.length === 1 && normalized(document.text(titles[0]))
    if (links.length !== 1 || !title || !Number.isSafeInteger(id) || id < 1 || seen.has(id) || url !== `${BOARD_URL}/jobs/${id}`) {
      throw unavailable('A role card has an unverified native identity')
    }
    seen.add(id)
    return { id, url, title, nativeTitle: publishedTitles.get(title) || title, location: card.attrs['data-location'] ?? null }
  })
  return { records, aboutDeclared: document.nodes(node => node.tag === 'a' && node.attrs.href === ABOUT_URL
    && document.text(node) === 'About').length > 0 }
}

function reviewedOffice(record, card) {
  if (record.offices?.length !== 1 || hasUnhandledGreenhouseGeography(record)
    || greenhouseCountryLabels(record).length || isGreenhouseProspectPost(record)) return null
  const office = record.offices[0]
  const reviewed = reviewedOffices.get(office?.id)
  if (!reviewed || normalized(office.name) !== reviewed.name || office.location !== reviewed.address) return null
  const city = normalized(record.location?.name)
  if (city !== reviewed.city && !(reviewed.country === 'AU' && city === 'Sydney, Australia')) return null
  const expectedCardLocation = [[reviewed.city.toLowerCase().replaceAll(' ', '-'), reviewed.city]]
  let cardLocation
  try { cardLocation = JSON.parse(card.location) } catch { return null }
  return isDeepStrictEqual(cardLocation, expectedCardLocation) ? reviewed : null
}

function reconcile(publisher, payload) {
  if (!Array.isArray(payload?.jobs) || payload.hasMore === true || payload.meta?.total !== payload.jobs.length
    || payload.jobs.length !== publisher.records.length || !payload.jobs.length) return null
  const feed = new Map(payload.jobs.map(record => [record?.id, record]))
  if (feed.size !== payload.jobs.length) return null
  const records = publisher.records.map(card => {
    const record = feed.get(card.id)
    if (!record || record.company_name !== company || record.absolute_url !== card.url
      || normalized(record.title) !== card.nativeTitle || record.isListed === false) return null
    return { card, office: reviewedOffice(record, card) }
  })
  return records.every(record => record?.office) ? records : null
}

function authenticBelgradeOffice(html) {
  const document = readNativeDocument(html)
  const sections = document.nodes(node => document.hasClass(node, 'hover-cards')
    && document.nodes(child => child.tag === 'h2' && document.text(child) === 'Our Offices', node).length === 1)
  return exactTitle(html, 'About - LearnUpon') && isDeepStrictEqual(canonicals(document), [ABOUT_URL]) && sections.length === 1
    && document.nodes(node => node.tag === 'span' && document.hasClass(node, 'heading__text')
      && document.text(node) === 'Belgrade, Serbia', sections[0]).length === 1
}

function authenticBelgradeRole(html, { url, nativeTitle }) {
  const document = readNativeDocument(html)
  const heading = document.nodes(node => node.tag === 'h1').map(node => document.text(node))
  const locations = document.nodes(node => document.hasClass(node, 'job__location')).map(node => document.text(node))
  const canonical = canonicals(document)
  return exactTitle(html, `Job Application for ${nativeTitle} at LearnUpon`) && isDeepStrictEqual(heading, [nativeTitle])
    && isDeepStrictEqual(locations, ['Belgrade']) && canonical.length === 1
    && [url, url.replace(/^https:/, 'http:')].includes(canonical[0])
    && document.nodes(node => node.tag === 'p' && /\bper week in our Belgrade office[.!]?$/i.test(document.text(node))).length === 1
}

export async function runCurrentLearnUpon({ fetchImpl = globalThis.fetch, signal } = {}, recover) {
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(60000)])
  let pagesFetched = 0
  async function load(url, json = false) {
    const packet = await boundedDeclaredPublicGet(url, { signal: deadline, timeoutMs: 14000,
      overflowError: unavailable('The declared public response exceeded the byte limit'),
      fetchImpl: async (request, options) => {
        const response = await fetchImpl(request, { ...options, credentials: 'omit' })
        if (response.status !== 200 || isHttpAccessChallenge(response) || response.url !== url) {
          void Promise.resolve(response.body?.cancel?.()).catch(() => {})
          if (response.status !== 200 || isHttpAccessChallenge(response)) {
            throw Object.assign(buildHttpError(response, url), { abortRetries: true, lifecycleCleanupAllowed: false })
          }
          throw unavailable('The response URL changed')
        }
        return response
      },
    })
    const expectedType = json ? /^application\/json(?:;|$)/i : /^text\/html(?:;|$)/i
    if (!expectedType.test(packet.headers['content-type'] ?? '')) throw unavailable('The public response format changed')
    const body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
    if (!json && (activeHead(body).titles.some(title => /^(?:just a moment|attention required|access denied|request blocked)/i.test(title))
      || /\b(?:_cf_chl_opt|challenge-form|challenge-running)\b/i.test(body))) {
      throw Object.assign(unavailable('The publisher returned an access interstitial'), {
        failureKind: 'blocked_or_access_denied', httpStatus: 200, accessChallenge: true, upstreamOutage: true,
      })
    }
    pagesFetched++
    return json ? JSON.parse(body) : body
  }

  const html = await load(CAREERS_URL)
  const publisher = readPublisher(html)
  if (!publisher.records.length) throw unavailable('The current publisher has no native board declaration')
  const feed = await load(FEED_URL, true)
  const roles = reconcile(publisher, feed)
  if (!roles) return recover({ html, feed, signal: deadline })

  const belgrade = roles.filter(({ office }) => office.country === 'RS')
  if (belgrade.length) {
    if (!publisher.aboutDeclared || !authenticBelgradeOffice(await load(ABOUT_URL))) {
      throw unavailable('The published Belgrade office country could not be confirmed')
    }
    for (const { card } of belgrade) {
      if (!authenticBelgradeRole(await load(card.url), card)) throw unavailable('The exact Belgrade job worksite changed')
    }
  }
  if (!isDeepStrictEqual(feed, await load(FEED_URL, true)) || !isDeepStrictEqual(publisher, readPublisher(await load(CAREERS_URL)))) {
    throw unavailable('The current publisher or native inventory changed during collection')
  }
  const jobs = attachInventoryEvidence([], { status: 'complete-inventory', surface: FEED_URL, firstParty: true,
    listingComplete: true, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: roles.length, indiaFacetCount: 0,
    verifiedAt: new Date().toISOString(), reason: 'Matched current LearnUpon careers cards and complete Greenhouse board with verified foreign office locations.' })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { source: 'learnupon', configuredBoardTotal: roles.length,
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    roles: roles.map(({ card, office }) => ({ id: card.id, city: office.city, country: office.country })) } })
  return jobs
}
