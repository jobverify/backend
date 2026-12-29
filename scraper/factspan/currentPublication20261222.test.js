import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'

// Genuine publication/asset bytes only. The API sentinel intentionally stops
// before inventory: these controls do not establish any current vacancy count.
const fixture = JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-publication-20261222.json.gz', import.meta.url))))
const API = 'https://api.oorwin.ai/api/v2/careers'
const sentinel = Object.freeze(Object.assign(new Error('Controlled API boundary after genuine publication'), { code: 'FACTSPAN_PUBLICATION_CONTROL' }))
const urls = fixture.packets.map(packet => packet.url)

async function invoke(change = body => body, statusAt = null) {
  const previousFetch = globalThis.fetch, calls = []
  let outcome
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body })
    assert(init.signal instanceof AbortSignal)
    assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit')
    if (url === API) {
      assert.equal(init.method, 'POST')
      assert.equal(init.body, JSON.stringify({ sub_domain: 'factspan' }))
      throw sentinel
    }
    assert.equal(init.method, 'GET')
    assert.equal(init.body, undefined)
    const packet = fixture.packets[calls.length - 1]
    assert(packet, 'Unexpected publication request'); assert.equal(url, packet.url)
    const body = change(packet.body, url)
    const response = new Response(body, { status: url === statusAt ? 403 : 200,
      headers: { 'content-type': packet.contentType } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  try { await run({ signal: AbortSignal.timeout(10000) }) }
  catch (error) { outcome = error }
  finally { globalThis.fetch = previousFetch }
  assert(outcome, 'Every control must stop before API inventory')
  return { outcome, calls }
}

test('current genuine corporate publication and all four declared clients reach only the configured settings boundary', async () => {
  assert.equal(fixture.kind, 'genuine-current-publication-prefix-without-api')
  assert.equal(fixture.packets.length, 7)
  const { outcome, calls } = await invoke()
  assert.equal(outcome, sentinel)
  assert.deepEqual(calls.map(call => call.url), [...urls, API])
})

for (const packet of fixture.packets.slice(2)) test('changed current ' + new URL(packet.url).pathname + ' stops before API', async () => {
  const { outcome, calls } = await invoke((body, url) => url === packet.url ? body + '\n/* Controlled publication change */' : body)
  assert.match(outcome.message, /unreviewed native shell\/client declaration|unreviewed native controller/)
  assert.equal(outcome.failureKind, 'parser_or_contract_error'); assert.equal(outcome.abortRetries, true)
  assert.equal(calls.at(-1).url, packet.url)
  assert(!calls.some(call => call.url === API))
})

test('current declared client HTTP denial keeps its transport classification and stops subsequent reads', async () => {
  const target = urls[3], { outcome, calls } = await invoke(undefined, target)
  assert.equal(outcome.status, 403); assert.equal(outcome.abortRetries, true)
  assert.notEqual(outcome.failureKind, 'parser_or_contract_error')
  assert.equal(calls.at(-1).url, target)
  assert(!calls.some(call => call.url === API))
})
