import test from 'node:test'
import assert from 'node:assert/strict'
import {runCurrentDaloopaData} from './nativeData20261115.js'
import {createDaloopaReplay,withDaloopaReplayClock} from './fixtures/replayNativeData20261115.js'
const versions=['d17-hc-20261217043910','d17-7h-20261217043847']
// Counterfactual version-branch test on historical whole records. Actual
// Dec18 opening/closing45 data were independently captured byte-identical.
const replay=change=>createDaloopaReplay((bytes,p)=>{if(!p.label.startsWith('detail-'))return bytes;let text=bytes.toString().replace(/"v":"[^"]+"/,'"v":'+JSON.stringify(versions[p.phase==='opening'?0:1]));if(change)text=change(text,p);return Buffer.from(text)})
test('new observed replica pair closes only otherwise identical complete native data',async()=>{
 const io=replay(),jobs=await withDaloopaReplayClock(()=>runCurrentDaloopaData({fetchImpl:io.fetchImpl}));assert.equal(jobs.length,2);assert.ok(jobs.every(j=>j.nativeOriginalEnvelope.v===versions[0]&&j.nativeClosingOriginalEnvelope.v===versions[1]&&!j.lifecycleCleanupAllowed&&!j.sourceScopeComplete))
})
for(const[name,change]of[['mixed earlier deployment',text=>text.replace(versions[1],'d17-gs-20261203051455')],['new unknown deployment',text=>text.replace(versions[1],'d17-unreviewed')],['changed native data',text=>text.replace(/("activeApplicationCount":)(\d+)/,(_,prefix,n)=>prefix+(Number(n)+1))]])test('new pair holds '+name,async()=>{const io=replay((text,p)=>p.phase==='closing'?change(text):text);await withDaloopaReplayClock(()=>assert.rejects(runCurrentDaloopaData({fetchImpl:io.fetchImpl}),e=>e.code==='DALOOPA_NATIVE_DATA_GAP'))})
