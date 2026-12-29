import assert from 'node:assert/strict'
import test from 'node:test'

import { qualifyProphecyBoard } from './currentScope.js'

const post = (jobId, country) => ({ jobId, country, sourceNativeCountries: [country],
  sourceCurrentNativePostingIdentityQualified: true, sourceNativeDetailQualified: true, sourceNativePostKind: 'job' })
const remote = () => ({ ...post('1', 'United States'), sourceCountryScopeUnresolved: true,
  sourceNativeListingRecord: { location: { name: 'United States, Remote' } } })
const prospect = () => ({ ...post('2', 'India'), title: 'Talent Community – Engineering & Product, India',
  jobDescription: 'If none of our current openings match your skills, share your profile here.', sourceNativePostKind: 'prospect' })
const audit = observations => {
  const phase = { qualified: true, nativeDepartmentHierarchyQualified: true, nativePostIds: observations.map(row => Number(row.jobId)) }
  return { countryFilter: 'India', opening: { ...phase }, closing: { ...phase }, observations,
    observationHistory: observations.map(row => ({ postId: Number(row.jobId), earlier: structuredClone(row) })) }
}

test('counts an explicitly U.S. remote job and keeps the India talent community outside vacancy counts', () => {
  const job = remote()
  const scope = qualifyProphecyBoard(audit([job, prospect()]), [job])
  assert.equal(scope.configuredVacancies, 1)
  assert.equal(scope.configuredIndiaVacancies, 0)
  assert.equal(scope.lifecycleCleanupAllowed, false)
})

test('requires the talent community’s authored future-opening declaration and the remote country constraint', () => {
  assert.equal(qualifyProphecyBoard(audit([{ ...prospect(), jobDescription: 'Join our engineering team.' }]), []), null)
  const job = remote()
  job.sourceNativeListingRecord.location.name = 'Remote'
  assert.equal(qualifyProphecyBoard(audit([job]), [job]), null)
})

test('holds an incomplete department roster or changed country across reads', () => {
  const job = post('1', 'United States')
  const current = audit([job])
  current.closing.nativeDepartmentHierarchyQualified = false
  assert.equal(qualifyProphecyBoard(current, []), null)
  current.closing.nativeDepartmentHierarchyQualified = true
  current.observationHistory[0].earlier.country = 'India'
  assert.equal(qualifyProphecyBoard(current, []), null)
})

test('requires an exact India vacancy to be present in the returned results', () => {
  const job = post('1', 'India')
  const current = audit([job])
  assert.equal(qualifyProphecyBoard(current, []), null)
  assert.equal(qualifyProphecyBoard(current, [job]).configuredIndiaVacancies, 1)
})
