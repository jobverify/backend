import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { getScraperCatalog,createCatalogScraper } from '../../scraper-support/providers/index.js'
import { assessSoftFailureAcquisition } from '../../scripts/softFailureAssessment20261113.mjs'
const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261125/atlas-native-20261219.json.gz', import.meta.url))))
function replay(edit = () => {}) {
  const calls = []
  return { calls, options: { requestIntervalMs: 0, fetchImpl: async (url, init) => {
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    const packet = fixture.responses[calls.length]; calls.push(url)
    assert.equal(url, packet?.requestedURL)
    const value = { ...packet, text: Buffer.from(packet.bodyBase64, 'base64').toString() }
    edit(value, calls.length)
    return Object.defineProperty(new Response(value.text, { status: value.status, headers: value.headers }), 'url', { value: value.responseURL })
  } } }
}
test('current reviewed Aiven Atlas cohort retains its same full India role and questions after both actual rounds', async () => {
  const io = replay(), jobs = await run(io.options)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].jobId, '10000002396')
  assert.equal(jobs[0].country, 'India')
  assert.equal(jobs[0].sourceNativeApplicationQuestions.length, 9)
  assert.match(jobs[0].jobDescription, /1\+ years in technical support/)
  assert.equal(jobs[0].sourceNativeApplicationPolicy.verifiedClientSHA256, 'ef7d0a27d54fd3a856fc7d5e7205c167902a32b74339a9830108bc85fc807efd')
  assert.equal(jobs.nativeCollectionEvidence.observedListingCount, 47)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
  assert.equal(io.calls.length, fixture.responses.length)
  assert.equal(io.calls.length, 6)
})
test('a changed current Aiven module cannot inherit the reviewed cohort', async () => {
  const io = replay(value => { if (value.requestedURL.endsWith('.js')) value.text += ';window.currentRoleClosed=true;' })
  await assert.rejects(run(io.options), /whole native client program/)
  assert.equal(io.calls.length, 3)
})
for(const[name,change]of[
 ['a foreign typed public country',text=>text.replace('"addressCountry":"IN"','"addressCountry":"US"')],
 ['a role-hiding stylesheet',text=>text.replace('</style>','main{display:none}</style>')],
 ['an unreviewed module declaration',text=>text.replace('index-Cz9m_xCC.js','unreviewed-client.js')],
])test('current Aiven cohort rejects '+name,async()=>{
 const io=replay(value=>{if(value.requestedURL.includes('/openings/'))value.text=change(value.text)})
 await assert.rejects(run(io.options),error=>error.failureKind==='parser_or_contract_error')
 assert.equal(io.calls.length,2)
})
test('registered current Aiven replay retains one eligible role while keeping company cleanup disabled',async()=>{
 const io=replay(),provider=getScraperCatalog().find(row=>row.source==='aiven')
 const jobs=await createCatalogScraper(provider).run(io.options),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(assessment.eligibleJobs,1)
 assert.equal(assessment.runnerOutcome.success,true)
 assert.equal(assessment.runnerOutcome.partial,true)
 assert.equal(assessment.cleanupOptions.replaceExisting,false)
 assert.equal(io.calls.length,6)
})
