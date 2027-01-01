import { isDeepStrictEqual } from 'node:util'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const indiaUtcOffset = 330
const outsideRegions = /^(?:the )?(?:(?:EMEA|AMER)(?: or (?:EMEA|AMER))?(?: regions?)?|North America|Latin America)$/i
const utcRange = /^(?:UTC\s*)?([+-]\s*\d{1,2}(?::\d{2})?)\s*(?:to|\/)\s*(?:UTC\s*)?([+-]\s*\d{1,2}(?::\d{2})?)(?:\s*UTC)?$/i
const latinTimeZone = /^Latin American time zone\s*\(([^()]+)\)(?:\s*\(([A-Za-z ,]+)\))?(?: with the required right-to-work status)?$/i
const latinCountries = new Set(['argentina', 'brazil', 'chile', 'colombia', 'costa rica', 'mexico', 'peru'])
const requiresLocation = /\bthis role requires (?:that you are|you to be)\s+(?:currently\s+)?based (?:in|within)\s+(.+?)\s*\.?$/i

function offsetMinutes(value) {
  const [hours, minutes = '0'] = value.slice(1).trim().split(':')
  const sign = value[0] === '-' ? -1 : 1
  const limit = sign === -1 ? 12 : 14
  if (Number(minutes) > 59 || Number(hours) > limit || Number(hours) === limit && Number(minutes) !== 0) return null
  return sign * (60 * Number(hours) + Number(minutes))
}

function excludesIndiaByTimeZone(requirement) {
  const latin = latinTimeZone.exec(requirement)
  if (latin?.[2] && !latin[2].toLowerCase().split(/\s*(?:,|\bor\b)\s*/).filter(Boolean).every(place => latinCountries.has(place))) {
    return false
  }
  const offsets = (latin?.[1] ?? requirement).replaceAll('\u2212', '-')
  const match = utcRange.exec(offsets)
  if (!match || !/\bUTC\b/i.test(offsets)) return false
  const bounds = match.slice(1).map(offsetMinutes)
  return !bounds.includes(null) && (indiaUtcOffset < Math.min(...bounds) || indiaUtcOffset > Math.max(...bounds))
}

function isIndia(value) {
  return nativeCountryName(value) === 'India'
}

export function classifyOysterRole(job) {
  if (job.sourceNativeRoleDetail?.bound !== true || job.sourceCurrentNativeRoleQualified !== true ||
    job.sourceNativePosting?.isListed !== true || !job.sourceNativeAPIRecord || !job.sourceNativeBoardRecord ||
    !job.sourceNativePosting.descriptionHtml) return { scope: 'unresolved' }

  const html = job.sourceNativePosting.descriptionHtml
  if (job.title === 'Oyster Talent Community Sign Up' &&
    /\bjoin our Talent Community to be considered for future opportunities\b/i.test(extractActiveDescription(html) ?? '')) {
    return { scope: 'talent-community' }
  }
  if (job.sourceNativeAvailability?.deadlinePassed === true) return { scope: 'expired' }

  const geo = job.sourceNativeCountryEvidence
  if (!geo || geo.schemaConflict || geo.applicantConflict) return { scope: 'unresolved' }
  const doc = readNativeDocument(html)
  const locationParagraphs = doc.nodes(node => ['p', 'li'].includes(node.tag) && /^Location\s*:/i.test(doc.text(node)))
  const requirement = locationParagraphs.length === 1 ? requiresLocation.exec(doc.text(locationParagraphs[0]))?.[1] : null
  if (!requirement) return { scope: 'unresolved' }

  const applicants = job.sourceNativeApplication?.originalApplicantLocationRequirements
  const applicantCountries = (Array.isArray(applicants) ? applicants : [applicants]).map(place => place?.name)
  const hasIndiaSite = (job.sourceNativeCountryCodes ?? []).some(isIndia) || applicantCountries.some(isIndia)
  if (/^India$/i.test(requirement) && hasIndiaSite && job.country === 'India' &&
    geo.indiaWorksiteQualified === true && job.sourceNativeApplication?.nativeApplyUrl && job.jobDescription) {
    return { scope: 'india', requirement }
  }
  if (!hasIndiaSite && (outsideRegions.test(requirement) || excludesIndiaByTimeZone(requirement))) {
    return { scope: 'outside-india', requirement }
  }
  return { scope: 'unresolved', requirement }
}

