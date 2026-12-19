import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/registered-20261219.json.gz',import.meta.url))))
const expected=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/registered-20261219-expected.json.gz',import.meta.url))))
test('all27 genuine registered originals reproduce every request, body,54 receipt clocks, native audit and pipeline field with no exclusions',async()=>{
 const realDate=Date,realFetch=globalThis.fetch,audits=[];let index=0,clock=0
 globalThis.Date=new Proxy(realDate,{construct(target,args,newTarget){const site=new Error().stack.split('\n')[2]?.trim()??'';if(args.length||!site.replaceAll('\\','/').includes('/scraper/indusindbank/'))return Reflect.construct(target,args,newTarget);const row=fixture.sourceClockTape[clock++];assert.ok(row);assert.equal(row.site,site);return Reflect.construct(target,[row.epoch],newTarget)}})
 globalThis.fetch=()=>{throw Error('No default/live IO in original replay')}
 try{
  const provider=getScraperCatalog().find(p=>p.source==='indusindbank'),jobs=await createCatalogScraper(provider).run({now:()=>fixture.at,requestIntervalMs:0,onAudit:a=>audits.push(a),fetchImpl:async(url,init)=>{
   const p=fixture.packets[index++];assert.ok(p);assert.deepEqual({url:String(url),method:init.method,headers:init.headers,body:init.body??null,optionKeys:Object.keys(init).sort(),redirect:init.redirect,credentials:init.credentials,signalPresent:init.signal instanceof AbortSignal,signalAborted:init.signal.aborted},p.request)
   const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)
   return Object.defineProperties(new Response(bytes,{status:p.status,headers:p.headers}),{url:{value:p.finalUrl},redirected:{value:p.redirected}})
  }})
  const actual=JSON.parse(JSON.stringify({jobs,nativeCollectionEvidence:jobs.nativeCollectionEvidence,observations:readSourceObservationEvidence(jobs,'indusindbank'),inventory:readInventoryEvidence(jobs),assessment:assessSoftFailureAcquisition(provider,jobs),audits}))
  assert.equal(index,27);assert.equal(index,fixture.packets.length);assert.equal(clock,54);assert.equal(clock,fixture.sourceClockTape.length);assert.deepEqual(actual,expected)
  assert.equal(jobs.nativeCollectionEvidence.nativeRecords.filter(r=>r.detail?.nativeVisibleServerErrors.length).length,17)
  assert.equal(actual.assessment.runnerOutcome.failureKind,'coverage_gap');assert.equal(actual.assessment.runnerOutcome.partial,true);assert.equal(actual.assessment.cleanupOptions.replaceExisting,false)
 }finally{globalThis.Date=realDate;globalThis.fetch=realFetch}
})
