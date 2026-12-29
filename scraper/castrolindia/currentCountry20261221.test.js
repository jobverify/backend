import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { BOARD, API, parseCastrolNativeBoard, validateCastrolInventory } from './nativeContract.js'
import { run } from './script.js'

const readOriginal = (name, digest) => {
  const bytes = gunzipSync(fs.readFileSync(new URL('./test-data/' + name, import.meta.url)))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest)
  return bytes.toString('utf8')
}
const html = readOriginal('current-board-20261221.html.gz', '9a06c198de7cdfe849866511e8dc96d138baf9ad60078821e505493768b27370')
const json = readOriginal('current-jobs-20261221.json.gz', '7beaa7aced9cee832bda3c7f827509ddf83e58753a1810065ad34a74913d43a9')
const payload = JSON.parse(json)
const now = '2026-12-21T02:12:00.000Z'
const uaeOfficeId = 4055178101, dubaiOfficeId = 4055180101, uaeJobId = 5073094101
const marker = 'window.__remixContext = '
const start = html.indexOf(marker) + marker.length, end = html.indexOf(';</script>', start)
assert(start >= marker.length && end > start)
const originalModel = JSON.parse(html.slice(start, end))
const boardModel = model => model.state.loaderData['routes/$url_token']
const findOffice = (model, officeId) => {
  const walk = nodes => nodes.flatMap(node => [node, ...walk(node.children)])
  return walk(boardModel(model).offices).find(node => node.id === officeId)
}
// The compatibility/negative projections replace only the country spelling so
// their pre-existing guards can be exercised independently of the new alias.
const projectBoard = (change = () => {}) => {
  const model = structuredClone(originalModel)
  const office = findOffice(model, uaeOfficeId)
  office.name = office.label = 'United Arab Emirates'
  change(model)
  return html.slice(0, start) + JSON.stringify(model) + html.slice(end)
}
const baselineBoard = () => parseCastrolNativeBoard(projectBoard())
const inventory = (data = structuredClone(payload), board = baselineBoard()) => validateCastrolInventory(data, board, { now })

test('genuine current UAE hierarchy parses without changing native office names', () => {
  const board = parseCastrolNativeBoard(html)
  assert.equal(board.posts.total, 170)
  assert.equal(board.posts.data.length, 50)
  assert.deepEqual(board.officeMap.get(uaeOfficeId), { id: uaeOfficeId, name: 'UAE', parentId: 4057634101, country: 'AE' })
  assert.deepEqual(board.officeMap.get(dubaiOfficeId), { id: dubaiOfficeId, name: 'Dubai', parentId: uaeOfficeId, country: 'AE' })
})

test('genuine full feed reconciles while preserving explicit India and UAE rows separately', () => {
  const result = inventory(structuredClone(payload), parseCastrolNativeBoard(html))
  assert.equal(result.rows.length, 170)
  assert.equal(result.india.length, 36)
  const row = result.rows.find(item => item.raw.id === uaeJobId)
  assert.equal(row.nativeLocation, 'UAE - Dubai')
  assert.equal(row.nativeOffices[0].country, 'AE')
  assert.equal(row.india, false)
  assert.equal(row.scopeComplete, true)
  assert.deepEqual(row.unresolvedLocations, [])
  assert.equal(result.india.some(item => item.raw.id === uaeJobId), false)
})

test('actual default source reaches only the explicitly uncaptured first India detail', async () => {
  const calls = [], expectedDetail = payload.jobs.find(row => row.location.name.startsWith('India -')).absolute_url
  const boundary = new Error('Current full details have not been acquired in this prefix test')
  await assert.rejects(run({ now, timeoutMs: 5000, fetchImpl: async url => {
    calls.push(url)
    if (url === BOARD || url === API) return { status: 200, url, text: async () => url === BOARD ? html : json }
    assert(url.startsWith(BOARD + '/jobs/'))
    throw boundary
  } }), error => error === boundary)
  assert.deepEqual(calls.slice(0, 2), [BOARD, API])
  assert.equal(calls[2], expectedDetail)
  assert(calls.length <= 4, 'Only the existing first two-role source batch may start')
})

test('canonical spelling and established GB/India country hierarchy remain compatible', () => {
  const board = baselineBoard()
  assert.equal(board.officeMap.get(uaeOfficeId).country, 'AE')
  assert.equal([...board.officeMap.values()].find(office => office.name === 'United Kingdom').country, 'GB')
  assert.equal([...board.officeMap.values()].find(office => office.name === 'India').country, 'IN')
  assert.equal(board.officeMap.get(4057634101).country, null, 'META remains a region with unknown country')
})

for (const name of ['Unknown territory', 'Dubai', 'UAE or India']) {
  test('unresolved or compound country is still rejected: ' + name, () => {
    assert.throws(() => parseCastrolNativeBoard(projectBoard(model => {
      const office = findOffice(model, uaeOfficeId)
      office.name = office.label = name
    })), /Unknown native office country/)
  })
}

test('native office identity cannot be duplicated', () => {
  assert.throws(() => parseCastrolNativeBoard(projectBoard(model => {
    boardModel(model).offices.push(structuredClone(findOffice(model, dubaiOfficeId)))
  })), /hierarchy malformed/)
})

test('filtered or foreign boards remain rejected', () => {
  assert.throws(() => parseCastrolNativeBoard(projectBoard(model => { boardModel(model).officeIds = [uaeOfficeId] })), /board is filtered/)
  assert.throws(() => parseCastrolNativeBoard(projectBoard(model => { boardModel(model).board.name = 'Other employer' })), /company mismatch/)
})

test('explicit native office country contradiction remains fatal', () => {
  const data = structuredClone(payload)
  data.jobs.find(row => row.id === uaeJobId).offices[0].countryCode = 'IN'
  assert.throws(() => inventory(data), /Explicit native country contradiction/)
})

test('native office address cannot silently substitute a different country', () => {
  const data = structuredClone(payload)
  data.jobs.find(row => row.id === uaeJobId).offices[0].location = 'Dubai, India'
  assert.throws(() => inventory(data), /Native office country contradiction/)
})

test('full inventory totals and visible role identity remain strict', () => {
  const data = structuredClone(payload)
  data.meta.total--
  assert.throws(() => inventory(data), /totals disagree/)
  const board = baselineBoard()
  board.posts.data[0].title = 'Different native role'
  assert.throws(() => inventory(structuredClone(payload), board), /visible board\/API role mismatch/)
})