function publicRosterReconciles(audit) {
  if (audit?.openingCompany?.qualified !== true || audit.closingCompany?.qualified !== true ||
    !Array.isArray(audit.issues) || audit.issues.length > 0) return false

  const openingBoard = audit.openingBoard?.jobBoard
  const closingBoard = audit.closingBoard?.jobBoard
  const openingFeed = audit.openingFeed?.jobs
  const closingFeed = audit.closingFeed?.jobs
  if (!Array.isArray(openingBoard?.jobPostings) || !Array.isArray(openingFeed) || !openingFeed.length ||
    !Array.isArray(audit.observations) ||
    !isDeepStrictEqual(openingBoard, closingBoard) || !isDeepStrictEqual(openingFeed, closingFeed)) return false

  const ids = openingFeed.map(job => job.id).sort()
  return openingFeed.every(job => job.isListed === true) && new Set(ids).size === ids.length &&
    isDeepStrictEqual(ids, openingBoard.jobPostings.map(job => job.id).sort()) &&
    isDeepStrictEqual(ids, audit.observations.map(job => job.jobId).sort())
}

export function qualifyOysterInventory(discovered, maxJobs) {
  const audit = discovered.sourceAudit
  const evidence = readInventoryEvidence(discovered)
  if (!Array.isArray(audit?.observations) || !audit.observations.length || !evidence) return discovered

  const outcomes = audit.observations.map(job => ({ job, ...classifyOysterRole(job) }))
  const unknown = new Set(outcomes.filter(row => row.scope === 'unresolved').map(row => row.job.jobId))
  const verifiedIndia = outcomes.filter(row => row.scope === 'india').map(row => row.job)
  const outsideIndia = outcomes.filter(row => row.scope === 'outside-india').length
  const reconciled = publicRosterReconciles(audit)
  const limit = Number.isSafeInteger(maxJobs) && maxJobs >= 0 ? maxJobs : Infinity
  const complete = evidence.firstParty && reconciled && unknown.size === 0 && verifiedIndia.length <= limit

  const jobs = [
    ...verifiedIndia.map(job => ({
      ...job, sourceDetailComplete: true, sourceListingComplete: complete,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })),
    ...discovered.filter(job => unknown.has(job.jobId)),
  ].slice(0, limit)
  Object.defineProperty(jobs, 'sourceAudit', { value: audit })
  const verifiedVacancies = verifiedIndia.length + outsideIndia
  if (verifiedVacancies >= jobs.length) attachSourceObservationEvidence(jobs, {
    source: 'oyster', recordKind: 'mixed', observedRecordCount: outcomes.length,
    observedVacancyCount: verifiedVacancies, sourceScopeComplete: false,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    ...jobs.nativeCollectionEvidence, source: 'oyster', sourceScopeComplete: false,
    closingInventoryMatches: reconciled, verifiedPublicVacancyCount: complete ? verifiedVacancies : null,
    outsideIndiaCount: outsideIndia, verifiedIndiaCount: verifiedIndia.length,
    talentCommunityCount: outcomes.filter(row => row.scope === 'talent-community').length,
    roles: outcomes.map(({ job, scope, requirement }) => ({ id: job.jobId, title: job.title, scope, requirement })),
    lifecycleCleanupAllowed: false,
  }, configurable: true })
  return attachInventoryEvidence(jobs, {
    ...evidence, status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    listingComplete: complete, lifecycleCleanupAllowed: false,
    reportedTotal: complete ? (jobs.length ? verifiedVacancies : 0) : null,
    indiaFacetCount: complete ? verifiedIndia.length : null,
    reason: complete ? 'The published roster reconciled and every advertised vacancy had an authored worksite requirement.'
      : 'The published roster or one of its worksite requirements could not be fully qualified.',
  })
}
