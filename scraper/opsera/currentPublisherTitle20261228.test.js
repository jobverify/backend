import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readCurrentOpseraPage } from './currentNative20261120.js'

const original = gunzipSync(readFileSync(new URL('./test-inputs/careers-20261228.html.gz', import.meta.url)))
const html = original.toString('utf8')

test('Opsera accepts the observed careers title paired with its declared publisher canonical', () => {
  assert.equal(createHash('sha256').update(original).digest('hex'), '1d694a4b9730700ea33266685eb41975292085f75f3f4bd83f48f911cb1c58b2')
  const page = readCurrentOpseraPage(html)
  assert.equal(page.records.length, 6)
  assert.equal(page.records[0].title, 'DevOps Evangelist')
  assert.equal(page.records[0].nativeCountry, 'India')
  assert.equal(page.programs.length, 9)
})

test('Opsera rejects the new title when its canonical names another publisher', () => {
  const changed = html.replace('href="https://opsera.ai/careers"', 'href="https://unrelated.example/careers"')
  assert.notEqual(changed, html)
  assert.throws(() => readCurrentOpseraPage(changed), /Current publisher identity changed/)
})

test('Opsera rejects an unreviewed careers title on the same page', () => {
  const changed = html.replace(/<title>[^<]*<\/title>/, '<title>Other publisher careers</title>')
  assert.notEqual(changed, html)
  assert.throws(() => readCurrentOpseraPage(changed), /Current publisher identity changed/)
})
