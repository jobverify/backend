import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parseCurrentIndex,parseCurrentRole} from './currentNative20261119.js'
import {verifyCurrentEpamProgram} from './currentProgram20261119.js'
const packets=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-prefix-20261218.json.gz',import.meta.url))))
const body=p=>Buffer.from(p.bodyBase64,'base64').toString(),index=packets[0],role=packets.find(p=>p.url.includes('/vacancy/'))
const at=role.capturedAt
test('EPAM reviewed December18 discovery and own role retain native India identity with explicit partial criteria',async()=>{
 const rows=parseCurrentIndex(body(index));assert.equal(rows.length,10)
 const fact=parseCurrentRole(body(role),rows[0],at)
 assert.equal(fact.title,'Lead Advent Geneva Developer');assert.equal(fact.country,'India')
 assert.equal(fact.sourceScopeComplete,false);assert.equal(fact.lifecycleCleanupAllowed,false)
 assert.equal(fact.sourceDetailComplete,false);assert.ok(fact.sourceMissingCriteria.length>0)
 assert.ok(fact.jobDescription.length>100)
 const proof=await verifyCurrentEpamProgram({html:body(role),sourceUrl:role.url,nativeRecord:rows[0].nativeRecord,read:async url=>{
  const packet=packets.find(p=>p.url===url);assert.ok(packet,'Only current declared resources');return body(packet)
 }})
 assert.equal(proof.programsAndStylesRechecked,true)
})
test('EPAM current build still rejects altered native country and application CMS',()=>{
 const row=parseCurrentIndex(body(index))[0]
 const changed=structuredClone(row);changed.nativeRecord.country[0].name='Canada'
 assert.throws(()=>parseCurrentRole(body(role),changed,at),/countries|country|India/i)
 const html=body(role).replace('"show_job_listing_pages":false','"show_job_listing_pages":true')
 assert.notEqual(html,body(role))
 assert.throws(()=>parseCurrentRole(html,row,at),/original-cms-or-application-rules-changed/)
})
test('EPAM current declared resource bytes cannot change under the reviewed build',async()=>{
 const row=parseCurrentIndex(body(index))[0]
 await assert.rejects(verifyCurrentEpamProgram({html:body(role),sourceUrl:role.url,nativeRecord:row.nativeRecord,read:async url=>body(packets.find(p=>p.url===url))+';unreviewed=true;'}),/program-or-styling-changed/)
})
test('EPAM current first ten own roles retain original native criteria through their reviewed style variants',()=>{
 const rows=parseCurrentIndex(body(index))
 for(const row of rows){
  const packet=packets.findLast(p=>p.url===row.sourceUrl);assert.ok(packet)
  const fact=parseCurrentRole(body(packet),row,packet.capturedAt)
  assert.equal(fact.country,'India');assert.equal(fact.sourceScopeComplete,false)
  assert.equal(fact.sourceDetailComplete,false)
  assert.ok(fact.jobDescription?.length>100,row.title+': '+fact.sourceDetailFailureKind)
 }
})
