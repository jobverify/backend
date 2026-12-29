import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as native from './currentNative20261220.js'
import { run as pearson } from './script.js'
import { run as pearsonplc } from '../pearsonplc.workday/script.js'

const fixtures = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261220.json.gz', import.meta.url)))).packets
const home = fixtures['configured-homepage']
const homeBody = Buffer.from(home.bodyBase64, 'base64')
const makePaced = (...args) => {
  assert.equal(typeof native.createPearsonPacedFetch, 'function', 'Source-owned pacing boundary must be available')
  return native.createPearsonPacedFetch(...args)
}
const stopAfterBoard = run => {
  const calls = [], stop = Error('Fixture boundary after the declared board dispatch')
  const fetchImpl = async url => {
    calls.push({ url, at: performance.now() })
    if (calls.length === 2) { assert.equal(url, 'https://pearson.jobs/'); throw stop }
    assert.equal(url, home.url)
    return Object.defineProperty(new Response(homeBody, { status: 200, headers: home.headers }), 'url', { value: url })
  }
  return { calls, stop, invoke: extra => run({ fetchImpl, sourceTimeoutMs: 5000, ...extra }) }
}

for (const [source, run] of [['pearson', pearson], ['pearsonplc', pearsonplc]]) {
  test(`${source}: actual default interval separates two fixture-derived origin dispatches by at least 1100 ms`, { timeout: 8000 }, async () => {
    const mock = stopAfterBoard(run)
    await assert.rejects(mock.invoke(), error => error === mock.stop)
    assert.equal(mock.calls.length, 2)
    const gap = mock.calls[1].at - mock.calls[0].at
    assert.ok(gap >= 1100, `Observed default dispatch gap ${gap} ms is below 1100 ms`)
  })
}

test('a timer that wakes early keeps waiting for the monotonic remainder', async () => {
  let now = 0
  const calls = [], waits = []
  const paced = makePaced(async url => { calls.push({ url, at: now }); return url }, {
    now: () => now,
    wait: async ms => { waits.push(ms); now += waits.length === 1 ? 400 : ms },
  })
  await paced('https://www.pearson.com/')
  await paced('https://pearson.jobs/')
  assert.deepEqual(waits, [1100, 700])
  assert.deepEqual(calls.map(call => call.at), [0, 1100])
})

test('concurrent callers share one boundary measured after synchronous fetch invocation work', async () => {
  let now = 0
  const calls = []
  const paced = makePaced(async url => {
    calls.push({ url, at: now })
    if (calls.length === 1) now += 150
    return url
  }, { now: () => now, wait: async ms => { now += ms } })
  const values = await Promise.all([paced('first'), paced('second'), paced('third')])
  assert.deepEqual(values, ['first', 'second', 'third'])
  assert.deepEqual(calls.map(call => call.at), [0, 1250, 2350])
})

test('abort during an early wake preserves the caller reason and prevents dispatch', async () => {
  let now = 0, calls = 0
  const controller = new AbortController(), reason = Error('Caller cancelled during the pacing wait')
  const paced = makePaced(async () => { calls++; return 'ok' }, {
    now: () => now, wait: async () => { now += 300; controller.abort(reason) },
  })
  await paced('first')
  await assert.rejects(paced('second', { signal: controller.signal }), error => error === reason)
  assert.equal(calls, 1)
})

test('an already aborted first request never reaches the fetch callback', async () => {
  let calls = 0
  const controller = new AbortController(), reason = Error('Already cancelled')
  controller.abort(reason)
  const paced = makePaced(async () => { calls++ })
  await assert.rejects(paced('first', { signal: controller.signal }), error => error === reason)
  assert.equal(calls, 0)
})

test('a default-global fetch cannot opt into an interval below 1100 ms', { timeout: 3000 }, async () => {
  const original = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => { calls++; throw Error('Unexpected mock dispatch below the live minimum') }
  try {
    for (const requestIntervalMs of [1000, 1099, 0]) {
      await assert.rejects(pearson({ requestIntervalMs, sourceTimeoutMs: 1000 }), /invalid source pacing interval/)
    }
    assert.equal(calls, 0)
  } finally { globalThis.fetch = original }
})

test('explicit injected zero-delay fixtures retain the bounded no-network seam', { timeout: 3000 }, async () => {
  const mock = stopAfterBoard(pearson), started = performance.now()
  await assert.rejects(mock.invoke({ requestIntervalMs: 0 }), error => error === mock.stop)
  assert.equal(mock.calls.length, 2)
  assert.ok(performance.now() - started < 1000)
})
