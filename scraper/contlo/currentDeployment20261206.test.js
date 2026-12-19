import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'
import { detailModel } from './currentModels20261117.js'
import { readInventoryEvidence,sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'

const captured = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261206.json.gz', import.meta.url))))
const historical = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261120.json.gz', import.meta.url))))
const profile = JSON.parse(fs.readFileSync(new URL('./currentProfile20261117.json', import.meta.url)))
const text = packet => Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
const row = JSON.parse(text(captured.responses.find(packet => packet.url === 'https://outrely.com/api/embed/contlo'))).jobs[0]
const roleHTML = text(captured.responses.find(packet => packet.url === row.url))

function replay(edit = (packet, body) => body) {
  return { requestIntervalMs: 0, fetchImpl: async (url, init) => {
    const packet = captured.responses.find(packet => packet.url === url)
    assert.ok(packet, 'Only a current captured publisher request: ' + url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    return Object.defineProperty(new Response(edit(packet, text(packet)), { status: packet.status, headers: packet.headers }), 'url', { value: packet.finalUrl })
  } }
}

test('Contlo December deployment closes the complete configured public inventory', async () => {
  const jobs = await run(replay())
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].title, 'Sales Development Representative')
  assert.equal(jobs[0].jobId, '10bfc88c061c2a93c7ea9098')
  assert.equal(jobs[0].location, 'Pune, Maharashtra, India')
  assert.equal(jobs[0].country, 'India')
  assert.match(jobs[0].jobDescription, /1 to 3 years/)
  assert.equal(jobs[0].nativeApplicationRestrictions.resumeRequired, true)
  assert.equal(jobs.nativeCollectionEvidence.closingFullNativeModelsMatch, true)
  assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete, true)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), false)
  assert.equal(readInventoryEvidence(jobs).status, 'complete-inventory')
  assert.equal(readInventoryEvidence(jobs).reportedTotal, 1)
  assert.equal(readInventoryEvidence(jobs).indiaFacetCount, 1)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(jobs[0].applicationVisited, false)
})

test('an unresolved native country keeps public inventory and cleanup incomplete',async()=>{
 const jobs=await run(replay((packet,body)=>{
  if(packet.url!==profile.api)return body
  const value=JSON.parse(body);value.jobs[0].location='Remote';return JSON.stringify(value)
 }))
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.failures.length,1)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Contlo December role build retains the full bound description and application model', () => {
  const detail = detailModel(roleHTML, row, profile.detail)
  assert.equal(detail.schema.hiringOrganization.name, 'Contlo')
  assert.equal(detail.schema.jobLocation.address.addressCountry, 'IN')
  assert.match(detail.description, /1 to 3 years/)
  assert.equal(detail.criteriaQualified, true)
})

test('Contlo December admission rejects an unknown role build and unreviewed corporate code', async () => {
  assert.throws(() => detailModel(roleHTML.replaceAll('SqLzIHc_JKuwBiohUG32O', 'unreviewed-build'), row, profile.detail), /whole native hydration model changed/)
  await assert.rejects(run(replay((packet, body) => packet.url === 'https://contlo.com/'
    ? body.replace('</body>', '<script>window.extraHiringRules=true</script></body>') : body)), /whole finite current corporate deployment/)
  await assert.rejects(run(replay((packet, body) => packet.url === 'https://contlo.com/careers'
    ? text(historical.responses.find(row => row.url === packet.url)) : body)), /whole finite current corporate deployment/)
})
