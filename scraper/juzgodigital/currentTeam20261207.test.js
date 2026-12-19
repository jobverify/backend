import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-team-20261207.json.gz', import.meta.url))))
const root = 'https://www.juzgodigital.com/', team = root + 'team/'
function replay(change = () => {}) {
  const calls = [], seen = new Map()
  return { calls, options: { requestIntervalMs: 0, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit'); assert.ok(!init.body)
    const count = seen.get(url) || 0, originals = fixture.responses.filter(row => row.requestedUrl === url)
    const packet = originals[fixture.independentlyCapturedClosing ? count : 0]
    assert.ok(packet, 'Only declared current publisher originals: ' + url)
    calls.push(url); seen.set(url, count + 1)
    const row = { ...packet, text: Buffer.from(packet.bodyBase64, 'base64').toString() }; change(row, count)
    return Object.defineProperty(new Response(row.text, { status: row.status, headers: row.headers }), 'url', { value: row.url })
  } } }
}

test('the current declared JuzGoDigital team route reaches a truthful unknown-inventory hold', async () => {
  const io = replay()
  await assert.rejects(run(io.options), error => {
    assert.equal(error.name, 'CurrentNativeInventoryUnavailableError'); assert.equal(error.failureKind, 'source_inventory_unavailable')
    assert.equal(error.softFailure, true)
    const audit = error.nativeCollectionEvidence
    assert.equal(audit.nativeOpeningModel.team.url, team); assert.equal(audit.nativeClosingModel.team.url, team)
    assert.equal(audit.nativeOpeningModel.generalCVDeclaration.perRoleApplication, false)
    assert.equal(audit.nativeOpeningModel.gmailNavigationPerformed, false)
    assert.equal(audit.observedVacancyCount, null); assert.equal(audit.companyIndiaTotal, null)
    assert.equal(audit.verifiedEmpty, false); assert.equal(audit.sourceScopeComplete, false)
    assert.equal(audit.lifecycleCleanupAllowed, false); assert.equal(audit.hrMessageSent, false)
    assert.equal(audit.retainedResponses.length, 4)
    return true
  })
  assert.deepEqual(io.calls, [root, team, root, team])
})

for (const [name, change] of [
  ['an unreviewed own team route', row => { if (row.url === root) row.text = row.text.replaceAll('href="/team/"', 'href="/team-next/"') }],
  ['a foreign team route', row => { if (row.url === root) row.text = row.text.replaceAll('href="/team/"', 'href="https://foreign.invalid/team/"') }],
  ['an altered HR recipient', row => { if (row.url === team) row.text = row.text.replaceAll('to=hr@juzgodigital.com', 'to=foreign@example.invalid') }],
]) test('current route repair still rejects ' + name, async () => {
  await assert.rejects(run(replay(change).options), error => error.failureKind === 'parser_or_contract_error')
})

test('a closing raw context change is retained rather than treated as complete vacancy coverage', async () => {
  const io = replay((row, count) => { if (row.url === team && count === 1) row.text = row.text.replace('</body>', '<script type="application/ld+json">{"@type":"JobPosting","identifier":"needs-review","jobLocation":"unqualified"}</script></body>') })
  await assert.rejects(run(io.options), error => {
    assert.equal(error.failureKind, 'source_inventory_unavailable')
    const audit = error.nativeCollectionEvidence
    assert.equal(audit.closingFullNativeModelMatches, false)
    assert.ok(audit.nativeClosingModel.team.fullJSONModels.some(row => row.value?.identifier === 'needs-review'))
    assert.equal(audit.observedVacancyCount, null); assert.equal(audit.verifiedEmpty, false)
    return true
  })
})
