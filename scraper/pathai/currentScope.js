import { isDeepStrictEqual } from 'node:util'

import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

function authoredWorksite(post) {
  if (!post?.sourceCurrentNativePostingIdentityQualified || !post.sourceNativeDetailQualified
    || !post.sourceNativeRoleRouteQualified || post.sourceNativePostKind !== 'job' || post.sourceNativeCountryConflict) return null

  const description = post.sourceNativeContentText || ''
  const usRemote = /\bthis is (?:a|an) U\.?S\.?[ -]+based remote position\b/i.test(description)
  if (usRemote) return post.country === 'United States' ? post.country : null
  const unspecifiedRemote = /\bthis is either a remote position or a hybrid position\b/i.test(description)
  return post.sourceCountryScopeUnresolved || unspecifiedRemote ? null : post.country
}

export function verifyPathAiWorksites(audit) {
  if (!audit) return null
  const { opening, closing, observations, observationHistory } = audit
  if (audit.countryFilter !== 'India' || !opening?.qualified || !closing?.qualified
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
  if (!scope) return jobs

  const foreign = new Set(scope.worksiteProofs.filter(row => row.country && row.country !== 'India').map(row => row.id))
  const current = jobs.filter(post => !foreign.has(post.jobId))
  const expectedIndia = new Set(scope.worksiteProofs.filter(row => row.country === 'India').map(row => row.id))
  const complete = scope.unverifiedWorksiteCount === 0 && isDeepStrictEqual(expectedIndia, new Set(current.map(post => post.jobId)))
  Object.defineProperties(current, { sourceAudit: { value: jobs.sourceAudit },
    nativeCollectionEvidence: { value: { ...scope, source } } })
  attachSourceObservationEvidence(current, readSourceObservationEvidence(jobs, source))
  return attachInventoryEvidence(current, { ...readInventoryEvidence(jobs), status: complete ? 'complete-inventory' : 'discovery-only',
    firstParty: true, listingComplete: complete, reportedTotal: complete ? scope.configuredVacancies : null,
    indiaFacetCount: complete ? expectedIndia.size : null, lifecycleCleanupAllowed: false,
    reason: complete ? 'Complete current PathAI roster with matched published worksite countries.'
      : 'Current PathAI openings reconcile across the official publisher and native feed, with incomplete India worksite scope.' })
}
