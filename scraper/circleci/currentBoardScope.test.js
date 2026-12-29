import assert from 'node:assert/strict'
import test from 'node:test'

import { qualifyCircleCiBoard } from './currentBoardScope.js'

const us = 'United States'
const sanFrancisco = { id: 4005763002, name: 'San Francisco', location: 'San Francisco, California, United States' }
const remote = { id: 4031267002, name: 'Remote', location: null }
const describe = (postingId, location, office, description = '') => ({
  postingId, detail: { location: { name: location }, offices: [office] },
  nativeRoleBinding: {
    nativeVacancyQualified: true, nativeCalendarEvidence: { activePublicationQualified: true }, nativeDescriptionText: description,
    nativeIndiaEvidence: { labels: [location, office.location || office.name], explicitIndiaLabels: [], unhandledGeography: false, indiaQualified: false },
  },
})
const phase = (...models) => ({ models, corporateOnlyRoles: [], nativeOnlyPostingIds: [] })

test('CircleCI confirms both authored US restrictions in matching snapshots', () => {
  const hybrid = describe('1', 'San Francisco (Hybrid) OR New York, Remote', sanFrancisco,
    'This role is open to candidates currently residing in San Francisco, CA or New York, NY.')
  const support = describe('2', 'Remote; Remote United States', remote,
    'Support Engineer (MOUNTAIN OR CENTRAL TIME UNITED STATES) About the team.')
  support.nativeRoleBinding.nativeIndiaEvidence.labels = ['Remote', 'Remote United States']
  const snapshot = phase(hybrid, support)
  assert.deepEqual(qualifyCircleCiBoard(snapshot, snapshot), { worksiteProofs: [{ id: '1', countries: [us] },
    { id: '2', countries: [us] }], configuredIndiaVacancies: 0 })
  const withoutRestriction = describe('2', 'Remote; Remote United States', remote, 'This team works around the globe.')
  withoutRestriction.nativeRoleBinding.nativeIndiaEvidence.labels = ['Remote', 'Remote United States']
  assert.equal(qualifyCircleCiBoard(snapshot, phase(hybrid, withoutRestriction)), null)
})

test('CircleCI preserves every reviewed alternative and withholds a new structured worksite label', () => {
  const role = describe('1', 'Canada (Remote), United States (Remote), United Kingdom (Remote) Mexico City, Mexico - Hybrid', sanFrancisco)
  const snapshot = phase(role)
  assert.deepEqual(qualifyCircleCiBoard(snapshot, snapshot)?.worksiteProofs[0].countries, ['Canada', 'Mexico', 'United Kingdom', us])
  role.nativeRoleBinding.nativeIndiaEvidence.labels.push('Remote worldwide')
  assert.equal(qualifyCircleCiBoard(snapshot, snapshot), null)
})

test('CircleCI requires an exact matched roster before a scoped zero can qualify', () => {
  const regular = phase(describe('1', 'San Francisco', sanFrancisco))
  assert.equal(qualifyCircleCiBoard(regular, { ...regular, nativeOnlyPostingIds: ['2'] }), null)
})
