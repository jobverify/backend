import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Offline closing tests forbid network')}
const {run}=await import('./script.js')
const read=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/'+name+'-20261220.json.gz',import.meta.url))))
const opening=read('canonical'),closing=read('closing'),redirect=read('configured')
for(const mutation of['genuine','new-executable','hidden-main'])test(`current closing context ${mutation} preserves raw and proper scope`,async t=>{
 let count=0
 t.mock.method(globalThis,'fetch',async url=>{
  count++;url=String(url)
  if(count===1||count===4)return{status:308,url,headers:new Headers(redirect.headers),body:null}
  if(count===3)return Object.defineProperty(new Response('<html><title>SYNTHETIC unqualified public employer</title></html>',{headers:{'content-type':'text/html'}}),'url',{value:url})
  const packet=count===2?opening:closing;let html=Buffer.from(packet.bodyBase64,'base64').toString()
  if(count===5&&mutation!=='genuine'){
   const changed=mutation==='new-executable'?html.replace('self.__next_f.push([1,','window.unreviewed();self.__next_f.push([1,'):html.replace('<main','<main hidden')
   assert.notEqual(changed,html);html=changed
  }
  return Object.defineProperty(new Response(html,{headers:packet.headers}),'url',{value:url})
 })
 const result=await run().then(jobs=>({jobs}),error=>({error}));assert.equal(count,5)
 if(mutation==='genuine'){
  assert.equal(result.error,undefined);assert.equal(result.jobs.length,0);assert.equal(result.jobs.nativeCollectionEvidence.browserActivationVerified,false)
  assert.equal(result.jobs.nativeCollectionEvidence.rawDocuments.at(-1).html,Buffer.from(closing.bodyBase64,'base64').toString())
 }else{assert.equal(result.jobs,undefined);assert.equal(result.error.nativeCollectionEvidence.rawDocuments.length,3);assert.equal(result.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)}
})
