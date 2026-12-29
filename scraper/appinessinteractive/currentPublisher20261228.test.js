import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { extractNativeDetail, extractNativeListings } from './nativeDetails.js'

const original = gunzipSync(readFileSync(new URL('./test-data-20261228/current-listing.html.gz', import.meta.url)))
const html = original.toString('utf8')
const firstDetail = gunzipSync(readFileSync(new URL('./test-data-20261228/current-role.html.gz', import.meta.url)))
const detail = firstDetail.toString('utf8')
const roleUrl = 'https://www.appinessworld.com/careers/job-details/lead-full-stack-engineer-nextjs-python/'
const role = () => extractNativeListings(html).find(row => row.sourceUrl === roleUrl)

test('Appiness admits the exact current title with its legal publisher and canonical', () => {
  assert.equal(createHash('sha256').update(original).digest('hex'), 'f3f06c756224ac50f4843192c8590ba75144f6eec65197452479852ea687e3b1')
  const listings = extractNativeListings(html)
  assert.equal(listings.length, 30)
  assert.equal(new Set(listings.map(row => row.sourceNativeJobId)).size, 30)
})

test('Appiness keeps support for the previous verified listing title', () => {
  const previous = html.replace(/<title>[^<]+<\/title>/, '<title>Jobs at Appiness Interactive</title>')
  assert.ok(previous !== html)
  assert.equal(extractNativeListings(previous).length, 30)
})

test('Appiness rejects the new title with a foreign canonical', () => {
  const changed = html.replace(/<link\b(?=[^>]*\brel="canonical")[^>]+>/i,
    '<link rel="canonical" href="https://elsewhere.example/careers/job-details/">')
  assert.ok(changed !== html)
  assert.throws(() => extractNativeListings(changed), /official listing employer identity changed/)
})

test('Appiness retains the exact legal employer check for the new title', () => {
  const changed = html.replace('Appiness Interactive Pvt. Ltd.', 'Another Interactive Pvt. Ltd.')
  assert.ok(changed !== html)
  assert.throws(() => extractNativeListings(changed), /official listing employer identity changed/)
})

test('Appiness qualifies the legal employer, explicit IN and exact published timestamp on the current role', () => {
  assert.equal(createHash('sha256').update(firstDetail).digest('hex'), '2f43267003ee1e19eda50f47fb3d2358e2917742e350424b2b68cad61f262b3d')
  const job = extractNativeDetail(detail, role())
  assert.equal(job.country, 'India')
  assert.equal(job.sourceNativePostingDate, '2026-12-22T12:26:46+05:30')
  assert.equal(job.sourceDetailComplete, true)
})

for (const [label, edit, message] of [
  ['a foreign sameAs homepage', html => html.replace(/("sameAs"\s*:\s*")https:\/\/www\.appinessworld\.com\//,
    '$1https://elsewhere.example/'), /employer identity conflicts/],
  ['a foreign country', html => html.replace(/("addressCountry"\s*:\s*")IN"/, '$1US"'), /explicit India country/],
  ['an invalid India-offset publish date', html => html.replace('2026-12-22T12:26:46+05:30', '2026-02-31T12:26:46+05:30'),
    /publication calendar date is invalid/],
]) {
  test('Appiness rejects ' + label, () => {
    const changed = edit(detail)
    assert.ok(changed !== detail)
    assert.throws(() => extractNativeDetail(changed, role()), message)
  })
}
