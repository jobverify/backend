import test from 'node:test'
import assert from 'node:assert/strict'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{run as runSource}from'../../scraper/extrahop/script.js'
import{getScraperCatalog,createCatalogScraper}from'../providers/index.js'
import{readInventoryEvidence}from'../utils/inventoryEvidence.js'
const captured=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-public-ats-20261218/extrahop-native.json.gz',import.meta.url))))
const offices=JSON.parse(captured.responses.find(row=>row.url.endsWith('/offices')).body).offices
const run=async({mutate=()=>{},registered=false}={})=>{
 const queues=new Map(),calls=[];let audit
 for(const response of captured.responses){if(!queues.has(response.url))queues.set(response.url,[]);queues.get(response.url).push(response)}
 const load=async(url,options={})=>{
  assert.equal(options.method||'GET','GET')
  const queue=queues.get(url);assert.ok(queue?.length,'only current declared GETs are requested: '+url)
  const response=structuredClone(queue.shift());calls.push(url);mutate(response,calls)
  return{ok:response.status===200,status:response.status,url:response.finalUrl,body:response.body,text:async()=>response.body}
 }
 const settings={fetchImpl:load,fetchPage:load,fetchJson:async(url,options)=>JSON.parse((await load(url,options)).body),onAudit:value=>{audit=value}}
 const jobs=await(registered?createCatalogScraper(getScraperCatalog().find(row=>row.source==='extrahop')).run(settings):runSource(settings))
 return{jobs,audit,calls,evidence:readInventoryEvidence(jobs)}
}
test('ExtraHop explicit US office qualifies the compatible Texas restriction and national US timezone label using complete current closing evidence',async()=>{
 const {jobs,audit,calls,evidence}=await run()
 assert.equal(evidence.listingComplete,true,evidence.reason)
 assert.equal(evidence.reportedTotal,23);assert.equal(evidence.indiaFacetCount,0);assert.equal(jobs.length,0)
 assert.equal(calls.length,10)
 const raw=JSON.parse(captured.responses.find(row=>row.url.endsWith('/jobs?content=true')).body)
 assert.equal(audit.nativeJobs.length,raw.jobs.length)
 for(const row of raw.jobs){const job=audit.nativeJobs.find(job=>job.jobId===String(row.id));assert.deepEqual(job.nativeRecord,row);assert.equal(job.nativeApiDescriptionHtml,row.content)}
 for(const id of ['6249917004','6280110004']){
  const job=audit.nativeJobs.find(job=>job.jobId===id)
  assert.deepEqual(job.nativeCountryCodes,['US']);assert.equal(job.country,'United States')
  assert.match(job.sourceLocations[0].countryEvidence,/assigned-native-us-office/)
 }
})
test('ExtraHop registered catalog uses the source-owned native country and closing inventory parser',async()=>{
 const {evidence,audit}=await run({registered:true})
 assert.ok(audit)
 assert.equal(evidence.listingComplete,true,evidence.reason)
})
for(const target of [6249917004,6280110004])for(const [label,modify]of[
 ['a foreign assigned office',row=>{row.offices=[offices.find(office=>office.location==='Canada')]}],
 ['multiple country offices',row=>{row.offices.push(offices.find(office=>office.location==='Canada'))}],
])test('ExtraHop never qualifies native role '+target+' with '+label,async()=>{
 const {evidence}=await run({mutate:response=>{if(response.url.endsWith('/jobs?content=true')){const body=JSON.parse(response.body);modify(body.jobs.find(row=>row.id===target));response.body=JSON.stringify(body)}}})
 assert.equal(evidence.listingComplete,false);assert.equal(evidence.indiaFacetCount,null)
})
for(const [oldLabel,newLabel]of[
 ['Remote (US) | EST','Remote (US) | EST | elsewhere'],
 ['Remote (Texas) ','Remote (Texas) | Europe'],
 ['Remote (Texas) ','Remote (Atlantis)'],
])test('ExtraHop retains unknown geography for '+newLabel,async()=>{
 const {evidence}=await run({mutate:response=>{response.body=response.body.replaceAll(oldLabel,newLabel)}})
 assert.equal(evidence.listingComplete,false);assert.equal(evidence.indiaFacetCount,null)
})
test('ExtraHop requires complete closing country-office reconciliation after qualifying the primary labels',async()=>{
 let reads=0
 const {evidence}=await run({mutate:response=>{if(response.url.endsWith('/offices')&&++reads===2){const body=JSON.parse(response.body);body.offices.find(row=>row.id===4006542004).location='Canada';response.body=JSON.stringify(body)}}})
 assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null)
 assert.match(evidence.reason,/closing|office/)
})
