import assert from 'node:assert/strict'
import test from 'node:test'

import { createGcoreScraper, mountedNativeCountryEvidence } from './native.js'

const nativeRole = location => ({
  location: { country: 'ge', city: 'Cyprus', fullLocation: 'Cyprus, Serbia, Georgia', address: 'Poland', ...location },
  customField: [{ fieldId: 'COUNTRY', valueId: 'ge', valueLabel: 'Georgia' }],
})

test('Gcore retains the typed country, rendered countries and separate native address countries', () => {
  assert.deepEqual(mountedNativeCountryEvidence(nativeRole()), {
    primary: 'GE', rendered: ['CY', 'GE', 'RS'], countries: ['CY', 'GE', 'PL', 'RS'],
  })
})

test('Gcore retains India in either rendered or supplemental country evidence', () => {
  assert.deepEqual(mountedNativeCountryEvidence(nativeRole({ fullLocation: 'Georgia, India' })), {
    primary: 'GE', rendered: ['GE', 'IN'], countries: ['CY', 'GE', 'IN', 'PL'],
  })
  assert(mountedNativeCountryEvidence(nativeRole({ address: 'IN' })).countries.includes('IN'))
})

test('Gcore keeps an unknown rendered country or auxiliary location unresolved', () => {
  assert.equal(mountedNativeCountryEvidence(nativeRole({ fullLocation: 'Georgia, Europe' })), null)
  assert.equal(mountedNativeCountryEvidence(nativeRole({ address: 'Unknown location' })), null)
  assert.equal(mountedNativeCountryEvidence(nativeRole({ fullLocation: 'Poland' })), null)
})

test('Gcore checks native structured country metadata independently of the rendered list', () => {
  const role = nativeRole()
  role.customField[0].valueId = 'pl'
  assert.equal(mountedNativeCountryEvidence(role), null)
})

test('Gcore stops a terminal HTTP 429 before reading the entity or requesting another surface', async t => {
  let calls = 0
  let bodies = 0
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls++
    assert.deepEqual([url, init.method, init.redirect, init.credentials], ['https://gcore.com/careers', 'GET', 'manual', 'omit'])
    const response = Object.defineProperty(new Response(null, { status: 429 }), 'url', { value: url })
    response.text = async () => { bodies++; return '' }
    return response
  })
  await assert.rejects(createGcoreScraper().run(), error => error.status === 429 && error.abortRetries === true)
  assert.equal(calls, 1)
  assert.equal(bodies, 0)
})
