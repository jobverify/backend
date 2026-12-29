import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { parseCurrentIndex, parseCurrentRole, PROFILE } from './currentNative20261119.js'

const fixture = new URL('./fixtures/current-canonical-20261226.json.gz', import.meta.url)
const { records } = JSON.parse(gunzipSync(readFileSync(fixture)))
const bodies = new Map(records.map(record => {
  assert.equal(record.status, 200)
  assert.equal(record.receivedUrl, record.requestedUrl)
  assert.equal(createHash('sha256').update(record.body).digest('hex'), record.sha256)
  return [record.requestedUrl, record.body]
}))
const listings = parseCurrentIndex(bodies.get(PROFILE.indexURL))
const roleUrl = 'https://jobs.carrier.com/en/job/haryana/field-service-technician/29289/104959605216'
const canonical = roleUrl.replace('/haryana/', '/gurugram/')
const role = listings.find(row => row.sourceUrl === roleUrl)
const html = bodies.get(roleUrl)
const observedAt = '2026-12-26T12:01:24Z'
const canonicalTag = `<link rel="canonical" href="${canonical}" />`
assert.ok(role && html.includes(canonicalTag))
const changeCanonical = value => html.replace(canonicalTag, `<link rel="canonical" href="${value}" />`)

test('the current Carrier role accepts its published Haryana-to-Gurugram canonical', () => {
  const fact = parseCurrentRole(html, role, observedAt)
  assert.equal(fact.sourceUrl, roleUrl)
  assert.equal(fact.sourceCanonicalURL, canonical)
  assert.equal(fact.sourceNativeJobPosting.url, roleUrl)
  assert.equal(fact.publisherJobId, '104959605216')
  assert.equal(fact.requisitionId, '30222560')
  assert.equal(fact.country, 'India')
  assert.equal(fact.sourceNativeDocumentHTML, html)
  assert.equal(fact.sourceScopeComplete, false)
  assert.equal(fact.lifecycleCleanupAllowed, false)
})

test('an ordinary exact Carrier role page is still admitted', () => {
  const exact = listings.find(row => row.sourceUrl.includes('/104976801456'))
  const fact = parseCurrentRole(bodies.get(exact.sourceUrl), exact, observedAt)
  assert.equal(fact.sourceCanonicalURL, exact.sourceUrl)
})

for (const [label, replacement] of [
  ['foreign host', canonical.replace('jobs.carrier.com', 'jobs.example.org')],
  ['unreviewed location', canonical.replace('/gurugram/', '/karnataka/')],
  ['other title slug', canonical.replace('/field-service-technician/', '/other-role/')],
  ['other tenant', canonical.replace('/29289/', '/29290/')],
  ['other role identifier', canonical.replace(/6$/, '7')],
  ['query', canonical + '?other=1'],
  ['fragment', canonical + '#other'],
]) {
  test(`the location alias rejects a canonical with a ${label}`, () => {
    assert.throws(() => parseCurrentRole(changeCanonical(replacement), role, observedAt), /Foreign or ambiguous native canonical/)
  })
}

test('missing and duplicated canonicals still fail closed', () => {
  for (const replacement of ['', `${canonicalTag}${canonicalTag}`]) {
    assert.throws(() => parseCurrentRole(html.replace(canonicalTag, replacement), role, observedAt), /Foreign or ambiguous native canonical/)
  }
})

test('a reviewed canonical does not replace the independently published role identity', () => {
  const changed = html.replace(/("url"\s*:\s*")https:\/\/jobs\.carrier\.com\/en\/job\/haryana\//,
    '$1https://jobs.carrier.com/en/job/gurugram/')
  assert.notEqual(changed, html)
  assert.throws(() => parseCurrentRole(changed, role, observedAt), /Native role title or URL changed/)
})
