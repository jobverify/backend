import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'

const board = 'https://apply.workable.com/smartstream/'
const feed = board + 'jobs.md'
const filtered = feed + '?location%5B0%5D%5Bcountry%5D=India'
const account = 'https://apply.workable.com/api/v1/accounts/smartstream?full=true'
const captured = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-full-feed-20261228.json.gz', import.meta.url))))
const packets = new Map(captured.map(row => {
  assert.equal(createHash('sha256').update(row.body).digest('hex'), row.sha256)
  return [row.url, row]
}))

function replay(alter = () => {}, allowHistoricalFilter = false) {
  const calls = []
  const end = new Error('account read withheld by fixture')
  const fetchImpl = async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    if (url === account) throw end
    const row = packets.get(url) ?? (allowHistoricalFilter && url === filtered ? packets.get(feed) : null)
    assert.ok(row, `Unapproved public fixture URL ${url}`)
    const packet = { ...row }
    alter(packet, url)
    const response = new Response(packet.body, { status: packet.status, headers: { 'content-type': packet.contentType } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { calls, end, fetchImpl }
}

test('current SmartStream full feed reaches the legal employer check without an undocumented filter', async () => {
  const { calls, end, fetchImpl } = replay()
  await assert.rejects(run({ fetchImpl }), error => error === end)
  assert.deepEqual(calls, [board, board + 'llms.txt', feed, account])
})

test('the complete SmartStream feed requires agreement with the publisher count', async () => {
  const { calls, fetchImpl } = replay(row => {
    if (row.url.endsWith('/llms.txt')) row.body = row.body.replace('30 current openings', '31 current openings')
  })
  await assert.rejects(run({ fetchImpl }), /complete feed count disagrees with publisher declaration/)
  assert.deepEqual(calls, [board, board + 'llms.txt', feed])
})

test('an unverified complete-feed declaration cannot authorize source acquisition', async () => {
  const { calls, fetchImpl } = replay(row => {
    if (row.url.endsWith('/llms.txt')) row.body = row.body.replace('All open roles (GET', 'Partial roles (GET')
  })
  await assert.rejects(run({ fetchImpl }), /full feed count declaration is unverified/)
  assert.deepEqual(calls, [board, board + 'llms.txt', feed])
})

test('the existing declared SmartStream country filter path remains supported', async () => {
  const { calls, end, fetchImpl } = replay((row, url) => {
    if (url === feed) row.body = '# Smartstream Limited — Open Positions\n\nSend a **GET** request to `' + feed
      + '` with `location[0][country]`. All parameters are optional.\n'
  }, true)
  await assert.rejects(run({ fetchImpl }), error => error === end)
  assert.deepEqual(calls, [board, board + 'llms.txt', feed, filtered, account])
})
