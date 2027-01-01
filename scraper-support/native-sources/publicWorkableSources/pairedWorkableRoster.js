import { setTimeout as delay } from 'node:timers/promises'
import { boundedDeclaredPublicGet } from '../boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../shared/nativeHttpResponse.js'
import { activeHead, extractActiveDescription } from '../../utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../utils/fetch.js'
import { attachInventoryEvidence } from '../../utils/inventoryEvidence.js'
import { accountMatches, codeValid, equal, geography, markdownRows, pageIdentity, projectJob, publicURLs, text, validatePair } from './nativeData.js'

const denied = new Set([401, 402, 403, 406, 407, 429, 451])
const redirects = new Set([301, 302, 303, 307, 308])
const sorted = items => [...items].sort()
const unique = items => sorted(new Set(items))
const media = { html: /^text\/html(?:;|$)/i, json: /^application\/json(?:;|$)/i, markdown: /^text\/(?:markdown|plain)(?:;|$)/i }
const accept = { html: 'text/html', json: 'application/json', markdown: 'text/markdown,text/plain' }
const locationKey = location => JSON.stringify([
  text(location?.countryCode), text(location?.country), text(location?.city), text(location?.region),
])
const tableHeader = '| Title | Department | Location | Type | Salary | Posted | Details |'

function isEmptyMarkdownRoster(body, profile) {
  const lines = body.trim().split(/\r?\n/).filter(line => line.trim())
  const heading = '# ' + profile.companyName + ' \u2014 All Open Positions'
  if (lines.shift() !== heading) return false
  if (/^> Last updated: \d{4}-\d{2}-\d{2}$/.test(lines[0])) lines.shift()
  const [header, divider, rule, attribution] = lines
  return lines.length === 4 && header === tableHeader && /^(?:\|\s*-{3,}\s*){7}\|$/.test(divider) &&
    rule === '---' && attribution === 'Powered by [Workable](https://www.workable.com)'
}

function rosterRows(body, listing, profile, check) {
  const parsed = markdownRows(profile, body)
  const groups = new Map()
  check(!parsed.issues.length, 'The Workable Markdown roster is ambiguous.')
  check(listing?.name === profile.companyName && Array.isArray(listing.jobs) && listing.jobs.length <= 160 &&
    Object.keys(listing).every(key => ['name', 'description', 'jobs'].includes(key)), 'The full Workable widget inventory changed.')
  for (const row of listing.jobs) {
    check(codeValid(row?.shortcode), 'The Workable widget included an invalid posting ID.')
    const variants = groups.get(row.shortcode) ?? []
    variants.push(row)
    groups.set(row.shortcode, variants)
  }
  const markdown = new Map(parsed.rows.map(row => [row.id, row]))
  check(equal(sorted(groups.keys()), sorted(markdown.keys())), 'The widget and Markdown rosters disagree.')
  if (!groups.size) check(isEmptyMarkdownRoster(body, profile), 'The Workable Markdown roster does not declare a complete empty table.')
  return [...groups].sort(([left], [right]) => left.localeCompare(right)).map(([id, variants]) => {
    const peer = markdown.get(id)
    check(variants.every(row => row.title === peer.title && row.published_on === peer.published &&
      row.url === publicURLs(profile, id).generic), 'The widget and Markdown posting identities disagree.')
    return { id, peer, variants: variants.sort((left, right) =>
      locationKey(left.locations?.[0]).localeCompare(locationKey(right.locations?.[0]))) }
  })
}

function postingGeography(detail, row, profile, check) {
  const { id, peer, variants } = row
  check(detail && !detail.error && detail.success !== false && detail.ok !== false && detail.status !== 'error' &&
    detail.shortcode === id && detail.accountUid === profile.accountUid && Number.isSafeInteger(detail.id) && detail.id > 0 &&
    detail.state === 'published' && detail.approvalStatus === 'approved' && detail.isInternal === false &&
    detail.title === peer.title && typeof detail.published === 'string' &&
    Number.isFinite(Date.parse(detail.published)) && detail.published.slice(0, 10) === peer.published,
  'The public posting identity or publication disagrees with the roster.')

  const scope = geography(detail)
  const description = extractActiveDescription(detail.description) || ''
  const reviewedScope = profile.reviewPosting?.({ detail, row, scope, description, check })
  if (reviewedScope?.recordKind === 'general-application') return reviewedScope
  check(!/\b(?:candidates (?:may|can) be based anywhere in the world|this (?:role|position) is (?:open|available) (?:to candidates )?(?:globally|worldwide)|this (?:role|position) can be performed anywhere in the world)\b/i.test(description),
    'The role description declares broader worldwide eligibility.')
  if (reviewedScope) return reviewedScope

  const projected = variants.flatMap(variant => Array.isArray(variant.locations) ? variant.locations : [])
  check(!scope.unresolved && projected.length > 0 && projected.every(location => location?.hidden === false) &&
    equal(unique(projected.map(locationKey)), unique(detail.locations.map(locationKey))) &&
    (detail.location == null || detail.location.hidden !== true &&
      detail.locations.some(location => locationKey(location) === locationKey(detail.location))),
  'The listing and owned role worksites disagree or are incomplete.')
  return scope
}

