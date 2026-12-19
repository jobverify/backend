import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from '../../scraper/volkswagengrouptechnologysolutionsindia/script.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import {readCurrentEmployerHandoff,readCurrentGroupPage} from '../../scraper/volkswagengrouptechnologysolutionsindia/currentHandoff20261206.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/volkswagengrouptechnologysolutionsindia/test-data/current-complete-20261206.json.gz',import.meta.url))))
test('Volkswagen uses the current employer-declared portal and reconciles complete target-employer zero',async()=>{
 const previous=globalThis.fetch,calls=[]
 globalThis.fetch=async(input,options)=>{
  const url=String(input?.url??input),r=capture.responses[calls.length]
  if(url!==r?.url)throw Object.assign(Error('Unexpected historical/undeclared URL: '+url),{abortRetries:true})
  assert.equal(options.redirect,'manual');calls.push(url)
  return Object.defineProperty(new Response(Buffer.from(r.rawBodyBase64,'base64'),{status:r.status,headers:r.headers}),'url',{value:r.finalUrl})
 }
 try{const jobs=await run({now:()=>capture.capturedAt});assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty');assert.equal(calls.length,capture.responses.length);assert.equal(jobs.nativeCollectionEvidence.globalUniqueJobs,159)}finally{globalThis.fetch=previous}
})
const body=r=>Buffer.from(r.rawBodyBase64,'base64').toString()
const fixtureReader=(change=(r)=>r)=>{
 const calls=[]
 return{calls,fetchImpl:async(url,options)=>{
  const original=capture.responses[calls.length];assert.equal(url,original.url);assert.equal(options.method,'GET');calls.push(url)
  const r=change({...original,body:body(original)},calls.length-1)
  return Object.defineProperty(new Response(r.body,{status:r.status,headers:r.headers}),'url',{value:r.finalUrl})
 }}
}
test('Volkswagen requires the active employer button and its actual modal destination',()=>{
 const html=body(capture.responses[1]);assert.match(readCurrentEmployerHandoff(html),/^https:\/\/jobs\.volkswagen-group\.com/)
 assert.throws(()=>readCurrentEmployerHandoff('<template>'+html+'</template>'),/careers control/)
 assert.throws(()=>readCurrentEmployerHandoff(html.replace('id="portalway"','id="portalway" disabled')),/careers control/)
 assert.throws(()=>readCurrentEmployerHandoff(html.replace("window.open('https://jobs.volkswagen-group.com/?locale=en_US')","window.open('https://another.example/')")),/destination/)
})
test('Volkswagen does not infer zero from incomplete pages or absent native employer fields',async()=>{
 const reader=fixtureReader();await assert.rejects(run({...reader,maxPages:2}),/page limit/);assert.equal(reader.calls.length,5)
 const listing=capture.responses[3];assert.throws(()=>readCurrentGroupPage(body(listing).replaceAll('headers="hdrFacility"','headers="unrelated"'),listing.url),/column/)
 assert.throws(()=>readCurrentGroupPage('<template>'+body(listing)+'</template>',listing.url),/pagination/)
})
test('Volkswagen leaves newly published target or unreviewed employer names unresolved',async()=>{
 const reader=fixtureReader(r=>({...r,body:r.body.replaceAll('Volkswagen Group of America, Inc.','Volkswagen Group Digital Solutions [India]')}))
 await assert.rejects(run(reader),/Target or unreviewed employer/)
 assert.equal(reader.calls.length,capture.responses.length)
})
test('Volkswagen stops on the first denied page without another origin request',async()=>{
 const reader=fixtureReader((r,index)=>index===4?{...r,status:403,body:'Access denied'}:r)
 await assert.rejects(run(reader),error=>error.status===403&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries)
 assert.equal(reader.calls.length,5)
})
