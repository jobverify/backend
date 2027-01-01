import { isDeepStrictEqual as equal } from 'node:util'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import provider from './provider.js'

const CAREERS = provider.companyCareerPage
const APPLY = new URL('/about-us/careers/apply-online', CAREERS).href
const pageTitle = 'Ray Business Technologies Careers - Discover a World of Opportunities'
const compact = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const failure = message => Object.assign(new Error('Ray Business Technologies public openings: ' + message), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})
const require = (ok, message) => { if (!ok) throw failure(message) }

function locationField(body) {
  const header = body.normalize('NFKC').slice(0, 550)
  const label = header.match(/^Location\s*[:\-]\s*|\bWork Location\s*[:\-]\s*/i)
  if (!label) return null
  const value = header.slice(label.index + label[0].length)
  const stop = value.search(/\s+(?:(?:Employment Type|Work Mode|Job Responsibilities)\s*:|Experience\b|Proven experience\b|\d+\+?\s*(?:Years?|Yrs?)\s+of\b)/i)
  return compact(stop < 0 ? value : value.slice(0, stop))
}

function mapWorksite(value) {
  const label = compact(value.replace(/\([^)]*\)|[.]+$/g, ' ').replace(/hyderbad/i, 'Hyderabad'))
  if (/^Hyderabad(?:,\s*India)?$/i.test(label)) return { label: 'Hyderabad, India', city: 'Hyderabad', country: 'India' }
  if (/^Indore(?:,\s*India)?$/i.test(label)) return { label: 'Indore, India', city: 'Indore', country: 'India' }
  if (/^India$/i.test(label)) return { label: 'India', city: null, country: 'India' }
  if (/^Philippines$/i.test(label)) return { label: 'Philippines', city: null, country: 'Philippines' }
  if (/^Plano,\s*TX$/i.test(label) && /\bU\.S\.|United States\b/i.test(value)) {
    return { label: 'Plano, TX, United States', city: 'Plano', country: 'United States' }
  }
  return null
}

function postedDate(description) {
  const label = description.match(/^Posted:\s*([A-Z][a-z]+ \d{1,2}, \d{4})\b/)?.[1]
  if (!label) return null
  const parsed = new Date(label + ' UTC')
  if (!Number.isFinite(parsed.getTime())) return null
  const formatted = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(parsed)
  return formatted === label ? parsed.toISOString().slice(0, 10) : null
}

export function readCurrentRayRoster(html) {
  const doc = readNativeDocument(html, { sourceRanges: true })
  require(equal(activeHead(html).titles, [pageTitle]) &&
    doc.nodes(node => node.tag === 'p' && doc.text(node).startsWith('Ray Business Technologies Pvt. Ltd. is an equal opportunities employer.')).length === 1,
  'The employer careers page identity changed.')
  const section = doc.nodes(node => node.attrs.id === 'careersSection')
  require(section.length === 1, 'The public openings section changed.')
  const groups = doc.nodes(node => node.attrs.id === 'accordion' && doc.hasClass(node, 'panel-group'), section[0])
  require(groups.length === 1, 'The public opening accordion changed.')
  const panels = doc.nodes(node => doc.hasClass(node, 'panel-default'), groups[0])
  require(panels.length > 0 && panels.length <= 80, 'The page exposes an invalid number of opening panels.')

  const rows = panels.map(panel => {
    const headings = doc.nodes(node => node.tag === 'h4', panel)
    const bodies = doc.nodes(node => doc.hasClass(node, 'panel-body'), panel)
    const sections = doc.nodes(node => doc.hasClass(node, 'panel-collapse'), panel)
    require(headings.length === 1 && bodies.length === 1 && sections.length === 1, 'An opening panel lacks a unique title or body.')
    const fragment = sections[0].attrs.id
    require(/^[a-z0-9_-]+$/i.test(fragment ?? '') &&
      doc.nodes(node => node.tag === 'a' && node.attrs.href === '#' + fragment &&
        node.attrs['data-toggle'] === 'collapse', panel).length === 1, 'An opening lacks its published detail control.')
    const subtitle = doc.nodes(node => node.tag === 'small', headings[0])
    require(subtitle.length <= 1, 'An opening has ambiguous experience criteria.')
    const title = compact(headings[0].children.filter(child => child !== subtitle[0])
      .map(child => typeof child === 'string' ? child : doc.text(child)).join(' '))
    require(title, 'An opening title is empty.')
    const sourceBody = html.slice(bodies[0].sourceStart, bodies[0].sourceEnd)
    const description = extractActiveDescription(sourceBody) || ''
    const rawLocation = locationField(description)
    const sites = rawLocation?.split(/\s*(?:&|;|\bor\b)\s*/i).map(mapWorksite) ?? []
    const worksites = sites.length && sites.every(Boolean) ? sites : null
    const apply = doc.nodes(node => node.tag === 'a' && node.attrs.href && doc.text(node) === 'Apply Online', bodies[0])
    const applyUrl = apply.length && apply.every(node => new URL(node.attrs.href, CAREERS).href === APPLY) ? APPLY : null
    const employment = description.normalize('NFKC').match(/\bEmployment Type\s*:\s*(Full[- ]time|Part[- ]time|Contract|Internship|Temporary)\b/i)?.[1]
    return {
      fragment, title, description, rawLocation, worksites, applyUrl,
      experience: subtitle.length ? compact(doc.text(subtitle[0]).replace(/^Experience:\s*/i, '')) || null : null,
      employment: employment ? employment.replace(/^full[- ]time$/i, 'Full-time').replace(/^part[- ]time$/i, 'Part-time') : null,
      postingDate: postedDate(description),
      detailComplete: description.length >= 180 && Boolean(applyUrl),
    }
  })
  require(new Set(rows.map(row => row.fragment)).size === rows.length, 'The public accordion contains duplicate opening identities.')
  return rows
}

