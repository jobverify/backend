import { isDeepStrictEqual } from 'node:util'

import { createDeclaredJobFeedScraper } from '../../scraper-support/native-sources/declaredJobFeeds/nativeCareers.js'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { US_STATES } from '../../scraper-support/utils/greenhouseWorksiteCountry.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const perforceProducts = [
  ['QAC', /\bjoin our Static Analysis team in India\b/i],
  ['ALM', /\bas a member of the ALM Engineering team\b/i],
  ['Puppet', /\bas an engineer at Puppet by Perforce\b/i],
  ['Akana', /\bresolution to Perforce['’]s Akana product\b/i],
]
const productPage = 'https://www.perforce.com/products/delphix'
const productPath = new URL(productPage).pathname
const careersPage = 'https://www.perforce.com/careers'
const currentProductTitle = 'Test Data Software for AI-Driven Delivery | Perforce Delphix'
const currentProductHeading = 'Perforce Delphix: Trusted Test Data for AI-Driven Software Delivery'
const stateNames = new Set(Object.values(US_STATES))

function verifiedPublisher(phase) {
  if (!phase?.qualified) return false
  const brand = phase.originalIdentityPages?.[0]
  const employer = phase.originalPrimaryPages?.[0]
  if (brand?.url !== productPage || brand.status !== 200 || !brand.originalText
    || employer?.url !== careersPage || employer.status !== 200 || !employer.originalText) return false
  const document = readNativeDocument(brand.originalText)
  const careers = readNativeDocument(employer.originalText)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  return isDeepStrictEqual(activeHead(brand.originalText).titles, [currentProductTitle])
    && isDeepStrictEqual(canonical, [productPage])
    && document.nodes(node => node.tag === 'h1' && document.text(node) === currentProductHeading).length === 1
    && careers.nodes(node => node.tag === 'a' && [productPath, productPage].includes(node.attrs.href)
      && /\bDelphix\b/.test(careers.text(node))).length > 0
}

function pairedUsCountry(role) {
  const native = role.sourceNativeRecord
  const index = role.sourceNativeListingRecord
  const hosted = role.sourceNativeJobPosting
  const localities = native?.categories?.allLocations
  if (native?.country !== 'US' || index?.country !== 'US' || !Array.isArray(localities) || localities.length < 2
    || !isDeepStrictEqual(localities, index.categories?.allLocations) || !localities.includes(native.categories.location)
    || !Array.isArray(hosted?.jobLocation) || hosted.applicantLocationRequirements != null) return null

  const published = hosted.jobLocation.map(place => place?.address)
  if (published.some(address => !address || address.addressCountry != null && nativeCountryName(address.addressCountry) !== 'United States')
    || !isDeepStrictEqual(new Set(localities), new Set(published.map(address => address.addressLocality)))) return null
  const stateQualified = localities.every(locality => {
    if (typeof locality !== 'string') return false
    const match = locality.match(/^[\p{L}][\p{L} .'-]*,\s*([A-Z]{2})$/u)
    return stateNames.has(locality) || (match && Object.hasOwn(US_STATES, match[1]))
  })
  return stateQualified ? 'United States' : null
}

function roleScope(role) {
  if (!role?.sourceCurrentNativePostingIdentityQualified || !role.sourceNativeDetailQualified
    || !role.jobDescription || role.sourceNativeCountryConflict) return null
  const country = role.sourceCountryScopeUnresolved ? pairedUsCountry(role) : nativeCountryName(role.country)
  if (!country) return null
  if (country !== 'India') return { country, product: null }
  const product = role.sourceBrandScopeQualified ? 'Delphix'
    : perforceProducts.find(([, declaration]) => declaration.test(role.jobDescription))?.[0]
  return product ? { country, product } : null
}

export function qualifyDelphixScope(audit, jobs) {
  if (!audit || audit.countryFilter === 'Global') return null
  const { opening, closing, observations, observationHistory } = audit
  if (!verifiedPublisher(opening) || !verifiedPublisher(closing)
    || !isDeepStrictEqual(new Set(opening.nativePostIds), new Set(closing.nativePostIds))
    || observations.length !== closing.nativePostIds.length || observations.length !== closing.observedNativeRecordCount
    || observationHistory.length !== observations.length) return null

  const worksiteProofs = []
  const selected = new Set(jobs.map(job => String(job.jobId)))
  const earlier = new Map(observationHistory.map(pair => [pair.id, pair.earlier]))
  for (const role of observations) {
    const scoped = roleScope(role)
    if (!scoped || !isDeepStrictEqual(scoped, roleScope(earlier.get(role.jobId)))
      || (scoped.product === 'Delphix') !== selected.has(String(role.jobId))) return null
    worksiteProofs.push({ id: role.jobId, ...scoped })
  }
  return { worksiteProofs, delphixIndiaCount: worksiteProofs.filter(role => role.product === 'Delphix').length,
    companyGlobalTotal: null, companyIndiaTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
}

export async function runCurrentDelphix(profile, options = {}) {
  const { fetchImpl = globalThis.fetch, onAudit } = options
  const terminal = new AbortController()
  const signal = AbortSignal.any([terminal.signal, ...(options.signal ? [options.signal] : [])])
  let audit
  // Perforce’s active careers page independently publishes the current product page.
  // The former Delphix hostname is outside the current acquisition path.
  const current = { ...profile, identityPages: [productPage] }
  const jobs = await createDeclaredJobFeedScraper(current).run({ ...options, signal,
    fetchImpl: async (url, init) => {
      const reply = await fetchImpl(url, { ...init, credentials: 'omit' })
      if (isHttpAccessChallenge(reply) || [401, 403, 406, 407, 429, 451].includes(reply.status)) {
        const error = Object.assign(buildHttpError(reply, url), { abortRetries: true, lifecycleCleanupAllowed: false })
        void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
        terminal.abort(error)
        throw error
      }
      return reply
    }, onAudit: value => { audit = value },
  })
  const verified = qualifyDelphixScope(audit, jobs)
  const evidence = readInventoryEvidence(jobs)
  await onAudit?.({ ...audit, currentConfiguredScope: verified })
  signal.throwIfAborted()
  if (!verified) return jobs
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...verified, source: profile.source,
    configuredParentBoardTotal: verified.worksiteProofs.length } })
  return attachInventoryEvidence(jobs, { ...evidence, status: 'complete-inventory', firstParty: true, listingComplete: true,
    lifecycleCleanupAllowed: false, reportedTotal: verified.worksiteProofs.length, indiaFacetCount: verified.delphixIndiaCount,
    reason: 'Complete current Perforce board with verified Delphix product and India worksite scope.' })
}
