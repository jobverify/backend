import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261219.json.gz',import.meta.url))))
const api='https://celebal-connect-backend-prod-c2d0ghayhbgjhkc6.centralindia-01.azurewebsites.net/api/jobOpenings/'
const provider=getScraperCatalog().find(row=>row.source==='celebaltechnologies')
function replay(edit=(_url,_count,body)=>body){const calls=[],counts=new Map();return{calls,options:{now:()=>fixture.capturedAt,requestIntervalMs:0,fetchImpl:async(url,init)=>{
 calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
 const count=(counts.get(url)||0)+1;counts.set(url,count);const rows=fixture.packets.filter(p=>p.url===url),packet=rows[count-1]
 assert.ok(packet,'Only captured current public resources: '+url)
 return Object.defineProperty(new Response(edit(url,count,Buffer.from(packet.bodyBase64,'base64').toString()),{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
}}}}
for(const registered of [false,true])test('Celebal current deployment retains21 full India-inclusive roles '+(registered?'through registered pipeline':'directly'),async()=>{
 const io=replay(),jobs=await(registered?createCatalogScraper(provider).run(io.options):run(io.options)),evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,21);assert.equal(evidence.listingComplete,true);assert.equal(evidence.indiaFacetCount,21)
 assert.equal(jobs[0].nativeCollectionEvidence.rawNativeRecords,42)
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceDetailComplete&&job.jobDescription.includes('Responsibilities')))
 assert.equal(io.calls.at(-1),api+'getAllJobs')
 assert.equal(io.calls.length,fixture.packets.length,'Every separately captured opening and closing packet is consumed exactly once')
 const outcome=assessSoftFailureAcquisition(provider,jobs);assert.equal(isCompleteScraperAttempt(outcome.runnerOutcome),true)
})
test('Celebal current deployment rejects changed client bytes before API reads',async()=>{
 const io=replay((url,_count,body)=>url.includes('/pages/careers-')?body+'/* unreviewed program */':body)
 await assert.rejects(run(io.options),/client program changed/)
 assert.equal(io.calls.some(url=>url.startsWith(api)),false)
})
test('Celebal current deployment keeps a caller cap incomplete',async()=>{
 const io=replay(),jobs=await run({...io.options,maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