export async function runCurrentRayRoster({ fetchImpl = globalThis.fetch, signal, maxJobs = Infinity, onAudit } = {}) {
  require(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0, 'The requested job limit is invalid.')
  const deadline = AbortSignal.any([AbortSignal.timeout(45000), ...(signal ? [signal] : [])])
  async function snapshot() {
    const packet = await boundedDeclaredPublicGet(CAREERS, {
      signal: deadline, overflowError: failure('The company careers page exceeded the public read limit.'),
      fetchImpl: async (url, init) => {
        const response = await fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store', headers: { ...init.headers, Accept: 'text/html' } })
        await requireNativeHttpResponse(response, url, {
          context: 'Ray Business Technologies public openings', signal: init.signal, callerSignal: signal ?? null,
        })
        return response
      },
    })
    require(/^text\/html(?:;|$)/i.test(packet.headers['content-type'] ?? ''), 'The company careers page returned an unexpected media type.')
    return readCurrentRayRoster(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64')))
  }
  const opening = await snapshot()
  require(equal(opening, await snapshot()), 'The authored vacancy roster changed during collection.')

  const eligible = opening.flatMap(row => {
    const india = row.worksites?.filter(place => place.country === 'India') ?? []
    if (!india.length || !row.detailComplete) return []
    const publish = row.postingDate ?? null
    const sourceUrl = CAREERS + '#' + row.fragment
    const legacyLocation = row.worksites.map(place => place.label).join('; ')
    return [{
      source: provider.source, company: provider.companyName, companyDomain: provider.companyDomain, atsPlatform: provider.atsPlatform,
      companyCareerPage: CAREERS, title: row.title, jobId: slug(row.title + '-' + legacyLocation),
      country: 'India', city: india.length === 1 ? india[0].city : null,
      location: india.map(place => place.label).join('; '), locations: india.map(place => place.label),
      sourceUrl, applyUrl: row.applyUrl, link: sourceUrl, applicationUrlIsGeneric: true,
      sourceNativeLocations: row.worksites, sourceNativeLocationText: row.rawLocation,
      jobDescription: row.description, employmentType: row.employment, sourceEmploymentType: row.employment,
      experienceRequired: row.experience, sourceExperienceRequired: row.experience,
      remoteStatus: /\bwork from office\b/i.test(row.rawLocation ?? '') ? 'On-site' : null,
      postingDate: publish, nativePublicationDate: publish, nativeDateUnknown: !publish,
      sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    }]
  })
  const jobs = eligible.slice(0, maxJobs)
  const held = opening.filter(row => !row.worksites || row.worksites.some(place => place.country === 'India') && !row.detailComplete)
  const complete = held.length === 0 && jobs.length === eligible.length
  for (const job of jobs) job.sourceListingComplete = complete
  const audit = {
    configuredPublicCount: opening.length, verifiedIndiaCount: eligible.length,
    unresolvedRoles: held.map(row => ({ title: row.title, fragment: row.fragment, reason: row.worksites ? 'missing-current-role-detail' : 'missing-explicit-worksite' })),
    lifecycleCleanupAllowed: false,
  }
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit })
  if (onAudit) await onAudit(structuredClone(audit))
  deadline.throwIfAborted()
  return attachInventoryEvidence(jobs, {
    status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: CAREERS, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: 2,
    reportedTotal: complete ? (jobs.length ? opening.length : 0) : null, indiaFacetCount: complete ? jobs.length : null,
    verifiedAt: new Date().toISOString(),
    reason: complete ? 'Both reads of the authored opening roster agree on its published worksites.'
      : 'The current opening roster has unqualified worksites, role details or a limited return count.',
  })
}
