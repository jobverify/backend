import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readCurrentIqviaListing} from './currentNative.js'
import {createIqviaScraper,JOBS_URL} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-declarations-20261206.json.gz',import.meta.url))))
const packets=new Map(fixture.responses.map(packet=>[packet.url,Buffer.from(packet.rawBodyBase64,'base64').toString('utf8')]))
const programs=[...packets.keys()].filter(url=>url!==JOBS_URL)
const original=packets.get(JOBS_URL)
const old=()=>JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/native-flight-20261115.json.gz',import.meta.url))))
const frame=value=>`<script>self.__next_f.push(${JSON.stringify([1,value])})</script>`
const shell=(url,body)=>`<html><head><title>Working at IQVIA</title><link rel="canonical" href="${url}"></head><body>${body}</body></html>`
const listing=data=>shell(JOBS_URL,programs.map(url=>`<script src="${new URL(url).pathname}"></script>`).join('')
 +`<section id="job-listing"><p>Showing 1 - ${Math.min(12,data.jobs.length)} of ${data.jobs.length} jobs</p><div role="progressbar" aria-valuemin="0" aria-valuemax="${data.jobs.length}" aria-valuenow="${Math.min(12,data.jobs.length)}"></div></section>`
 +frame(`a:I[38206,["5530","static/chunks/5530-5d67379f575ed736.js"],"JobsProvider"]\n1:${JSON.stringify(['$','$La',null,{jobs:data.jobs,children:null}])}\n`))
const detail=data=>shell(data.schema.url,`<h1>${data.own.job_title}</h1><script id="job-posting-schema" type="application/ld+json">${JSON.stringify(data.schema)}</script>`
 +frame(`17:${JSON.stringify(['$','$L3',null,{job:data.own}])}\n20:T${Buffer.byteLength(data.description).toString(16)},${data.description}`))
function replay(t,data,transform=(_url,body)=>body){
 const reads=new Map()
 t.mock.method(globalThis,'fetch',async input=>{
  const url=String(input?.url??input),count=(reads.get(url)??0)+1;reads.set(url,count)
  const body=url===JOBS_URL?listing(data):packets.get(url)??(url===data.schema.url?detail(data):assert.fail('Uncaptured request '+url))
  const value=transform(url,body,count)
  return Object.defineProperty(value instanceof Response?value:new Response(value,{status:200}), 'url',{value:url})
 })
 return reads
}

test('the captured IQVIA all-jobs census proves 3591 native instances and 40 India instances',()=>{
 const current=readCurrentIqviaListing(original)
 assert.equal(current.inventoryProof.reportedTotal,3591)
 assert.equal(current.inventoryProof.indiaInstances,40)
 assert.equal(current.inventoryProof.providerModule,38206)
 assert.equal(current.inventoryProof.pagination,'local-array-slice')
 assert.equal(current.inventoryProof.clients.length,2)
})

test('complete IQVIA census and all own India details are accepted by the runner',async t=>{
 const data=old(),reads=replay(t,data),jobs=await createIqviaScraper().run()
 assert.equal(jobs.length,1)
 const evidence=readInventoryEvidence(jobs)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.listingComplete,true)
 assert.equal(evidence.reportedTotal,2);assert.equal(evidence.indiaFacetCount,1)
 assert.equal(jobs[0].sourceScopeComplete,true);assert.equal(jobs[0].sourceListingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 for(const url of programs)assert.equal(reads.get(url),2)
 const assessment=assessSoftFailureAcquisition({source:'iqvia',zeroResultPolicy:'evidence-required'},jobs)
 assert.equal(assessment.runnerOutcome.success,true)
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true)
 assert.notEqual(assessment.cleanupOptions?.replaceExisting,false)
})

test('a complete IQVIA census with no India instances is verified India zero',async t=>{
 const data=old();data.jobs=data.jobs.filter(row=>row.job_location.address.country!=='India')
 replay(t,data);const jobs=await createIqviaScraper().run()
 assert.equal(jobs.length,0)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs).reportedTotal,1)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0)
 const assessment=assessSoftFailureAcquisition({source:'iqvia',zeroResultPolicy:'evidence-required'},jobs)
 assert.equal(assessment.runnerOutcome.success,true)
 assert.equal(assessment.zeroJobEvidence,'fetched-zero')
})

test('IQVIA visible total cannot exceed its supplied model census',()=>{
 const changed=original.replace('aria-valuemax="3591"','aria-valuemax="3592"')
 assert.notEqual(changed,original)
 assert.throws(()=>readCurrentIqviaListing(changed),/census|total/)
})

test('IQVIA census must be bound to the declared JobsProvider import',()=>{
 const changed=original.replace('1a:I[38206,','1a:I[38207,')
 assert.notEqual(changed,original)
 assert.throws(()=>readCurrentIqviaListing(changed),/census|provider/i)
})

test('IQVIA requires both current inventory client declarations',()=>{
 const changed=original.replaceAll('5530-5d67379f575ed736.js','5530-unreviewed.js')
 assert.throws(()=>readCurrentIqviaListing(changed),/census|client/i)
})

test('changed IQVIA country filter programme stops before native detail reads',async t=>{
 const data=old(),reads=replay(t,data,(url,body)=>url.includes('/5530-')?body.replace('job_location.address.country','job_location.address.city'):body)
 await assert.rejects(createIqviaScraper().run(),/census|programme|program/i)
 assert.equal(reads.has(data.schema.url),false)
})

test('closing IQVIA census programme changes cannot retain complete inventory',async t=>{
 const data=old();replay(t,data,(url,body,count)=>url.includes('/5530-')&&count===2?body+'/* changed */':body)
 await assert.rejects(createIqviaScraper().run(),/census|programme|program/i)
})

test('denied IQVIA current detail never becomes a complete or verified-empty census',async t=>{
 const data=old();replay(t,data,(url,body)=>url===data.schema.url?new Response('Forbidden',{status:403}):body)
 await assert.rejects(createIqviaScraper().run(),error=>error.status===403&&error.abortRetries===true)
})
