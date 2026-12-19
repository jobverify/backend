import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const source='jktyreandindustriesltd'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const provider=()=>getScraperCatalog().find(item=>item.source===source)
function transport(t,{drift=false}={}){
 const calls=[]
 t.mock.method(globalThis,'fetch',async(input,init={})=>{
  const url=String(input);calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials})
  assert.ok(calls.length<=8,'Extra registered acquisition is forbidden')
  const packet=fixture.responses.find(item=>item.url===url);assert.ok(packet,'Only saved declared originals allowed')
  let body=Buffer.from(packet.bodyBase64,'base64')
  if(drift&&url===fixture.responses[0].url)body=Buffer.from(body.toString().replace(/<title>[^<]*<\/title>/,'<title>Changed current publisher</title>'))
  return Object.defineProperties(new Response(body,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 })
 return calls
}
test('default registered route retains current holds without automatic empty recovery',async t=>{
 const calls=transport(t),jobs=await createCatalogScraper(provider()).run({requestIntervalMs:0})
 assert.equal(calls.length,8,'Only the reviewed opening/closing chain may run')
 assert.equal(jobs.length,0);assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
 assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,4)
 assert.equal(readSourceObservationEvidence(jobs,source).recordKind,'departments')
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('default registered rejection cannot launch generic soft-failure recovery',async t=>{
 const calls=transport(t,{drift:true});let failed
 try{await createCatalogScraper(provider()).run({requestIntervalMs:0})}catch(error){failed=error}
 assert.ok(failed?.message?.includes('current native document identity changed'),'Retain current source rejection')
 assert.equal(calls.length,1,'Current rejection owns the request boundary')
 assert.equal(failed.softFailureRecruitmentRecovery,undefined)
})
for(const drift of [false,true])test('explicit generic recovery cannot replace reviewed current '+(drift?'rejection':'holds'),async t=>{
 const calls=transport(t,{drift});let recoveryCalls=0,failed,jobs
 const recovery={fetchImpl:async()=>{recoveryCalls++;throw Error('Recovery must not be entered')}}
 try{jobs=await createCatalogScraper(provider()).run({requestIntervalMs:0,emptyOnlyRecovery:recovery,softFailureRecovery:recovery})}catch(error){failed=error}
 assert.equal(recoveryCalls,0);assert.equal(calls.length,drift?1:8)
 if(drift)assert.ok(failed?.message?.includes('current native document identity changed'))
 else{assert.equal(jobs.length,0);assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined);assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,4)}
})
