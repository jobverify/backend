import test from 'node:test'
import assert from 'node:assert/strict'
import {runCurrentDaloopaData} from './nativeData20261115.js'
import {createDaloopaReplay,withDaloopaReplayClock} from './fixtures/replayNativeData20261115.js'

// The two version tokens were observed on current complete identical native
// data. These are derived supported-data tests against historical whole roles,
// not a claim of a combined live capture for those historical vacancies.
const versions=["d17-gs-20261203051455", "d17-2t-20261203051526"]
function replay(change){return createDaloopaReplay((bytes,packet)=>{
 if(!packet.label.startsWith('detail-'))return bytes
 const index=packet.phase==='opening'?0:1
 let text=bytes.toString().replace(/"v":"[^"]+"/,'"v":'+JSON.stringify(versions[index]))
 if(change)text=change(text,packet)
 return Buffer.from(text)
})}

test('the observed current replica pair closes only complete identical native role data',async()=>{
 const io=replay()
 const jobs=await withDaloopaReplayClock(()=>runCurrentDaloopaData({fetchImpl:io.fetchImpl}))
 assert.deepEqual(jobs.map(job=>job.jobId),['46','45'])
 for(const job of jobs){
  assert.equal(job.nativeOriginalEnvelope.v,versions[0])
  assert.equal(job.nativeClosingOriginalEnvelope.v,versions[1])
  assert.equal(job.nativeRawDataSHA256,job.nativeClosingRawDataSHA256)
  assert.deepEqual(job.nativeDetailData,job.nativeClosingDetailData)
  assert.equal(job.activationVerified,false)
  assert.equal(job.lifecycleCleanupAllowed,false)
 }
})

for(const[name,change]of[
 ['changed native data',text=>text.replace(/("activeApplicationCount":)(\d+)/,(_match,prefix,n)=>prefix+(Number(n)+1))],
 ['a version from another observed pair',text=>text.replace(versions[1],'d17-wq-20261103052123')],
 ['an unreviewed deployment',text=>text.replace(versions[1],'d17-unreviewed-deployment')],
])test('the current replica allowance rejects '+name,async()=>{
 const io=replay((text,packet)=>packet.phase==='closing'?change(text):text)
 await withDaloopaReplayClock(()=>assert.rejects(runCurrentDaloopaData({fetchImpl:io.fetchImpl}),error=>
  error.code==='DALOOPA_NATIVE_DATA_GAP'&&error.lifecycleCleanupAllowed===false))
})
