import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'

import { applyRetryPolicyToScraperError, classifyScraperError } from '../runner.js'
import { getRetryMetadata, withRetry } from '../utils/retry.js'
import { runNative } from '../../scraper/imtf/native.js'

test('IMTF unavailable inventory retains its native diagnosis through the runner retry policy', async () => {
  const { packets } = JSON.parse(gunzipSync(fs.readFileSync(new URL(
    '../../scraper/imtf/test-data/current-unavailable-20261129.json.gz', import.meta.url,
  ))))
  let attempts = 0
  const requests = []
  let nativeError
  await assert.rejects(withRetry(async () => {
    attempts++
    try {
      return await runNative({ transport: async url => {
        requests.push(url)
        const packet = packets.find(item => item.url === url)
        assert.ok(packet, `Unexpected request: ${url}`)
        const headers = {}
        for (const line of Buffer.from(packet.rawHeadersBase64, 'base64').toString('latin1').split(/\r?\n/)) {
          if (line.startsWith('HTTP/')) {
            for (const key of Object.keys(headers)) delete headers[key]
          } else {
            const colon = line.indexOf(':')
            if (colon > 0) headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim()
          }
        }
        return { url, status: packet.status, headers, body: Buffer.from(packet.bodyBase64, 'base64'), bodyComplete: true }
      } })
    } catch (error) {
      nativeError = error
      throw applyRetryPolicyToScraperError(error)
    }
  }, { attempts: 4, baseDelayMs: 0, label: 'imtf' }), error => {
    assert.equal(error.code, 'IMTF_NATIVE_INCOMPLETE')
    assert.equal(error.status, 302)
    assert.equal(error.softFailure, true)
    assert.equal(error.failureKind, 'upstream_inventory_unavailable')
    assert.equal(error.abortRetries, true)
    assert.equal(error.sourceScopeComplete, false)
    assert.equal(error.lifecycleCleanupAllowed, false)
    assert.equal(error.cause, nativeError)
    assert.equal(error.cause.nativeEvidence.observedListingCount, 7)
    assert.equal(error.cause.nativeEvidence.failures[0].code, 'IMTF_ROLE_NOT_FOUND')
    assert.deepEqual(getRetryMetadata(error), { attemptsUsed: 1, retries: 0, retryDelayMs: 0 })
    return true
  })
  assert.equal(attempts, 1)
  assert.deepEqual(requests, packets.map(packet => packet.url))
})

test('frozen access failures keep their evidence and stop without retrying or changing the original', async () => {
  const nativeEvidence = { source: 'recorded-source', jobs: [], cleanupAllowed: false }
  const original = Object.freeze(Object.defineProperties(new Error('Native access denied'), {
    status: { value: 403 },
    code: { value: 'NATIVE_ACCESS_DENIED' },
    nativeEvidence: { value: nativeEvidence },
    sourceScopeComplete: { value: false },
    lifecycleCleanupAllowed: { value: false },
  }))
  let attempts = 0
  await assert.rejects(withRetry(() => {
    attempts++
    throw applyRetryPolicyToScraperError(original)
  }, { attempts: 4, baseDelayMs: 0, label: 'frozen-denial' }), error => {
    assert.equal(error.status, 403)
    assert.equal(error.code, 'NATIVE_ACCESS_DENIED')
    assert.equal(error.failureKind, 'blocked_or_access_denied')
    assert.equal(error.abortRetries, true)
    assert.equal(error.lifecycleCleanupAllowed, false)
    assert.equal(error.sourceScopeComplete, false)
    assert.equal(error.cause.nativeEvidence, nativeEvidence)
    assert.equal(error.cause.cause, original)
    return true
  })
  assert.equal(attempts, 1)
  assert.equal(Object.hasOwn(original, 'softFailure'), false)
})

for (const [label, original, expectedKind] of [
  ['programming error', Object.freeze(new TypeError('Cannot read properties of undefined')), 'parser_or_contract_error'],
  ['configuration error', Object.freeze(Object.assign(new Error('Required local asset missing'), { code: 'ENOENT' })), 'configuration_error'],
]) {
  test(`a frozen ${label} remains a hard failure and stops at its first attempt`, async () => {
    let attempts = 0
    await assert.rejects(withRetry(() => {
      attempts++
      throw applyRetryPolicyToScraperError(original)
    }, { attempts: 4, baseDelayMs: 0, label }), error => {
      assert.deepEqual(classifyScraperError(error), {
        softFailure: false, upstreamOutage: false, failureKind: expectedKind,
      })
      assert.equal(error.abortRetries, true)
      assert.equal(error.cause.cause, original)
      assert.equal(error.cause.name, original.name)
      return true
    })
    assert.equal(attempts, 1)
    assert.equal(Object.hasOwn(original, 'abortRetries'), false)
  })
}

test('a frozen plain throttle still retries using its server delay hint', async () => {
  const original = Object.freeze(Object.assign(new Error('HTTP 429 Too Many Requests'), {
    status: 429, retryDelayMs: 1,
  }))
  let attempts = 0
  const jobs = await withRetry(() => {
    attempts++
    if (attempts === 1) throw applyRetryPolicyToScraperError(original)
    return []
  }, { attempts: 2, baseDelayMs: 0, label: 'frozen-throttle' })
  assert.deepEqual(jobs, [])
  assert.deepEqual(getRetryMetadata(jobs), { attemptsUsed: 2, retries: 1, retryDelayMs: 1 })
  assert.equal(attempts, 2)
  assert.equal(Object.hasOwn(original, 'abortRetries'), false)
})

test('read-only classification fields can be normalized without changing caller-owned metadata', () => {
  const original = Object.defineProperties(new Error('fetch failed'), {
    softFailure: { value: false },
    failureKind: { value: 'unclassified' },
  })
  const classified = applyRetryPolicyToScraperError(original)
  assert.equal(classified.softFailure, true)
  assert.equal(classified.failureKind, 'network_or_timeout')
  assert.equal(classified.upstreamOutage, true)
  assert.equal(classified.abortRetries, undefined)
  assert.equal(classified.cause, original)
  assert.equal(original.softFailure, false)
  assert.equal(original.failureKind, 'unclassified')
})
