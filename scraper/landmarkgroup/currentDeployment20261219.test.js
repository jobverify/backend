import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {collectLandmarkPeopleStrong,PEOPLESTRONG_ORIGIN} from './peopleStrongNative.js'
const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-deployment.json.gz',import.meta.url))))
const old=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261114/current-native.json.gz',import.meta.url))))
const main=PEOPLESTRONG_ORIGIN+'/main-3KYWIY4D.js',lazy=PEOPLESTRONG_ORIGIN+'/chunk-BlAAqLda.js',home=PEOPLESTRONG_ORIGIN+'/home'
// Current authentic client envelopes plus historical role data are an explicitly
// synthetic protocol compatibility control, never current vacancy evidence.
function replay(edit=(text)=>text){
 const calls=[],seen=new Map()
 const read=async(url,options={})=>{
  calls.push({url,method:options.method||'GET',body:options.body??null})
  const key=(options.method||'GET')+' '+url,count=seen.get(key)||0;seen.set(key,count+1)
  const row=current.responses.find(p=>p.url===url)
  if(row)return edit(row.body,url,count)
  const rows=old.responses.filter(p=>p.requestedUrl===url&&p.method===(options.method||'GET')),prior=rows[Math.min(count,rows.length-1)]
  assert.ok(prior,'Undeclared native request '+key);assert.equal(options.body??null,prior.requestBody)
  return edit(old.entities[prior.sha256],url,count)
 }
 return{calls,run:()=>collectLandmarkPeopleStrong({read,delegation:{otherScopes:[home]},now:old.capturedAt})}
}
test('exact December19 bundled anonymous client retains historical business fields and scope holds',async()=>{
 const result=await replay().run()
 assert.equal(result.jobs.length,23);assert.equal(result.rawCount,45);assert.equal(result.complete,false)
 assert.equal(result.report.unknownCountryCount,21);assert.equal(result.report.partialDetailIds.length,3)
 assert.equal(result.report.nativeClient.main,'main-3KYWIY4D.js');assert.equal(result.report.nativeClient.serviceUrl,main)
 assert.equal(result.report.nativeClient.jobModule,'./chunk-BlAAqLda.js');assert.equal(result.report.closingClientMatches,true)
 assert.equal(result.report.cleanupAllowed,false);assert.equal(result.report.verifiedZeroInventory,false)
 for(const job of result.jobs){assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true);assert.equal(job.nativeRequisitionStatus,'OPEN');assert.equal(job.sourceScopeComplete,false)}
})
test('December19 originals retain exact body hashes and HTTP metadata',()=>{
 assert.equal(current.responses.length,3)
 for(const p of current.responses){assert.equal(createHash('sha256').update(p.body).digest('hex'),p.sha256);assert.equal(Buffer.byteLength(p.body),p.bytes);assert.equal(p.responseURL,p.url);assert.ok(p.headers)}
})
for(const [name,url]of[['main',main],['lazy detail',lazy]])test('December19 rejects altered whole '+name+' before any native role query',async()=>{
 const io=replay((text,at)=>at===url?text+';void 0':text)
 await assert.rejects(io.run(),/client|deployment|protocol/);assert.equal(io.calls.some(p=>p.method==='POST'),false)
})
for(const [name,edit]of[
 ['JSON script',s=>s.replace(/(<script\b[^>]*src="main-3KYWIY4D\.js"[^>]*type=")module(")/,'$1application/json$2')],
 ['inert template',s=>s.replace(/<script\b[^>]*src="main-3KYWIY4D\.js"[^>]*><\/script>/,'<template>$&</template>')],
 ['foreign route',s=>s.replace('main-3KYWIY4D.js','https://foreign.invalid/main-3KYWIY4D.js')],
 ['extra attribute',s=>s.replace('src="main-3KYWIY4D.js"','onload="changed()" src="main-3KYWIY4D.js"')],
])test('December19 main must retain its active exact declaration: '+name,async()=>{
 const io=replay((text,url)=>url===home?edit(text):text)
 await assert.rejects(io.run(),/main|declaration|client/);assert.equal(io.calls.some(p=>p.method==='POST'),false)
})
test('December19 altered closing client cannot return opening-only roles',async()=>{
 const io=replay((text,url,count)=>url===main&&count===1?text+';void 0':text)
 await assert.rejects(io.run(),/client|deployment|protocol/)
})
