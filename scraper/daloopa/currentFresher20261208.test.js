import test from 'node:test'
import assert from 'node:assert/strict'
import {runCurrentDaloopaData} from './nativeData20261115.js'
import {createDaloopaReplay,withDaloopaReplayClock} from './fixtures/replayNativeData20261115.js'

// Supported-data regression cases, derived from the historical complete native
// pass. They are not represented as a combined current publisher observation.
function replay(change){return createDaloopaReplay((bytes,packet)=>{
 if(packet.label!=='listing')return bytes
 const value=JSON.parse(bytes);change(value.reqDetailsBOList)
 return Buffer.from(JSON.stringify(value))
})}

test('an unsupported fresher row stays held without blocking independently qualified India roles',async()=>{
 let heldId
 const io=replay(rows=>{const row=rows.find(row=>row.location!=='Remote');assert.ok(row);row.fresher=true;heldId=row.reqId})
 const jobs=await withDaloopaReplayClock(()=>runCurrentDaloopaData({fetchImpl:io.fetchImpl}))
 assert.deepEqual(jobs.map(job=>job.jobId),['46','45'])
 const evidence=jobs.nativeCollectionEvidence
 assert.ok(evidence.heldRows.some(row=>row.id===heldId&&/fresher/.test(row.reason)))
 assert.equal(evidence.nativeOpeningListing.reqDetailsBOList.find(row=>row.reqId===heldId).fresher,true)
 assert.equal(evidence.sourceScopeComplete,false)
 assert.equal(evidence.lifecycleCleanupAllowed,false)
})

test('even an explicit IndiaRemote fresher row cannot become a qualified vacancy',async()=>{
 const io=replay(rows=>{rows.find(row=>row.reqId===46).fresher=true})
 const jobs=await withDaloopaReplayClock(()=>runCurrentDaloopaData({fetchImpl:io.fetchImpl}))
 assert.deepEqual(jobs.map(job=>job.jobId),['45'])
 assert.equal(io.calls.length,10)
 assert.ok(jobs.nativeCollectionEvidence.heldRows.some(row=>row.id===46&&/fresher/.test(row.reason)))
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
})

test('only unsupported fresher candidates cannot prove a verified empty India inventory',async()=>{
 const io=replay(rows=>{for(const row of rows)if([46,45].includes(row.reqId))row.fresher=true})
 await withDaloopaReplayClock(()=>assert.rejects(runCurrentDaloopaData({fetchImpl:io.fetchImpl}),error=>
  error.code==='DALOOPA_NATIVE_DATA_GAP'&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false))
})
