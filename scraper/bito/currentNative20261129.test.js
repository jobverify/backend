import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createBitoNativeInventory} from './nativeInventory.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261129.json.gz',import.meta.url))))
const digest=body=>createHash('sha256').update(body).digest('hex')
const response=packet=>({status:packet.status,url:packet.finalUrl,contentType:packet.contentType,body:packet.body})
function replay({signal,onAudit,onRead,fetchPage,requestIntervalMs=0,registered=false}={}){
 let at=0,audit
 const calls=[]
 const work=async()=>{
  const provider=registered?getScraperCatalog().find(row=>row.source==='bito'):null
  const source=registered?createCatalogScraper(provider):createBitoNativeInventory()
  const jobs=await source.run({signal,requestIntervalMs,now:()=>fixture.observedAt,
   fetchPage:async(url,init)=>{
    const packet=fixture.packets[at++];assert.ok(packet,'no extra request beyond the complete actual native graph')
    assert.equal(url,packet.url);assert.equal(init.method,'GET');calls.push(url)
    onRead?.(packet,at-1)
    return fetchPage?fetchPage(url,init,packet,at-1):response(packet)
   },onAudit:value=>{audit=structuredClone(value);return onAudit?.(value)},
  })
  return {jobs,audit,requests:at}
 }
 return {pending:work(),calls}
}
async function exactRejection(pending,reason){let rejected=false;try{await pending}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true)}

test('complete current12 original responses preserve raw bytes and the explicit unresolved country conflict',()=>{
 assert.equal(fixture.packets.length,12)
 for(const packet of fixture.packets){assert.equal(packet.method,'GET');assert.equal(packet.status,200);assert.equal(packet.bodyComplete,true);assert.equal(Buffer.byteLength(packet.body),packet.bodyBytes);assert.equal(digest(packet.body),packet.bodySHA256)}
 assert.equal(fixture.expectedAudit.nativeTotal,1)
 assert.deepEqual(fixture.expectedAudit.roleDocuments[0].workCountries,['US'])
 assert.deepEqual(fixture.expectedAudit.roleDocuments[0].structuredCountries,['IN'])
 assert.equal(fixture.provenance.publisherProgramExecuted,false)
})

test('actual registered12-response replay retains the original audit and partial inventory without promoting India or zero',async()=>{
 const {jobs,audit,requests}=await replay({registered:true}).pending
 assert.equal(requests,12);assert.equal(jobs.length,0);assert.deepEqual(audit,fixture.expectedAudit)
 assert.deepEqual(readInventoryEvidence(jobs),{...fixture.expectedAssessment.inventoryEvidence,lifecycleCleanupAllowed:false})
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null)
 assert.equal(fixture.expectedAssessment.cleanupOptions.replaceExisting,false)
})

for(const reason of [null,Object.freeze({get message(){throw Error('opaque caller reason was inspected')}})])test('a caller abort from the genuine current graph audit preserves exact '+(reason===null?'null':'opaque object'),async()=>{
 const controller=new AbortController()
 await exactRejection(replay({signal:controller.signal,onAudit:()=>controller.abort(reason)}).pending,reason)
})

test('a caller can cancel an audit callback that ignores its signal',async()=>{
 const controller=new AbortController();let started,release,state='pending',rejection
 const begun=new Promise(resolve=>{started=resolve})
 const {pending}=replay({signal:controller.signal,onAudit:()=>{started();return new Promise(resolve=>{release=resolve})}})
 const observed=pending.then(()=>{state='fulfilled'},error=>{state='rejected';rejection=error})
 await begun;controller.abort(null)
 try{await new Promise(resolve=>setImmediate(resolve));assert.equal(state,'rejected');assert.equal(rejection,null)}
 finally{release();await observed}
})

for(const reason of [null,Object.freeze({opaque:'origin pacing caller'})])test('origin pacing preserves the exact caller reason '+(reason===null?'null':'object')+' before another public read',async()=>{
 const controller=new AbortController()
 const {pending,calls}=replay({signal:controller.signal,requestIntervalMs:1000,onRead:(_packet,index)=>{if(index===3)setImmediate(()=>controller.abort(reason))}})
 await exactRejection(pending,reason)
 assert.equal(calls.length,4)
})

test('an injected public-page reader that ignores cancellation cannot retain the caller indefinitely',async()=>{
 const controller=new AbortController();let started,release,state='pending',rejection
 const begun=new Promise(resolve=>{started=resolve})
 const {pending,calls}=replay({signal:controller.signal,fetchPage:(_url,_init,packet)=>{started();return new Promise(resolve=>{release=()=>resolve(response(packet))})}})
 const observed=pending.then(()=>{state='fulfilled'},error=>{state='rejected';rejection=error})
 await begun;controller.abort(null)
 try{await new Promise(resolve=>setImmediate(resolve));assert.equal(state,'rejected');assert.equal(rejection,null);assert.equal(calls.length,1)}
 finally{release();await observed}
})
