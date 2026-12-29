import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveTailscaleWorksites } from './currentWorksites.js'

const phase = { nativeOfficeHierarchyQualified: true, originalNativeOffices: { offices: [
  { id: 4053580005, name: 'Hybrid (Toronto)', location: 'Toronto, Ontario, Canada' },
  { id: 4053186005, name: 'Hybrid (Vancouver)', location: 'Vancouver, British Columbia, Canada' },
] } }
const role = (primary, country) => ({ sourceNativeCountries: [country], sourceNativeCountryEvidence: {
  primary: [{ originalLabel: primary, country: null }], assignedOffices: [{ country }],
} })

test('reads an explicit worksite country inside a published workplace label', () => {
  assert.deepEqual(resolveTailscaleWorksites(role('Remote (San Francisco, California, United States)', 'United States'), phase),
    new Set(['United States']))
  assert.deepEqual(resolveTailscaleWorksites(role('Hybrid (London, England, United Kingdom)', 'United Kingdom'), phase),
    new Set(['United Kingdom']))
})

test('matches a Canadian locality to its exact native board office', () => {
  const post = role('Hybrid (Toronto, Ontario)', 'Canada')
  assert.deepEqual(resolveTailscaleWorksites(post, phase), new Set(['Canada']))
  assert.equal(resolveTailscaleWorksites(post, { ...phase, originalNativeOffices: { offices: [] } }), null)
})

test('preserves unknown and contradictory worksite evidence', () => {
  assert.equal(resolveTailscaleWorksites(role('Remote (APAC)', 'Canada'), phase), null)
  assert.equal(resolveTailscaleWorksites(role('Hybrid (Toronto, Ontario)', 'United States'), phase), null)
  assert.equal(resolveTailscaleWorksites(role('Remote (India, United States)', 'United States'), phase), null)
})
