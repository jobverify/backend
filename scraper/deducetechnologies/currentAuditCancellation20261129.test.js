import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,HOMEPAGE_URL} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-apply-invitation-20261129.json.gz',import.meta.url)))),sha=b=>createHash('sha256').update(b).digest('hex')
function headers(p){let h=new Headers();for(const line of Buffer.from(p.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){if(line.startsWith('HTTP/'))h=new Headers();else{const at=line.indexOf(':');if(at>0)h.append(line.slice(0,at),line.slice(at+1).trim())}}return h}
function harness(){const calls=[];return{calls,run(options={}){return run({requestIntervalMs:0,fetchImpl:async(url,init={})=>{calls.push(String(url));const p=packets.find(p=>p.url===String(url));assert.ok(p,'No new native route');assert.equal(init.method,'GET');assert.ok(calls.length<=2);const b=Buffer.from(p.bodyBase64,'base64');assert.equal(sha(b),p.bodySHA256);const r=new Response(b,{status:p.status,headers:headers(p)});Object.defineProperty(r,'url',{value:p.finalUrl});return r},...options})}}}
function complete(h){assert.equal(h.calls.length,2);assert.equal(h.calls[0],HOMEPAGE_URL);assert.match(h.calls[1],/\/assets\/index-CUpWknyj\.js$/)}
const later=ms=>new Promise(resolve=>setTimeout(resolve,ms))
test('caller cancellation at a synchronous audit throw retains the exact frozen reason',async()=>{
 const h=harness(),caller=new AbortController(),reason=Object.freeze({caller:'Deduce sync audit stop'}),observer=Object.freeze({observer:'sync failure'})
 await assert.rejects(h.run({signal:caller.signal,onAudit:()=>{caller.abort(reason);throw observer}}),error=>error===reason);complete(h)
})
test('caller cancellation at an asynchronous audit rejection retains the exact frozen reason',async()=>{
 const h=harness(),caller=new AbortController(),reason=Object.freeze({caller:'Deduce async audit stop'}),observer=Object.freeze({observer:'async failure'})
 await assert.rejects(h.run({signal:caller.signal,onAudit:()=>{caller.abort(reason);return Promise.reject(observer)}}),error=>error===reason);complete(h)
})
test('the native source deadline takes priority over a later observer rejection',async()=>{
 const h=harness(),observer=Object.freeze({observer:'failure after source deadline'})
 await assert.rejects(h.run({timeoutMs:1000,onAudit:async()=>{await later(1100);throw observer}}),error=>error!==observer&&error?.message==='deducetechnologies source deadline exceeded');complete(h)
})
test('an explicit caller reason takes priority when caller and native deadline are both cancelled',async()=>{
 const h=harness(),caller=new AbortController(),reason=Object.freeze({caller:'Deduce stop after source deadline'}),observer=Object.freeze({observer:'late failure'})
 await assert.rejects(h.run({signal:caller.signal,timeoutMs:1000,onAudit:async()=>{await later(1100);caller.abort(reason);throw observer}}),error=>error===reason);complete(h)
})
test('a synchronous observer failure without cancellation retains its exact identity',async()=>{
 const h=harness(),observer=Object.freeze({observer:'Deduce sync failure without cancellation'})
 await assert.rejects(h.run({onAudit:()=>{throw observer}}),error=>error===observer);complete(h)
})
test('an asynchronous observer failure without cancellation retains its exact identity',async()=>{
 const h=harness(),observer=Object.freeze({observer:'Deduce async failure without cancellation'})
 await assert.rejects(h.run({onAudit:()=>Promise.reject(observer)}),error=>error===observer);complete(h)
})
test('normal audit delivery remains cloned and cannot change the partial native evidence',async()=>{
 const h=harness(),jobs=await h.run({onAudit:a=>{a.sourceNativeRaw[0].declaredTarget='https://other.example/';a.lifecycleCleanupAllowed=true}});complete(h)
 assert.equal(jobs.length,0);assert.match(jobs.nativeCollectionEvidence.sourceNativeRaw[0].declaredTarget,/^https:\/\/docs\.google\.com\/forms\/d\/e\//);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readSourceObservationEvidence(jobs,'deducetechnologies').observedRecordCount,1)
})
test('a caller already cancelled before entry retains its reason without a native read',async()=>{
 const h=harness(),caller=new AbortController(),reason=Object.freeze({caller:'Deduce no reads'});caller.abort(reason);await assert.rejects(h.run({signal:caller.signal}),error=>error===reason);assert.equal(h.calls.length,0)
})
