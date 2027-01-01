import { isDeepStrictEqual } from 'node:util'

import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

function authoredWorksite(post) {
  if (!post?.sourceCurrentNativePostingIdentityQualified || !post.sourceNativeDetailQualified
    || !post.sourceNativeRoleRouteQualified || post.sourceNativePostKind !== 'job' || post.sourceNativeCountryConflict) return null

  const description = post.sourceNativeContentText || ''
  const usPosition = /\bthis is (?:a|an) U\.?S\.?[ -]+based (?:remote )?position\b/i.test(description)
  if (usPosition) return post.country === 'United States' ? post.country : null
  const unspecifiedRemote = /\bthis is either a remote position or a hybrid position\b/i.test(description)
  return post.sourceCountryScopeUnresolved || unspecifiedRemote ? null : post.country
}

export function verifyPathAiWorksites(audit) {
  if (!audit) return null
  const { opening, closing, observations, observationHistory } = audit
  if (audit.countryFilter !== 'India' || !opening?.qualified || !closing?.qualified
    || !Array.isArray(observations) || !Array.isArray(observationHistory)
    || !isDeepStrictEqual(new Set(opening.nativePostIds), new Set(closing.nativePostIds))
    || observations.length !== closing.nativePostIds.length || observationHistory.length !== observations.length
    || observations.some(post => !post.sourceNativeRoleRouteQualified || !post.sourceCurrentNativePostingIdentityQualified
      || !post.sourceNativeDetailQualified || post.sourceNativePostKind !== 'job')) return null

  const earlier = new Map(observationHistory.map(pair => [String(pair.postId), pair.earlier]))
  const worksiteProofs = observations.map(post => {
    const country = authoredWorksite(post)
    return { id: post.jobId, country: country === authoredWorksite(earlier.get(post.jobId)) ? country : null }
  })
  return { worksiteProofs, configuredVacancies: worksiteProofs.length,
    unverifiedWorksiteCount: worksiteProofs.filter(row => !row.country).length,
    companyGlobalTotal: null, companyIndiaTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
}

export function attachCurrentPathAiScope(jobs, source) {
  const scope = verifyPathAiWorksites(jobs.sourceAudit)
  const expectedIndia = new Set(scope
    ? scope.worksiteProofs.filter(row => row.country === 'India').map(row => row.id)
    : jobs.filter(post => authoredWorksite(post) === 'India').map(post => post.jobId))
  const current = jobs.filter(post => post.country === 'India' && expectedIndia.has(post.jobId))
  const complete = scope?.unverifiedWorksiteCount === 0 && isDeepStrictEqual(expectedIndia, new Set(current.map(post => post.jobId)))
  const evidence = readInventoryEvidence(jobs)
  Object.defineProperties(current, { sourceAudit: { value: jobs.sourceAudit },
    nativeCollectionEvidence: { value: scope ? { ...scope, source } : jobs.nativeCollectionEvidence } })
  attachSourceObservationEvidence(current, readSourceObservationEvidence(jobs, source))
  return attachInventoryEvidence(current, { ...evidence,
    status: complete ? (current.length ? 'complete-inventory' : 'verified-empty') : 'discovery-only',
    firstParty: Boolean(scope || evidence?.firstParty), listingComplete: complete,
    reportedTotal: complete ? (current.length ? scope.configuredVacancies : 0) : null,
    indiaFacetCount: complete ? expectedIndia.size : null, lifecycleCleanupAllowed: false,
    verifiedAt: complete && !evidence?.verifiedAt ? new Date().toISOString() : evidence?.verifiedAt,
    reason: complete ? 'Complete current PathAI roster with matched published worksite countries.'
      : 'PathAI public India worksite scope remains incomplete.' })
}