export async function runPairedWorkableRoster(profile, verifyCareers, {
  fetchImpl = globalThis.fetch, signal, maxJobs = Infinity, timeoutMs = 120_000,
  now = () => new Date().toISOString(), onAudit, onRecords,
} = {}) {
  const gap = message => Object.assign(new Error(profile.companyName + ' public Workable roster: ' + message), {
    softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  })
  const check = (truth, message) => { if (!truth) throw gap(message) }
  check(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'The output role limit is invalid.')
  check(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 600_000, 'The public read deadline is invalid.')
  const observedAt = new Date(typeof now === 'function' ? now() : now).toISOString()
  const deadline = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])])
  const urls = publicURLs(profile)
  const nextRequest = new Map()
  let reads = 0
  async function read(url, type, redirectTo) {
    const host = new URL(url).hostname
    const next = nextRequest.get(host) ?? 0
    if (next > Date.now()) await delay(next - Date.now(), undefined, { signal: deadline })
    nextRequest.set(host, Date.now() + 1700)
    check(reads < 120, 'The public read budget was reached.')
    reads++
    const receipt = await boundedDeclaredPublicGet(url, {
      signal: deadline, overflowError: gap('The publisher response exceeds the public read limit.'),
      fetchImpl: async (address, init) => {
        const response = await fetchImpl(address, {
          ...init, credentials: 'omit', cache: 'no-store', headers: { ...init.headers, Accept: accept[type] },
        })
        if (!redirectTo || !redirects.has(response.status) || response.url !== address || isHttpAccessChallenge(response)) {
          await requireNativeHttpResponse(response, address, {
            context: profile.companyName + ' public Workable roster', signal: init.signal, callerSignal: signal ?? null,
          })
        }
        return response
      },
    })
    if (redirectTo) {
      check(redirects.has(receipt.status) && receipt.headers.location === redirectTo,
        'The published Workable alias no longer redirects to the expected board.')
      return
    }
    check(media[type].test(receipt.headers['content-type'] ?? ''), 'A public response returned an unexpected content type.')
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(receipt.bodyBase64, 'base64'))
  }
  const json = async url => JSON.parse(await read(url, 'json'))

  async function snapshot() {
    verifyCareers(await read(profile.careers, 'html'), check)
    if (profile.boardAliasURL) await read(profile.boardAliasURL, 'html', urls.board)
    const board = await read(urls.board, 'html')
    pageIdentity({ originalText: board, url: urls.board }, profile.companyName + ' - Current Openings', urls.board)
    const { metas } = activeHead(board)
    const subdomains = metas.filter(entry => entry.name === 'subdomain').map(entry => entry.content)
    const accounts = metas.filter(entry => entry.name === 'account').map(entry => entry.content)
    check(equal(subdomains, [profile.tenant]) && (!accounts.length || equal(accounts, [profile.accountUid])) &&
      accountMatches(profile, await json(urls.account)),
      'The Workable board and company account no longer identify the employer.')
    const listing = await json(urls.widget)
    return rosterRows(await read(profile.markdownURL, 'markdown'), listing, profile, check)
  }

  const opening = await snapshot()
  const completeRoles = []
  const observations = []
  const holds = []
  for (const entry of opening) {
    const { id, peer, variants } = entry
    const role = publicURLs(profile, id)
    try {
      const native = await json(role.ownAPI)
      const scope = postingGeography(native, entry, profile, check)
      observations.push({
        id, title: peer.title, countries: scope.countries,
        ...(scope.recordKind ? { recordKind: scope.recordKind } : {}),
        ...(scope.hiringRegion ? { hiringRegion: scope.hiringRegion } : {}),
      })
      if (!scope.countries.includes('India')) continue
      const { url } = peer
      const own = { url: role.own, originalText: await read(role.own, 'html') }
      validatePair(profile, id, variants, native, own, peer, await read(url, 'markdown'))
      const locations = scope.locations.filter(place => place.country === 'India')
      const first = locations.length === 1 ? locations[0] : null
      const job = projectJob(profile, {
        id, listingVariants: variants, originalNative: native,
        geography: {
          ...scope, country: 'India', locations, city: first?.city ?? null, state: first?.state ?? null,
          location: locations.map(place => place.location).join(' | '),
        },
      }, observedAt)
      Object.assign(job, {
        companyCareerPage: profile.careers, companyDomain: profile.domain, atsPlatform: 'workable-public-get',
        sourceNativeLocations: native.locations, nativePublicationDate: native.published, publicationDateQualified: true,
        sourceDetailComplete: true, discoveryOnly: false,
      })
      completeRoles.push(job)
    } catch (error) {
      deadline.throwIfAborted()
      if (error.accessChallenge || denied.has(error.httpStatus)) throw error
      holds.push({ id, reason: error.message })
    }
  }

  const closing = await snapshot()
  check(equal(opening, closing), 'The published Workable roster changed during collection.')
  const jobs = completeRoles.slice(0, maxJobs)
  const complete = holds.length === 0 && jobs.length === completeRoles.length
  for (const job of jobs) job.sourceListingComplete = complete
  const audit = {
    configuredPublicCount: opening.length, verifiedIndiaCount: completeRoles.length,
    observations, holds, reads, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit })
  if (onAudit) await onAudit(structuredClone(audit))
  if (onRecords) await onRecords(structuredClone(observations))
  deadline.throwIfAborted()
  return attachInventoryEvidence(jobs, {
    status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: urls.board, firstParty: true, pagesFetched: reads, listingComplete: complete, lifecycleCleanupAllowed: false,
    reportedTotal: complete ? (jobs.length ? opening.length : 0) : null,
    indiaFacetCount: complete ? jobs.length : null, verifiedAt: observedAt,
    reason: complete ? 'The published Workable rosters and owned worksites reconcile.'
      : 'The published Workable roster has unqualified roles or a limited return count.',
  })
}
