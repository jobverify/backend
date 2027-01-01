import { isDeepStrictEqual } from 'node:util'
import { boundedDeclaredPublicGet } from '../boundedDeclaredPublicGet.js'
import { activeHead, decodeNativeEntities, extractActiveDescription, readNativeDocument } from '../../utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../utils/fetch.js'
import { isGreenhouseProspectPost } from '../../utils/greenhouseProspects.js'
import { attachInventoryEvidence } from '../../utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper } from '../../utils/publishingGapAts.js'
import { greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../utils/greenhouseLocations.js'
import { nativeLocationCountryName } from '../../shared/nativeJobPosting.js'

export const rosterText = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''

export function explicitGreenhouseWorksites(record, countryForLabel = nativeLocationCountryName) {
  if (hasUnhandledGreenhouseGeography(record)) return null
  const labels = greenhouseLocationLabels(record)
  const countries = labels.map(label => countryForLabel(label.replace(/^Remote\s*[-–]\s*/i, ''), record))
  if (!countries.length || countries.some(country => !country)
    || countries.includes('India') && countries.some(country => country !== 'India')) return null
  return [...new Set(countries)]
}

export function reconcilePublicRows(rows) {
  const byId = new Map()
  for (const row of rows) {
    if (byId.has(row.id) && !isDeepStrictEqual(byId.get(row.id), row)) throw Error('Conflicting published Greenhouse posting fields')
    byId.set(row.id, row)
  }
  return [...byId.values()].sort((left, right) => left.id - right.id)
}

export const feedPublicRow = record => ({
  id: record?.id, title: rosterText(record?.title), location: rosterText(record?.location?.name), url: record?.absolute_url,
})

export function readPublishedGreenhouseBoard(html, { board, title, heading, roleUrl, gap }) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const totals = doc.nodes(node => node.tag === 'h2').map(node => doc.text(node)).filter(text => /^\d+ jobs?$/.test(text))
  if (!isDeepStrictEqual(activeHead(html).titles, [title]) || canonical.length !== 1
    || ![board, board.replace(/^https:/, 'http:')].includes(canonical[0].attrs.href)
    || doc.nodes(node => node.tag === 'h1' && doc.text(node) === heading).length !== 1 || totals.length !== 1) {
    throw gap('hosted board identity or total changed')
  }
  const rows = doc.nodes(node => node.tag === 'a' && /\/jobs\/\d+/.test(node.attrs.href ?? '')).map(link => {
    const url = new URL(link.attrs.href, board)
    const id = Number(url.pathname.split('/').at(-1))
    const titles = doc.nodes(node => node.tag === 'p' && doc.hasClass(node, 'body--medium'), link)
    const locations = doc.nodes(node => node.tag === 'p' && doc.hasClass(node, 'body--metadata'), link)
    if (!Number.isSafeInteger(id) || id < 1 || url.href !== roleUrl(id) || titles.length !== 1 || locations.length !== 1) {
      throw gap('an active role card has no exact posting identity or location')
    }
    const badge = doc.nodes(node => node.tag === 'span' && doc.hasClass(node, 'tag-container') && doc.text(node) === 'New', titles[0])
    const name = rosterText(doc.text(titles[0]))
    return { id, title: badge.length === 1 && name.endsWith(' New') ? name.slice(0, -4) : name, location: rosterText(doc.text(locations[0])), url: url.href }
  })
  if (rows.length !== Number(totals[0].split(' ')[0]) || new Set(rows.map(row => row.id)).size !== rows.length) throw gap('hosted count does not reconcile')
  return rows
}

