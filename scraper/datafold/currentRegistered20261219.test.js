import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {createDatafoldScraper} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261219.json.gz',import.meta.url))))
async function replay(change,options={}){
 let calls=0,denialReaders=0,disposals=0
 const fetchImpl=async(url,init)=>{
  const p=capture.packets[calls++];assert.ok(p);assert.equal(url,p.url);assert.equal(init.method,p.method);assert.equal(init.body??null,p.requestBody);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const edited=change?.(calls,p)
  if(edited?.status){const body=new ReadableStream({cancel(){disposals++;edited.cancel?.()}},{highWaterMark:0}),r=Object.defineProperty(new Response(body,{status:edited.status,headers:p.headers}),'url',{value:p.finalUrl});r.body.getReader=()=>{denialReaders++;throw Error('Never acquire denied entity')};return r}
  return Object.defineProperty(new Response(edited?.text??Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }
 try{return{jobs:await createDatafoldScraper().run({fetchImpl,requestIntervalMs:0,now:capture.at,...options}),calls,denialReaders,disposals}}
 catch(error){return{error,calls,denialReaders,disposals}}
}
test('Current registered eighteen-response corpus qualifies only its complete declared foreign board inventory',async()=>{
 const r=await replay();assert.ifError(r.error);assert.equal(r.calls,18);assert.equal(r.jobs.length,0)
 const a=r.jobs.nativeCollectionEvidence;assert.equal(a.sourceDeclaredBoardScopeComplete,true);assert.equal(a.sourceCompanyWideScopeComplete,false)
 assert.equal(a.observations[0].roles.length,2);assert.equal(a.observations[0].roles[0].country,null)
 assert.equal(a.declaredBackendAndFinalOriginalResponses.length,8);assert.equal(readInventoryEvidence(r.jobs).status,'verified-empty')
})
for(const status of[401,403,429])test('Current registered declared-query '+status+' metadata stops before its body or subsequent reads',async()=>{
 const r=await replay(n=>n===11?{status}:undefined);assert.equal(r.error.httpStatus,status);assert.equal(r.error.failureKind,'blocked_or_access_denied')
 assert.equal(r.calls,11);assert.equal(r.denialReaders,0);assert.equal(r.disposals,1)
})
test('Current registered final full model drift cannot certify India exclusion',async()=>{
 const r=await replay((n,p)=>{if(n===18){const value=JSON.parse(Buffer.from(p.bodyBase64,'base64'));value.jobs[0].descriptionPlain+=' Additional condition.';return{text:JSON.stringify(value)}}})
 assert.equal(r.calls,18);assert.equal(r.error.nativeContradiction,true)
})
test('Current registered audit callback preserves exact frozen caller cancellation',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'native audit'})
 const r=await replay(null,{signal:caller.signal,onAudit(){caller.abort(reason)}});assert.equal(r.error,reason);assert.equal(r.calls,18)
})
