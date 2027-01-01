import assert from 'node:assert/strict'
import test from 'node:test'

import { attachCurrentPathAiScope, verifyPathAiWorksites } from './currentScope.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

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
  const hybrid = role('4', 'This is a US based position based in Boston, MA (preferred) or remote.', { sourceCountryScopeUnresolved: true })
  const proof = verifyPathAiWorksites(audit([us, unknown, different, hybrid]))
  assert.deepEqual(proof.worksiteProofs.map(item => item.country), ['United States', null, null, 'United States'])
  assert.equal(proof.unverifiedWorksiteCount, 2)
})

test('holds conflicting authored country and a scope change across reads', () => {
  const india = role('1', 'This is a US based remote position.', { country: 'India' })
  const changed = role('2', 'This is a US based remote position.', { sourceCountryScopeUnresolved: true })
  const current = audit([india, changed])
  current.observationHistory[1].earlier.sourceNativeContentText = 'This is a remote position.'
  assert.deepEqual(verifyPathAiWorksites(current).worksiteProofs.map(item => item.country), [null, null])
})

test('keeps unresolved worksites in the audit and returns only qualified India roles', () => {
  const us = role('1', 'This is a US based remote position.', { sourceCountryScopeUnresolved: true })
  const unknown = role('2', 'This is a remote position.', { sourceCountryScopeUnresolved: true })
  const india = role('3', 'This hybrid opening is in Bengaluru, India.', { country: 'India' })
  const jobs = [us, unknown, india]
  Object.defineProperty(jobs, 'sourceAudit', { value: audit(jobs) })
  const result = attachCurrentPathAiScope(jobs, 'pathai')
  assert.deepEqual(result.map(job => job.jobId), ['3'])
  assert.equal(result.nativeCollectionEvidence.unverifiedWorksiteCount, 1)
  assert.equal(readInventoryEvidence(result).status, 'discovery-only')
  assert.equal(readInventoryEvidence(result).indiaFacetCount, null)
  assert.equal(readInventoryEvidence(result).lifecycleCleanupAllowed, false)
})

test('PathAI verifies an India zero only when every current worksite is qualified outside India', () => {
  const jobs = [role('1', 'This is a US based remote position.')]
  Object.defineProperty(jobs, 'sourceAudit', { value: audit(jobs) })
  attachInventoryEvidence(jobs, { surface: 'https://www.pathai.com/careers', firstParty: true, pagesFetched: 2 })
  const result = attachCurrentPathAiScope(jobs, 'pathai')
  assert.deepEqual(result, [])
  assert.equal(readInventoryEvidence(result).status, 'verified-empty')
  assert.equal(readInventoryEvidence(result).indiaFacetCount, 0)
})

test('PathAI excludes foreign records even when it cannot reconcile the roster', () => {
  const result = attachCurrentPathAiScope([role('1', 'Boston, Massachusetts')], 'pathai')
  assert.deepEqual(result, [])
  assert.equal(readInventoryEvidence(result).status, 'discovery-only')
})
