import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { parseCurrentBoeingListing, parseCurrentBoeingDetail } from './currentCollection20261206.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-application-20261220.json.gz', import.meta.url))))
const body = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const listing = parseCurrentBoeingListing(body(fixture.packets[0]))
const card = listing.cards.find(row => row.jobId === '103782683488')
const current = body(fixture.packets.find(packet => packet.url === card.sourceUrl))
const application = 'https://boeing.wd1.myworkdayjobs.com/EXTERNAL_CAREERS/job/IND---Bangalore-India/Principal-AI-Engineer--NLP---GenAI-_JR2026530731/apply'
assert.equal(current.split('href="' + application + '"').length - 1, 2, 'Both genuine native application hrefs are retained')
assert.equal(current.split('data-apply-url="' + application + '"').length - 1, 2, 'Both genuine native application data attributes are retained')
const parse = html => parseCurrentBoeingDetail(html, card, fixture.stamp)
const alterURL = replacement => current.replaceAll('href="' + application + '"', 'href="' + replacement + '"')
  .replaceAll('data-apply-url="' + application + '"', 'data-apply-url="' + replacement + '"')

test('genuine revisionless native application retains its exact requisition, full criteria and India evidence', () => {
  const result = parse(current)
  assert.equal(result.reason, null)
  assert.equal(result.job.jobId, card.jobId)
  assert.equal(result.job.requisitionId, 'JR2026530731')
  assert.equal(result.applyUrl, application)
  assert.equal(result.job.country, 'India')
  assert.equal(result.job.jobDescription, result.description)
  assert.equal(result.job.sourceDescription, result.descriptionHtml)
  assert.deepEqual(result.job.nativeJobPosting, result.schema)
  assert.equal(result.job.sourceScopeComplete, false)
  assert.equal(result.job.lifecycleCleanupAllowed, false)
  assert.equal(result.job.sourceApplicationQualificationComplete, false)
})

test('all six genuine revisioned siblings and both location conflicts retain their full parsed records', () => {
  assert.equal(listing.cards.length, 7)
  for (const original of fixture.oldParsedDetails) {
    const packet = fixture.packets.find(row => row.url === original.listing.sourceUrl)
    assert.deepEqual(parseCurrentBoeingDetail(body(packet), original.listing, fixture.stamp), original)
  }
  assert.deepEqual(fixture.oldParsedDetails.filter(row => row.reason).map(row => [row.listing.jobId, row.reason]), [
    ['104676742464', 'native-location-conflict'], ['104079895456', 'native-location-conflict'],
  ])
})

for (const [name, replacement] of [
  ['different requisition', application.replace('JR2026530731', 'JR2026530732')],
  ['requisition prefix collision', application.replace('JR2026530731', 'JR20265307310')],
  ['non-numeric revision suffix', application.replace('_JR2026530731/', '_JR2026530731-unrelated/')],
  ['zero revision suffix', application.replace('_JR2026530731/', '_JR2026530731-0/')],
  ['fractional revision suffix', application.replace('_JR2026530731/', '_JR2026530731-1.5/')],
  ['extra segment before apply', application.replace('/apply', '/another-role/apply')],
  ['unrelated destination', application.replace('boeing.wd1.myworkdayjobs.com', 'unrelated.example')],
  ['unrelated native account', application.replace('/EXTERNAL_CAREERS/', '/OTHER_CAREERS/')],
  ['query redirect', application + '?redirect=https://unrelated.example/'],
  ['URL fragment', application + '#other'],
  ['URL credentials', application.replace('https://', 'https://unexpected@')],
]) test('rejects application ' + name, () => {
  assert.throws(() => parse(alterURL(replacement)), /application identity/)
})

test('one altered application declaration cannot be hidden by the matching second link', () => {
  const changed = current.replace('data-apply-url="' + application + '"', 'data-apply-url="https://unrelated.example/"')
  assert.notEqual(changed, current)
  assert.throws(() => parse(changed), /application identity/)
})
