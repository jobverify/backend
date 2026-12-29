import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { readCurrentLayout3Board } from './currentNativeLayout320261222.js'

const sha = value => createHash('sha256').update(value).digest('hex')
const root = new URL('./fixtures/current-layout3-20261222/', import.meta.url)
const manifestBytes = fs.readFileSync(new URL('manifest.json', root))
assert.equal(sha(manifestBytes), '168992ced2541a98bf57f785037de9a7045c27db5c727cace0050e36d10e4161')
const manifest = JSON.parse(manifestBytes.toString('utf8').replace(/^\uFEFF/, ''))
const fixture = name => {
  const pin = manifest.fixtures.find(item => item.name === name)
  assert(pin, 'Original fixture ' + name)
  const compressed = fs.readFileSync(new URL(pin.file, root))
  assert.equal(compressed.length, pin.gzipBytes); assert.equal(sha(compressed), pin.gzipSHA256)
  const bytes = gunzipSync(compressed)
  assert.equal(bytes.length, pin.bytes); assert.equal(sha(bytes), pin.sha256)
  return bytes.toString('utf8')
}
const genuine = { publisherHtml: fixture('publisher.html'), publisherChunk: fixture('careers-chunk.js'),
  boardHtml: fixture('board.html'), program: fixture('common.js') }

test('publisher program control retains the genuine current board as incomplete native data', () => {
  const result = readCurrentLayout3Board(genuine)
  assert.equal(result.rows.length, 112)
  assert.equal(result.sourceScopeComplete, false); assert.equal(result.lifecycleCleanupAllowed, false)
  assert.equal(result.storeRuntimeQualified, false); assert.equal(result.browserRenderingQualified, false)
})

test('publisher program rejects an added direct throw before the component body', () => {
  const before = 'k=()=>{let[e,t]='
  assert.equal(genuine.publisherChunk.split(before).length, 2, 'Unique original exported component prologue')
  const changed = genuine.publisherChunk.replace(before,
    'k=()=>{throw new Error("synthetic-unreviewed-component-prologue");let[e,t]=')
  assert.throws(() => readCurrentLayout3Board({ ...genuine, publisherChunk: changed }), /Ultraviolette current layout3/)
})
