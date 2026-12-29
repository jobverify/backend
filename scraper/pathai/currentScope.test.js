import assert from 'node:assert/strict'
import test from 'node:test'

import { attachCurrentPathAiScope, verifyPathAiWorksites } from './currentScope.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const role = (jobId, content, options = {}) => ({ jobId, country: 'United States', sourceNativeContentText: content,
  sourceNativeDetailQualified: true, sourceCurrentNativePostingIdentityQualified: true, sourceNativeRoleRouteQualified: true,
  sourceNativePostKind: 'job', ...options })
const audit = observations => {
  const phase = { qualified: true, nativePostIds: observations.map(row => Number(row.jobId)) }
  return { opening: { ...phase }, closing: { ...phase }, countryFilter: 'India', observations,
    observationHistory: observations.map(post => ({ postId: Number(post.jobId), earlier: structuredClone(post) })) }
}

test('resolves the authored U.S. remote restriction and retains an unspecified remote worksite', () => {
  const us = role('1', 'This is a US based remote position.', { sourceCountryScopeUnresolved: true })
  const unknown = role('2', 'This is a remote position.', { sourceCountryScopeUnresolved: true })
  const different = role('3', 'This is either a remote position or a hybrid position based in Boston, MA.')
  const proof = verifyPathAiWorksites(audit([us, unknown, different]))
  assert.deepEqual(proof.worksiteProofs.map(item => item.country), ['United States', null, null])
  assert.equal(proof.unverifiedWorksiteCount, 2)
})

test('holds conflicting authored country and a scope change across reads', () => {
  const india = role('1', 'This is a US based remote position.', { country: 'India' })
  const changed = role('2', 'This is a US based remote position.', { sourceCountryScopeUnresolved: true })
  const current = audit([india, changed])
  current.observationHistory[1].earlier.sourceNativeContentText = 'This is a remote position.'
  assert.deepEqual(verifyPathAiWorksites(current).worksiteProofs.map(item => item.country), [null, null])
})

test('keeps an incomplete worksite roster from establishing zero India vacancies', () => {
  const us = role('1', 'This is a US based remote position.', { sourceCountryScopeUnresolved: true })
  const unknown = role('2', 'This is a remote position.', { sourceCountryScopeUnresolved: true })
  const jobs = [us, unknown]
  Object.defineProperty(jobs, 'sourceAudit', { value: audit(jobs) })
  const result = attachCurrentPathAiScope(jobs, 'pathai')
  assert.deepEqual(result.map(job => job.jobId), ['2'])
  assert.equal(readInventoryEvidence(result).status, 'discovery-only')
  assert.equal(readInventoryEvidence(result).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(result).lifecycleCleanupAllowed, false)
})
