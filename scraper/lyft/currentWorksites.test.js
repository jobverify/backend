import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveLyftWorksites } from './currentWorksites.js'

const US = 'United States'
const office = { country: US, originalOffice: { name: 'New York Office' } }
const emea = { country: null, originalOffice: { id: 4038219002, name: 'EMEA', location: 'EMEA' } }
const place = (originalLabel, country = null) => ({ originalLabel, country })
const post = (primary, assignedOffices, country = US, description = '') => ({
  country, sourceNativeContentText: description, sourceNativeRoleRouteQualified: true,
  sourceNativeCountryEvidence: { primary, assignedOffices, typedMetadata: [] },
})

test('reviewed Lyft postal worksites agree with individually assigned US offices', () => {
  const alternatives = [place('New York, NY'), place('San Francisco, CA')]
  assert.deepEqual(resolveLyftWorksites(post(alternatives, [office])), new Set([US]))
  assert.equal(resolveLyftWorksites(post([...alternatives, place('Remote')], [office])), null)
  assert.equal(resolveLyftWorksites(post(alternatives, [office, { country: 'India' }])), null)
})

test('the known EMEA group requires explicit reviewed role worksites and matching assignment', () => {
  assert.deepEqual(resolveLyftWorksites(post([place('Athens, Greece', 'Greece')], [emea], 'Greece')), new Set(['Greece']))
  assert.equal(resolveLyftWorksites(post([place('EMEA')], [emea], 'Greece')), null)
  assert.equal(resolveLyftWorksites(post([place('Athens, Greece', 'Greece')], [emea, office], 'Greece')), null)
})

test('exceptional US assignments require the matching role wording and exact public role route', () => {
  const dallas = post([place('Dallas-Fort Worth')], [office], US, 'The expected base pay range for this position in the Dallas area is $100.')
  assert.deepEqual(resolveLyftWorksites(dallas), new Set([US]))
  assert.equal(resolveLyftWorksites({ ...dallas, sourceNativeRoleRouteQualified: false }), null)
  assert.equal(resolveLyftWorksites({ ...dallas, sourceNativeContentText: 'Remote worldwide' }), null)
  const philadelphia = { country: null, originalOffice: { id: 4057512002, name: 'Philadelphia Express Drive', location: ', , ' } }
  assert.deepEqual(resolveLyftWorksites(post([place('Philadelphia, PA')], [philadelphia], US, 'Come join our Philadelphia team full-time.')), new Set([US]))
  assert.equal(resolveLyftWorksites(post([place('Philadelphia, PA')], [philadelphia])), null)
})
