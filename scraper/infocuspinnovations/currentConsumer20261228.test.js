import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { CLIENT, readCurrentBoard } from './currentModels20261219.js'

const current = 'https://static.zohocdn.com/recruit/javascript/career-website-common.bc1cf3578d906185d8d91593cb9457d7.js'
const original = gunzipSync(readFileSync(new URL('./test-data-20261228/native-consumer-board.html.gz', import.meta.url)))
const html = original.toString('utf8')

test('Infocusp admits the reviewed current Zoho consumer for the same native jobs model', () => {
  const board = readCurrentBoard(html)
  assert.equal(createHash('sha256').update(original).digest('hex'), 'b5cb51eff87327790a167fb43488f09bcb8b88a24eb299aea28e78430e1290af')
  assert.equal(board.consumerClient.src, current)
  assert.equal(board.models.jobs.length, 9)
})

test('Infocusp still admits a single explicitly reviewed previous client declaration', () => {
  const board = readCurrentBoard(html.replace(current, CLIENT))
  assert.equal(board.consumerClient.src, CLIENT)
})

test('Infocusp rejects both consumer deployments when the same page declares both', () => {
  const changed = html.replace('</head>', '<script type="text/javascript" src="' + CLIENT + '"></script></head>')
  assert.notEqual(changed, html)
  assert.throws(() => readCurrentBoard(changed), /missing or ambiguous native consumer client/)
})

test('Infocusp rejects an unreviewed query on the exact consumer script path', () => {
  const changed = html.replace(current, current + '?version=unreviewed')
  assert.throws(() => readCurrentBoard(changed), /native consumer client context changed/)
})
