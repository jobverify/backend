import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readSapiensFeed, readSapiensForm } from './nativeData20261115.js'

const [feed, form] = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-form-20261228.json.gz', import.meta.url))))
const body = packet => {
  const bytes = Buffer.from(packet.bodyBase64, 'base64')
  assert.equal(bytes.length, packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.sha256)
  return bytes.toString('utf8')
}
const page = (packet, label, text = body(packet)) => ({ label, url: packet.url, method: 'GET', requestBody: null, bytes: Buffer.from(text), text })
const row = readSapiensFeed(page(feed, 'feed')).eligible[0]
const original = JSON.parse(body(form))
const read = value => readSapiensForm(page(form, 'form-' + row.id, JSON.stringify(value)), row)

test('current generic native metadata can reorder without altering the role intake or retained definitions', () => {
  const parsed = readSapiensForm(page(form, 'form-' + row.id), row)
  assert.deepEqual(parsed.value, original)
  assert.equal(parsed.row.id, row.id)
  assert.equal(parsed.value.data.jobAd.applicationForm['/applicationForm/questions'].value.length, 0)
})

for (const [label, change, expected] of [
  ['a different generic control value', value => { value.metadata.candidateEducation[0].path = '/changed' }, /generic17 metadata/],
  ['a duplicate generic field path', value => { value.metadata.candidateExperience[0] = value.metadata.candidateExperience[1] }, /generic17 metadata/],
  ['an unreviewed screening question', value => { value.data.jobAd.applicationForm['/applicationForm/questions'].value.push({ id: 123 }) }, /intake\/question control/],
]) {
  test('Sapiens rejects ' + label, () => {
    const value = structuredClone(original)
    change(value)
    assert.throws(() => read(value), expected)
  })
}
