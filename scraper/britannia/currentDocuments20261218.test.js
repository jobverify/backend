import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCurrentDescriptionReader } from './currentDescription20261207.js'
import { extractActiveDescription } from '../../scraper-support/utils/activeNativeHtml.js'
const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-documents-20261218.json.gz', import.meta.url))))
const dto = row => ({ JobId: row.jobId, JobCode: row.jobCode, JobTitle: row.title, JobDescriptionBlobUrl: row.url })
const read = (row, change = body => body) => createCurrentDescriptionReader({ requestIntervalMs: 0, fetchImpl: async (url, init) => {
  assert.equal(url, row.url); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
  assert.equal(new Headers(init.headers).has('authorization'), false)
  return Object.defineProperty(new Response(change(Buffer.from(row.bodyBase64, 'base64')), { status: 200, headers: { 'content-type': row.contentType } }), 'url', { value: url })
} }, new AbortController().signal)(dto(row))

test('Britannia reads the complete role-owned HR altChunk document instead of its empty outer Word body', async () => {
  const row = fixture.records.find(row => row.title === 'HR OFFICER')
  const doc = await read(row)
  assert.equal(doc.text, extractActiveDescription(row.originalHTML))
  assert.match(doc.text, /Ensure all Employee Welfare activities/)
  assert.match(doc.text, /recreational facilities and educational courses/)
  assert.equal(doc.html, row.originalHTML)
  assert.equal(doc.externalFileAccess, false)
  assert.equal(doc.bodySHA256, row.sha256)
  assert.equal(doc.parts.length, 8)
})

test('Britannia retains the different quality-document qualifications for independent conflict checks', async () => {
  const row = fixture.records.find(row => row.title === 'Officer Trainee quality')
  const doc = await read(row)
  assert.match(doc.text, /B\. Tech Food technologist/)
  assert.match(doc.text, /3-5 years/)
  assert.notEqual(doc.text.replace(/\s/g, ''), extractActiveDescription(row.nativeDescription).replace(/\s/g, ''))
})

test('Britannia rejects changed original altChunk bytes before reading cached criteria', async () => {
  await assert.rejects(read(fixture.records[0], body => Buffer.concat([body, Buffer.from('\nchanged')])), /description document entity changed/)
})

test('Britannia does not acquire a different job document through a reviewed URL', async () => {
  const row = fixture.records[0]
  let reads = 0
  const reader = createCurrentDescriptionReader({ fetchImpl: async () => { reads++; throw Error('unexpected acquisition') } }, new AbortController().signal)
  await assert.rejects(reader({ ...dto(row), JobId: fixture.records[1].jobId }), /unreviewed or unowned description document/)
  assert.equal(reads, 0)
})
