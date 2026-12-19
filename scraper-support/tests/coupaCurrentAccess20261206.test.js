import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,JOBS_PAGE_URL} from '../../scraper/coupasoftwareinc/script.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/coupasoftwareinc/test-data/current-initial-20261206.json.gz',import.meta.url))))
test('Coupa preserves the captured 403 challenge and stops after its first original response',async()=>{
 const receipt=capture.responses[0],previous=globalThis.fetch,calls=[]
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return Object.defineProperty(new Response(Buffer.from(receipt.rawBodyBase64,'base64'),{status:receipt.status,headers:receipt.headers}),'url',{value:receipt.finalUrl})}
 try{await assert.rejects(run(),error=>{
  assert.equal(error.status,403);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.abortRetries,true);assert.equal(error.lifecycleCleanupAllowed,false)
  assert.equal(error.originalResponse.status,403);assert.equal(error.originalResponse.headers['cf-ray'],receipt.headers['cf-ray']);return true
 });assert.equal(calls.length,1);assert.equal(calls[0].url,JOBS_PAGE_URL);assert.equal(calls[0].options.redirect,'manual')}
 finally{globalThis.fetch=previous}
})
test('Coupa preserves a challenge redirect and never follows its Location',async()=>{
 const previous=globalThis.fetch,calls=[]
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return Object.defineProperty(new Response('',{status:302,headers:{location:'/sitecaptcha.html?out=%2Fen%2Fjobs%2F'}}),'url',{value:url})}
 try{await assert.rejects(run(),error=>error.status===302&&error.failureKind==='blocked_or_access_denied'&&error.originalResponse.headers.location==='/sitecaptcha.html?out=%2Fen%2Fjobs%2F');assert.equal(calls.length,1);assert.equal(calls[0].options.redirect,'manual')}
 finally{globalThis.fetch=previous}
})
test('Coupa stops the detail origin after its first denied response',async()=>{
 const listing='<title>Jobs - Explore opportunities to make an impact. | Coupa Careers</title><h1>Shape your career at Coupa</h1><p>Displaying 1 to 2 of 2 matching jobs</p>'+[123,124].map(id=>'<article><h2><a href="/en/jobs/engineer-'+id+'/">Engineer - '+id+'</a></h2><ul><li>Pune, India</li><li>Engineering</li><li>Hybrid</li></ul></article>').join('')
 let requests=0
 const jobs=await run({fetchText:async()=>listing,fetchDetailPage:async url=>{requests++;return{status:403,url,headers:{'cf-mitigated':'challenge'},html:'Access denied'}}})
 assert.equal(requests,1);assert.equal(jobs.length,2);assert.ok(jobs.every(j=>j.sourceDetailComplete===false&&j.sourceListingComplete===false))
})
