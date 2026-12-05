import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {runNative} from './native.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-unavailable-20261129.json.gz',import.meta.url))))
const packets=fixture.packets
const headers=packet=>{
 const result={}
 for(const line of Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){
  if(line.startsWith('HTTP/')){for(const key of Object.keys(result))delete result[key]}
  else{const at=line.indexOf(':');if(at>0)result[line.slice(0,at).toLowerCase()]=line.slice(at+1).trim()}
 }
 return result
}
const reader=(calls,change=response=>response)=>async url=>{
 calls.push(url);const packet=packets.find(p=>p.url===url);assert.ok(packet,'No unrecorded source route')
 return change({url,status:packet.status,headers:headers(packet),body:Buffer.from(packet.bodyBase64,'base64'),bodyComplete:true},packet)
}
test('the genuine current native role-not-found redirect retains typed unavailability and unknown inventory',async()=>{
 const calls=[]
 await assert.rejects(runNative({transport:reader(calls)}),error=>{
  assert.equal(error.code,'IMTF_NATIVE_INCOMPLETE');assert.equal(error.status,302)
  assert.equal(error.failureKind,'upstream_inventory_unavailable');assert.equal(error.softFailure,true);assert.equal(error.abortRetries,true)
  assert.equal(error.lifecycleCleanupAllowed,false);assert.equal(error.sourceScopeComplete,false)
  const audit=error.nativeEvidence
  assert.equal(audit.jobs.length,0);assert.equal(audit.observedListingCount,7);assert.equal(audit.cleanupAllowed,false)
  assert.equal(audit.wholeCompanyScope,false);assert.equal(audit.rawJobs,null);assert.equal(audit.indiaJobs,null)
  assert.equal(audit.failures.length,1);assert.equal(audit.failures[0].code,'IMTF_ROLE_NOT_FOUND')
  return true
 })
 assert.deepEqual(calls,packets.map(p=>p.url))
})
test('another native redirect cannot borrow the typed role-not-found diagnosis',async()=>{
 const calls=[]
 await assert.rejects(runNative({transport:reader(calls,(response,packet)=>packet.status===302?{...response,headers:{...response.headers,location:'https://foreign.invalid/jobs/'}}:response)}),error=>{
  assert.equal(error.code,'IMTF_NATIVE_INCOMPLETE');assert.notEqual(error.failureKind,'upstream_inventory_unavailable')
  assert.match(error.nativeEvidence.failures[0].message,/Redirect changes permitted/);return true
 })
 assert.deepEqual(calls,packets.map(p=>p.url))
})
test('a caller cancellation remains primary over the native unavailable status',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'imtf current stopped'}),calls=[],transport=reader(calls)
 let caught
 try{await runNative({signal:controller.signal,transport:async url=>{const response=await transport(url);if(response.status===302)controller.abort(reason);return response}})}catch(error){caught=error}
 assert.equal(caught,reason);assert.deepEqual(calls,packets.map(p=>p.url))
})
