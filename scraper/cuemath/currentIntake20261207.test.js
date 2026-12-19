import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-intake-20261207.json.gz', import.meta.url))))
function replay(change = () => {}) {
  const calls = [], seen = new Map()
  return { calls, options: { requestIntervalMs: 0, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    assert.ok(!init.body)
    const index = seen.get(url) || 0, originals = fixture.responses.filter(row => row.requestedUrl === url)
    // Initial red fixture has three actual originals and labels closing reuse.
    // After live qualification every unit read uses its own actual response.
    const packet = originals[fixture.independentlyCapturedClosing ? index : 0]
    assert.ok(packet, 'Only the actual declared publisher GET originals: ' + url)
    seen.set(url, index + 1); calls.push(url)
    const row = { ...packet, text: Buffer.from(packet.bodyBase64, 'base64').toString() }
    change(row, index)
    return Object.defineProperty(new Response(row.text, { status: row.status, headers: row.headers }), 'url', { value: row.url })
  } } }
}

test('reviewed current Cuemath client reports applicant intake as unknown vacancy inventory after both actual rounds', async () => {
  const io = replay()
  await assert.rejects(run(io.options), error => {
    assert.equal(error.name, 'CuemathNativeInventoryUnavailableError')
    assert.equal(error.failureKind, 'source_inventory_unavailable'); assert.equal(error.softFailure, true)
    const audit = error.nativeCollectionEvidence
    assert.equal(audit.nativeOpeningModel.wholeClientSHA256, '5e88510380ae272eb32be68e5a1bd141dbcb02d9f8805cc73df2fb7f31ab38cf')
    assert.equal(audit.closingNativeApplicationModelMatches, true)
    assert.equal(audit.closingVacancyInventoryMatches, false)
    assert.equal(audit.companyIndiaTotal, null); assert.equal(audit.observedVacancyCount, null)
    assert.equal(audit.verifiedEmpty, false); assert.equal(audit.applicationSubmitted, false)
    assert.equal(audit.applicantFeeOrAuthenticationPerformed, false); assert.equal(audit.lifecycleCleanupAllowed, false)
    assert.ok(audit.nativeOpeningModel.applicationConfig.openRegions.length > 0)
    return true
  })
  assert.equal(io.calls.length, 6)
  assert.deepEqual([...new Set(io.calls)], ['https://tutorhiring.cuemath.com/', 'https://tutorhiring.cuemath.com/apply', 'https://tutorhiring.cuemath.com/coach-signup/app.js'])
})

test('another unreviewed executable change remains a parser error', async () => {
  const io = replay(row => { if (row.url.endsWith('/app.js')) row.text += ';globalThis.unreviewedEligibility=true;' })
  await assert.rejects(run(io.options), error => error.failureKind === 'parser_or_contract_error')
  assert.equal(io.calls.length, 3)
})

test('changed closing eligibility or application degree config remains a material contract failure', async () => {
  const io = replay((row, index) => { if (row.url.endsWith('/apply') && index === 1) row.text = row.text.replace('Science — Mathematics', 'Unreviewed mandatory degree') })
  await assert.rejects(run(io.options), /closing/)
})

test('observed access denial stops the intake read without retries or alternative interfaces', async () => {
  let calls = 0
  await assert.rejects(run({ requestIntervalMs: 0, fetchImpl: async url => {
    calls++; return Object.defineProperty(new Response('Denied', { status: 429 }), 'url', { value: url })
  } }), error => error.failureKind === 'blocked_or_access_denied' && error.httpStatus === 429)
  assert.equal(calls, 1)
})
