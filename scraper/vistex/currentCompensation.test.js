import assert from 'node:assert/strict'
import test from 'node:test'

import { CURRENT_INDIA, readVistexCompensation, runCurrentVistex } from './currentNative20261115.js'

const current = {
  CompensationAnnualMinimum: '240000.00', CompensationAnnualMaximum: '3498000.00',
  CompensationHourlyMinimum: '115.38', CompensationHourlyMaximum: '1681.73',
  CompensationCurrencyCode: 'INR', CompensationCurrency: 'INR',
}

test('Vistex preserves authored annual and hourly compensation strings', () => {
  assert.deepEqual(readVistexCompensation({ ...current, PayRangeCurrencyCode: 'INR' }), current)
})

test('Vistex retains the reviewed absent compensation model', () => {
  const absent = Object.fromEntries(Object.keys(current).map(field => [field, null]))
  assert.equal(readVistexCompensation(absent), null)
})

test('Vistex rejects conflicting currency or an incomplete or reversed native range', () => {
  const model = { ...current, PayRangeCurrencyCode: 'INR' }
  assert.throws(() => readVistexCompensation({ ...model, PayRangeCurrencyCode: 'USD' }), /currency evidence changed/)
  assert.throws(() => readVistexCompensation({ ...model, CompensationAnnualMaximum: null }), /range is incomplete or invalid/)
  assert.throws(() => readVistexCompensation({ ...model, CompensationHourlyMaximum: '1.00' }), /range is incomplete or invalid/)
})

test('Vistex preserves the original HTTP 200 access challenge before reading the response body', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push(url)
    assert.equal(init.credentials, 'omit')
    return { status: 200, url, headers: new Headers({ 'cf-mitigated': 'challenge', 'content-type': 'text/html' }),
      body: { getReader() { assert.fail('Challenged response body opened') }, cancel() {} } }
  }
  await assert.rejects(runCurrentVistex({ fetchImpl }), {
    httpStatus: 200, failureKind: 'blocked_or_access_denied', accessChallenge: true, abortRetries: true, lifecycleCleanupAllowed: false,
  })
  assert.deepEqual(calls, [CURRENT_INDIA])
})
