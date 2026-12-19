import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {detail, sha} from './nativeModels.js'

const original = JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261219/current-role.json.gz', import.meta.url))))
const bytes = Buffer.from(original.bodyBase64, 'base64')
const job = JSON.parse(bytes).job
const listingKeys = ['absoluteUrl', 'departments', 'firstPublished', 'id', 'location', 'offices', 'title', 'updatedAt']
function observation(location, offices = [location]) {
  // Synthetic geography control over one unchanged, genuinely captured full JD.
  const changed = {...job, location, offices}
  const raw = JSON.stringify({job: changed})
  return {raw, value: detail(raw, Object.fromEntries(listingKeys.map(key => [key, changed[key]])), {})}
}

test('current criteria control preserves the genuine response identity and hash', () => {
  assert.equal(sha(bytes), original.bodySHA256); assert.equal(bytes.length, original.bytes)
  assert.equal(original.status, 200); assert.equal(original.method, 'GET')
  assert.equal(original.requestedURL, original.finalURL)
  assert.equal(original.requestedURL, 'https://api-core.livingsocial.com/careers/jobs/' + job.id)
})

for (const location of [
  'Tokyo (Japan), India', 'Tokyo[Japan], India', 'Tokyo — Japan, India',
  'Tokyo / Japan, India', 'Tokyo: Japan, India', 'Tokyo・Japan, India',
  'Tokyo（Japan）, India', 'Tokyo ("JAPAN"), India', 'Seattle (United\u00a0States), India',
  'London (United Kingdom), India', 'Yangon (Myanmar (Burma)), India',
  'Seattle (United States of America), India', 'Seattle (U.S.A.), India', 'Seattle (US), India',
  'Seattle (U.S.), India', 'London (UK), India', 'London (U.K.), India',
  'Dubai (U.A.E.), India', 'Tokyo (\uFF2A\uFF41\uFF50\uFF41\uFF4E), India',
  'Seattle (United\u00a0States of America), India',
  'London (\uFF35\uFF2B), India', 'Tokyo (\uFF2A\uFF21\uFF30\uFF21\uFF2E), India',
]) test('written foreign-country conflict remains held: ' + location, () => {
  const {raw, value} = observation(location)
  assert.equal(value.country, null); assert.equal(value.nativeRoleCriteriaReconciled, false)
  assert.equal(value.sourceWorksiteCountryProof.qualified, false)
  assert.equal(value.sourceRawNativeResponse, raw); assert.equal(value.nativeSourceRecord.detail.location, location)
})

test('foreign country written in the office assignment contradicts an India location', () => {
  const {value} = observation('Chennai, India', ['Tokyo (Japan), India'])
  assert.equal(value.country, null); assert.equal(value.nativeRoleCriteriaReconciled, false)
})

for (const foreign of ['United States of America', 'U.S.A.', 'US', 'UK', '\uFF2A\uFF41\uFF50\uFF41\uFF4E']) {
  test('foreign alias in only the office assignment retains the country hold: ' + foreign, () => {
    const {raw, value} = observation('Chennai, India', ['Assigned office (' + foreign + '), India'])
    assert.equal(value.country, null); assert.equal(value.nativeRoleCriteriaReconciled, false)
    assert.equal(value.sourceRawNativeResponse, raw)
  })
}

for (const location of ['Chennai, India', 'Japan Nagar, India', 'New Zealand Road, India', 'Indianapolis, India', 'Chennai (IN), India',
  'UK Avenue, India', 'United States of America Road, India', 'Chennai (\uFF29\uFF2E), India']) {
  test('ordinary names and state-like abbreviations do not invent a foreign country: ' + location, () => {
    const {value} = observation(location)
    assert.equal(value.country, 'India'); assert.equal(value.nativeRoleCriteriaReconciled, true)
  })
}
