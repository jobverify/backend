import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { greenhouseCountryLabels, greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { nextCareersGreenhouseFeeds } from '../../scraper-support/utils/nextCareersGreenhouseFeed.js'
import { createPublishingGapAtsScraper } from '../../scraper-support/utils/publishingGapAts.js'

export const CAREERS_URL = 'https://www.blockchain.com/en/careers'
export const DEPARTMENTS_URL = 'https://api.greenhouse.io/v1/boards/blockchain/departments'
export const JOBS_URL = 'https://boards-api.greenhouse.io/v1/boards/blockchain/jobs?content=true'
const canonical = 'https://www.blockchain.com/careers'
const board = 'https://job-boards.greenhouse.io/blockchain'
const employer = 'Blockchain.com'
const website = new URL(CAREERS_URL).origin

const reviewedOffices = new Map([
  [4555, { name: 'London', locality: 'London', location: 'London, United Kingdom', country: 'GB' }],
  [108843, { name: 'Paris', locality: 'Paris', location: 'Paris, Paris, France', country: 'FR' }],
  [83592, { name: 'Buenos Aires', locality: 'Buenos Aires', location: 'Buenos Aires, Buenos Aires, Argentina', country: 'AR' }],
  [84870, { name: 'Singapore', locality: 'Singapore', location: 'Singapore, Central, Singapore', country: 'SG' }],
  [4556, { name: 'New York City', locality: 'New York', location: 'New York, NY, United States', country: 'US' }],
  [269535, { name: 'Malta', locality: 'Malta', location: null, country: 'MT', authoredOffice: 'Malta' }],
  [212163, { name: 'Dallas', locality: 'Dallas', location: 'Dallas', country: 'US', authoredOffice: 'Dallas' }],
])

const unavailable = reason => Object.assign(new Error(`Blockchain.com current careers: ${reason}`), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

function readPublisher(html) {
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const clients = document.nodes(node => node.tag === 'script' && node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
    && /^(?:|module|(?:text|application)\/javascript)$/i.test(node.attrs.type || ''))
    .map(node => URL.canParse(node.attrs.src, CAREERS_URL) ? new URL(node.attrs.src, CAREERS_URL).href : null)
    .filter(url => url && url.startsWith(website + '/_next/static/chunks/pages/careers-'))
  if (!isDeepStrictEqual(activeHead(html).titles, ['Jobs & Careers | Blockchain']) || !isDeepStrictEqual(canonicals, [canonical])
    || document.nodes(node => /^h[1-3]$/.test(node.tag) && document.text(node) === 'Open Positions').length !== 1
    || clients.length !== 1 || !/^\/_next\/static\/chunks\/pages\/careers-[a-f\d]+\.js$/i.test(clients[0].slice(website.length))) {
    throw unavailable('The first-party careers route or the declared published client changed')
  }
  return { document, client: clients[0] }
}

function rolesByDepartment(payload) {
  const departments = payload?.departments
  if (!Array.isArray(departments) || payload.hasMore === true
    || departments.some(department => !Array.isArray(department?.jobs))) throw unavailable('The declared department inventory is incomplete')
  const roles = departments.flatMap(department => department.jobs)
  if (roles.some(role => !Number.isSafeInteger(role?.id) || role.id < 1)) throw unavailable('Invalid published role identity')
  const records = new Map(roles.map(role => [role.id, role]))
  if (records.size !== roles.length) throw unavailable('The declared departments contain duplicated role identities')
  return records
}

function officeCountries(record) {
  if (!Array.isArray(record.offices) || !record.offices.length || hasUnhandledGreenhouseGeography(record)
    || greenhouseCountryLabels(record).length) return []
  const offices = record.offices.map(office => {
    const known = reviewedOffices.get(office?.id)
    return known && office.name === known.name && office.location === known.location ? known : null
  })
  if (offices.some(office => !office)) return []

  if (typeof record.location?.name !== 'string') return []
  const localities = record.location.name.split(' or ').sort()
  if (!isDeepStrictEqual(localities, offices.map(office => office.locality).sort())) return []
  const nativeLabels = new Set([record.location.name, ...record.offices.map(office => office.location ?? office.name)])
  if (greenhouseLocationLabels(record).some(label => !nativeLabels.has(label))) return []

  // Current authored in-office terms disambiguate the reviewed office IDs with partial native addresses.
  const authoredOffices = offices.filter(office => office.authoredOffice)
  if (authoredOffices.length) {
    const description = readNativeDocument(decodeNativeEntities(record.content ?? ''))
    const lines = description.nodes(node => node.tag === 'p' || node.tag === 'li').map(node => description.text(node))
    if (authoredOffices.some(office => !lines.some(line => new RegExp(
      `^(?:This role is based in|Role based in|Based in) our ${office.authoredOffice} office(?:[,.]|\\s|$)`, 'i').test(line)))) return []
  }
  return [...new Set(offices.map(office => office.country))]
}

function reconcile(departments, payload) {
  if (!Array.isArray(payload?.jobs) || payload.meta?.total !== departments.size || payload.jobs.length !== departments.size
    || payload.hasMore === true) throw unavailable('Native and employer-declared counts do not reconcile')
  const seen = new Set()
  return payload.jobs.map(record => {
    const declared = departments.get(record?.id)
    if (!declared || seen.has(record.id) || record.company_name !== employer || declared.company_name !== employer
      || record.absolute_url !== `${board}/jobs/${record.id}` || declared.absolute_url !== record.absolute_url
      || typeof record.title !== 'string' || !record.title.trim() || declared.title !== record.title || declared.location?.name !== record.location?.name
      || record.isListed === false || isGreenhouseProspectPost(record)) throw unavailable('Publisher and native role identities do not reconcile')
    seen.add(record.id)
    return { id: record.id, location: record.location?.name ?? null, countries: officeCountries(record) }
  })
}

export async function runBlockchainBoard(provider, { fetchImpl = globalThis.fetch, signal } = {}) {
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(65000)])
  let pagesFetched = 0
  async function read(url, type) {
    const page = await boundedDeclaredPublicGet(url, { signal: deadline, timeoutMs: 12500,
      overflowError: unavailable('Declared public response exceeded the byte boundary'),
      fetchImpl: async (request, options) => {
        const reply = await fetchImpl(request, { ...options, credentials: 'omit' })
        if (reply.status !== 200 || isHttpAccessChallenge(reply) || reply.url !== url) {
          void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
          if (reply.status !== 200 || isHttpAccessChallenge(reply)) {
            throw Object.assign(buildHttpError(reply, url), { abortRetries: true, lifecycleCleanupAllowed: false })
          }
          throw unavailable('A declared public response URL changed')
        }
        return reply
      },
    })
    if (!type.test(page.headers['content-type'] ?? '')) throw unavailable('A declared public response media type changed')
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(page.bodyBase64, 'base64'))
    if (type === htmlType && (activeHead(text).titles.some(title => /^(?:just a moment|attention required|access denied|request blocked)/i.test(title))
      || /\b(?:_cf_chl_opt|challenge-form|challenge-running)\b/i.test(text))) {
      throw Object.assign(unavailable('The careers page returned an access interstitial'), {
        failureKind: 'blocked_or_access_denied', httpStatus: 200, accessChallenge: true, upstreamOutage: true,
      })
    }
    pagesFetched++
    return text
  }
  const htmlType = /^text\/html(?:;|$)/i
  const jsonType = /^application\/json(?:;|$)/i
  const opening = readPublisher(await read(CAREERS_URL, htmlType))
  const client = await read(opening.client, /^(?:application|text)\/(?:x-)?javascript(?:;|$)/i)
  if (!isDeepStrictEqual(nextCareersGreenhouseFeeds(opening.document, opening.client, client), [DEPARTMENTS_URL])) {
    throw unavailable('The current public careers client did not declare the exact department feed')
  }
  const departments = JSON.parse(await read(DEPARTMENTS_URL, jsonType))
  const native = JSON.parse(await read(JOBS_URL, jsonType))
  const qualified = reconcile(rolesByDepartment(departments), native)
  const closingDepartments = JSON.parse(await read(DEPARTMENTS_URL, jsonType))
  const closingNative = JSON.parse(await read(JOBS_URL, jsonType))
  const closing = readPublisher(await read(CAREERS_URL, htmlType))
  if (closing.client !== opening.client || !isDeepStrictEqual(nextCareersGreenhouseFeeds(closing.document, closing.client, client), [DEPARTMENTS_URL])
    || !isDeepStrictEqual(departments, closingDepartments) || !isDeepStrictEqual(native, closingNative)) {
    throw unavailable('Publisher or native roster changed during collection')
  }

  const jobs = await createPublishingGapAtsScraper({ ...provider, atsPlatform: 'greenhouse', boardToken: 'blockchain' }).run({
    signal: deadline, fetchJson: async url => {
      if (url !== JOBS_URL) throw unavailable('The native extractor requested an undeclared route')
      return native
    },
  })
  const unresolved = qualified.filter(record => !record.countries.length)
  const complete = unresolved.length === 0
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence,
    source: provider.source, configuredBoardTotal: qualified.length, qualified, companyGlobalTotal: null, companyIndiaTotal: null,
    lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: complete ? 'complete-inventory' : 'coverage-gap', surface: DEPARTMENTS_URL,
    firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: qualified.length,
    indiaFacetCount: complete ? 0 : null, verifiedAt: new Date().toISOString(),
    reason: complete ? 'Matched the published Blockchain.com department roster and native jobs with explicit foreign worksites.'
      : `Worksite country scope remains unverified for ${unresolved.length} of ${qualified.length} published roles.` })
}
