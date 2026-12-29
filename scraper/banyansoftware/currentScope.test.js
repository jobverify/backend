import assert from 'node:assert/strict'
import test from 'node:test'

import { qualifyGreenhouseBoard } from '../../scraper-support/native-sources/declaredGreenhouse/configuredBoardScope.js'

const job = (jobId, countries, options = {}) => ({ jobId, sourceNativeCountries: countries, sourceNativePostKind: 'job',
  sourceCurrentNativePostingIdentityQualified: true, sourceNativeDetailQualified: true,
  country: countries.includes('India') ? 'India' : countries.length === 1 ? countries[0] : null, ...options })
const audit = observations => {
  const phase = { qualified: true, nativePostIds: observations.map(row => Number(row.jobId)), reportedNativePostCount: observations.length }
  return { countryFilter: 'India', opening: { ...phase }, closing: { ...phase }, observations,
    observationHistory: observations.map(row => ({ postId: Number(row.jobId), earlier: structuredClone(row) })) }
}

test('qualifies the configured Banyan board when every published country is verified', () => {
  const result = qualifyGreenhouseBoard(audit([job('1', ['United States', 'Canada']), job('2', ['Poland'])]), [])
  assert.equal(result.configuredIndiaVacancies, 0)
  assert.equal(result.companyGlobalTotal, null)
  assert.equal(result.companyIndiaTotal, null)
  assert.equal(result.lifecycleCleanupAllowed, false)
})

test('holds an unresolved worksite and a country change between snapshots', () => {
  assert.equal(qualifyGreenhouseBoard(audit([job('1', ['United States'], { sourceCountryScopeUnresolved: true })]), []), null)
  const current = audit([job('1', ['United States'])])
  current.observationHistory[0].earlier.sourceNativeCountries = ['India']
  assert.equal(qualifyGreenhouseBoard(current, []), null)
})

test('requires a verified India vacancy to survive the returned results', () => {
  const india = job('1', ['Canada', 'India'])
  const current = audit([india])
  assert.equal(qualifyGreenhouseBoard(current, []), null)
  assert.equal(qualifyGreenhouseBoard(current, [india]).configuredIndiaVacancies, 1)
})
