import test from 'node:test'
import assert from 'node:assert/strict'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{getScraperCatalog,createCatalogScraper}from'../providers/index.js'
import{readInventoryEvidence}from'../utils/inventoryEvidence.js'
const captured=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-public-ats-20261218/esw-native.json.gz',import.meta.url))))
const run=async({mutate=()=>{},signal}={})=>{
 const queues=new Map(),calls=[];let audit
 for(const response of captured.responses){if(!queues.has(response.url))queues.set(response.url,[]);queues.get(response.url).push(response)}
 const load=async(url,options={})=>{
  assert.equal(options.method||'GET','GET')
  const queue=queues.get(url);assert.ok(queue?.length,'only current declared GETs are requested: '+url)
  const response=structuredClone(queue.shift());calls.push(url);mutate(response,calls)
  return{ok:response.status===200,status:response.status,url:response.finalUrl,body:response.body,text:async()=>response.body}
 }
 const provider=getScraperCatalog().find(row=>row.source==='esw')
 const jobs=await createCatalogScraper(provider).run({signal,fetchImpl:load,fetchPage:load,fetchJson:async(url,options)=>JSON.parse((await load(url,options)).body),onAudit:value=>{audit=value}})
 return{jobs,audit,calls,evidence:readInventoryEvidence(jobs)}
}
test('ESW registered adapter reconciles every current corporate locale, native posting and country office before confirming zero India',async()=>{
 const {jobs,audit,calls,evidence}=await run()
 assert.ok(audit,'the source-owned full current native parser must run')
 assert.equal(evidence.listingComplete,true,evidence.reason)
 assert.equal(evidence.reportedTotal,2)
 assert.equal(evidence.indiaFacetCount,0)
 assert.equal(jobs.length,0)
 assert.equal(calls.length,64)
 assert.equal(audit.nativeJobs.length,2)
 assert.equal(audit.nativeJobs.filter(row=>row.nativeRoleState==='public-opening').length,1)
 assert.deepEqual(audit.nativeJobs.find(row=>row.nativeRoleState==='public-opening').nativeCountryCodes,['ES','IE'])
 const raw=JSON.parse(captured.responses.find(row=>row.url.endsWith('/jobs?content=true')).body)
 for(const row of raw.jobs){const retained=audit.nativeJobs.find(job=>job.jobId===String(row.id));assert.deepEqual(retained.nativeRecord,row);assert.equal(retained.nativeApiDescriptionHtml,row.content)}
})
test('ESW source denial stops after one GET and retains unknown inventory totals',async()=>{
 const {evidence,calls}=await run({mutate:response=>{response.status=403;response.body='Access denied'}})
 assert.equal(calls.length,1)
 assert.equal(evidence.listingComplete,false)
 assert.equal(evidence.reportedTotal,null)
 assert.equal(evidence.indiaFacetCount,null)
})
test('ESW cancelled runs perform no current source requests',async()=>{
 const controller=new AbortController();controller.abort()
 await assert.rejects(run({signal:controller.signal}),{name:'AbortError'})
})