export async function runPairedGreenhouseRoster(provider, profile, { fetchImpl = globalThis.fetch, signal } = {}) {
  const deadline = AbortSignal.any([AbortSignal.timeout(75000), ...(signal ? [signal] : [])])
  const gap = message => Object.assign(Error(provider.companyName + ' public Greenhouse roster: ' + message), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
  let pagesFetched = 0
  async function read(url, media, fresh) {
    const packet = await boundedDeclaredPublicGet(url, { signal: deadline, timeoutMs: 15000,
      overflowError: gap('response exceeds the public read limit'),
      fetchImpl: async (address, request) => {
        const response = await fetchImpl(address, { ...request, credentials: 'omit', ...(fresh ? { cache: 'no-store' } : {}) })
        if (response.status !== 200 || response.url !== url || isHttpAccessChallenge(response)) {
          void Promise.resolve(response.body?.cancel?.()).catch(() => {})
          throw response.status !== 200 || isHttpAccessChallenge(response)
            ? Object.assign(buildHttpError(response, url), { abortRetries: true })
            : gap('unexpected public response URL')
        }
        return response
      },
    })
    if (packet.status !== 200 || packet.url !== url || !media.test(packet.headers['content-type'] ?? '')) throw gap('public response carrier changed')
    const body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
    if (/^text\/html/i.test(packet.headers['content-type'])
      && activeHead(body).titles.some(title => /^(?:just a moment|attention required|access denied|request blocked)/i.test(title))) {
      throw Object.assign(gap('publisher responded with an access challenge'), { accessChallenge: true, upstreamOutage: true })
    }
    pagesFetched++
    return body
  }
  async function snapshot(fresh) {
    const html = url => read(url, /^text\/html(?:;|$)/i, fresh)
    const json = async url => JSON.parse(await read(url, /^application\/json(?:;|$)/i, fresh))
    const script = url => read(url, /^(?:(?:text|application)\/(?:x-)?javascript|text\/html)(?:;|$)/i, fresh)
    const publisher = await profile.readPublisher({ html, json, script, gap })
    const payload = await json(profile.feed)
    const rows = payload?.jobs
    if (!Array.isArray(rows) || rows.length > 400 || rows.length !== payload.meta?.total
      || payload.hasMore === true || payload.meta.hasMore === true || payload.meta.nextCursor != null) {
      throw gap('native feed count or pagination changed')
    }
    const ids = new Set()
    const native = rows.map(record => {
      const row = feedPublicRow(record)
      if (!Number.isSafeInteger(row.id) || row.id <= 0 || ids.has(row.id) || !row.title || !row.location
        || record.company_name !== profile.employer || record.isListed === false || !profile.isPostingUrl(row)) {
        throw gap('native posting identity or publication changed')
      }
      ids.add(row.id)
      return row
    })
    if (!isDeepStrictEqual(reconcilePublicRows(native), reconcilePublicRows(publisher.rows))) throw gap('publisher and full native roster disagree')
    return { payload, publisher }
  }
  const opening = await snapshot(false)
  const closing = await snapshot(true)
  if (!isDeepStrictEqual(opening, closing)) throw gap('opening and closing native rosters disagree')
  const scoped = opening.payload.jobs.filter(record => !isGreenhouseProspectPost(record))
    .map(record => ({ record, countries: profile.worksites(record, opening.publisher) }))
  const india = scoped.filter(role => role.countries?.includes('India'))
  const unresolved = scoped.filter(role => !role.countries)
  const descriptions = new Map(india.map(({ record }) => [String(record.id),
    extractActiveDescription(decodeNativeEntities(record.content ?? ''))]))
  const jobs = await createPublishingGapAtsScraper(provider).run({ signal: deadline, fetchJson: async url => {
    if (url !== profile.feed) throw gap('shared extractor requested an undeclared route')
    return opening.payload
  } })
  const result = jobs.filter(job => descriptions.get(String(job.jobId ?? job.id)))
  for (const job of result) job.sourceDetailComplete = true
  const complete = unresolved.length === 0 && result.length === india.length
  for (const job of result) Object.assign(job, { sourceListingComplete: complete, lifecycleCleanupAllowed: false })
  Object.defineProperty(result, 'nativeCollectionEvidence', { value: {
    source: provider.source, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    configuredPostCount: opening.payload.jobs.length, configuredVacancyCount: scoped.length,
    unresolvedWorksiteIds: unresolved.map(role => role.record.id), indiaIds: india.map(role => role.record.id),
    nativeWorksiteCountries: scoped.map(role => ({ id: role.record.id, countries: role.countries })),
  } })
  return attachInventoryEvidence(result, {
    status: complete ? (result.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: profile.surface, firstParty: true, pagesFetched, listingComplete: complete, lifecycleCleanupAllowed: false,
    reportedTotal: complete && result.length === 0 ? 0 : scoped.length, indiaFacetCount: complete ? result.length : null,
    verifiedAt: new Date().toISOString(), reason: complete ? 'The published and native rosters and their India worksites reconcile'
      : 'Unqualified native worksites or India role details remain in the reconciled public roster',
  })
}
