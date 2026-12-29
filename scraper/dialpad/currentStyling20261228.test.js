import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { createCatalogScraper, getScraperCatalog } from '../../scraper-support/providers/index.js'

const fixture = new URL('./fixtures/current-authority-styles-20261228.json.gz', import.meta.url)
const records = JSON.parse(gunzipSync(readFileSync(fixture)))
const nativeInventory = 'https://boards-api.greenhouse.io/v1/boards/dialpad/jobs?content=true'
const home = records[0].url
const opening = records[1].url
const detail = records[2].url
const styles = new Set(records.slice(3).map(row => row.url))
const packets = new Map(records.map(row => {
  assert.equal(row.status, 200)
  assert.equal(row.finalUrl, row.url)
  assert.equal(createHash('sha256').update(row.body).digest('hex'), row.sha256)
  return [row.url, row]
}))
const source = createCatalogScraper(getScraperCatalog().find(provider => provider.source === 'dialpad'))

function replay(edit = () => {}) {
  const calls = []
  const end = new Error('full native inventory held by the fixture')
  const fetchImpl = async (input, init) => {
    const url = String(input)
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    if (url === nativeInventory) throw end
    const row = packets.get(url)
    assert.ok(row, `No declared response fixture for ${url}`)
    const response = { ...row }
    edit(response)
    const result = new Response(response.body, { status: response.status, headers: { 'content-type': response.contentType } })
    Object.defineProperty(result, 'url', { value: response.finalUrl })
    return result
  }
  return { calls, end, fetchImpl }
}

test('The reviewed Dialpad stylesheet deployment reaches the native feed through the merged catalog', async () => {
  const { calls, end, fetchImpl } = replay()
  await assert.rejects(source.run({ fetchImpl }), error => error === end)
  assert.equal(calls.length, 12)
  assert.equal(calls[0], home)
  assert.deepEqual(new Set(calls.slice(1, 9)), styles)
  assert.deepEqual(calls.slice(9), [opening, detail, nativeInventory])
})

test('changed bytes at a reviewed stylesheet URL still fail closed', async () => {
  const { calls, fetchImpl } = replay(row => {
    if (row.url.endsWith('/e116b60847b6d65c.css')) row.body += '\na { visibility: hidden !important; }'
  })
  await assert.rejects(source.run({ fetchImpl }), /current authority stylesheet bytes changed/)
  assert.ok(!calls.includes(opening) && !calls.includes(nativeInventory))
})

test('Dialpad does not combine stylesheet declarations from two deployments', async () => {
  const { calls, fetchImpl } = replay(row => {
    if (row.url === detail) row.body = row.body.replace('href="/_next/static/css/e116b60847b6d65c.css"', 'href="/_next/static/css/335608d67bdde784.css"')
  })
  await assert.rejects(source.run({ fetchImpl }), /current authority stylesheet declaration or inline styling changed/)
  assert.ok(calls.includes(detail) && !calls.includes(nativeInventory))
})

test('an extra hidden stylesheet declaration still prevents authority qualification', async () => {
  const { calls, fetchImpl } = replay(row => {
    if (row.url === home) row.body = row.body.replace('</head>', '<template><link rel="stylesheet" href="/unexpected.css"></template></head>')
  })
  await assert.rejects(source.run({ fetchImpl }), /current authority stylesheet declaration or inline styling changed/)
  assert.deepEqual(calls, [home])
})
