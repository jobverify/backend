import assert from 'node:assert/strict'
import test from 'node:test'

import { readCurrentLastpassFeed } from './currentPublicFeed.js'

function nativeFeed({ location = 'Remote - Canada', officeCountry = 'US', officeJobId = 19 } = {}) {
  const office = { id: 21, name: officeCountry }
  const department = { id: 31, name: 'Design' }
  const role = {
    id: 19, company_name: 'LastPass', title: 'Product Designer',
    absolute_url: 'https://job-boards.greenhouse.io/lastpass/jobs/19',
    location: { name: location }, offices: [office], departments: [department],
  }
  return [{ jobs: [role], meta: { total: 1 } }, {
    offices: [{ ...office, departments: [{ ...department, jobs: [{ ...role, id: officeJobId }] }] }],
  }]
}

test('LastPass keeps supported foreign location and office disagreements distinct', () => {
  const { records } = readCurrentLastpassFeed(...nativeFeed())
  assert.equal(records.length, 1)
  assert.equal(records[0].nativeCountries, null)
  assert.deepEqual(records[0].countryScopeConflict, { locationCountries: ['Canada'], officeCountries: ['US'] })
  assert.equal(records[0].countryEvidence, 'conflicting-explicit-non-india-location-and-office-countries')
})

test('LastPass preserves matching explicit native location and office evidence', () => {
  const { records: [role] } = readCurrentLastpassFeed(...nativeFeed({ officeCountry: 'Canada' }))
  assert.deepEqual(role.nativeCountries, ['Canada'])
  assert.equal(role.countryScopeConflict, undefined)
  assert.equal(role.countryEvidence, 'current-native-country-office-and-role-id-reconciliation')
})

test('LastPass refuses a zero-India proof when either native country declaration is India', () => {
  assert.throws(() => readCurrentLastpassFeed(...nativeFeed({ location: 'Remote - India' })), /India roles require current extraction/)
  assert.throws(() => readCurrentLastpassFeed(...nativeFeed({ officeCountry: 'India' })), /India roles require current extraction/)
})

test('LastPass rejects unknown and unreviewed multi-country location disagreements', () => {
  assert.throws(() => readCurrentLastpassFeed(...nativeFeed({ location: 'Remote - North America' })), /native country unresolved/)
  assert.throws(() => readCurrentLastpassFeed(...nativeFeed({ location: 'Remote - Canada/Portugal' })), /native country conflicts/)
})

test('LastPass requires the same native role ID in the corroborating office feed', () => {
  assert.throws(() => readCurrentLastpassFeed(...nativeFeed({ officeJobId: 20 })), /office\/role identity reconciliation/)
})
