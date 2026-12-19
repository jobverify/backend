import test from'node:test'
import assert from'node:assert/strict'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{run as nativeRun}from'../../scraper/ebury/script.js'
import{getScraperCatalog,createCatalogScraper}from'../providers/index.js'
import{readInventoryEvidence}from'../utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-public-ats-20261218/ebury-current-handoff.json.gz',import.meta.url))))
const run=async(mutate=()=>{},registered=false)=>{
 const calls=[],counts=new Map();let audit
 const load=async(url,options={})=>{
  assert.equal(options.method||'GET','GET');assert.ok(fixture.responses[url],'only declared public current routes are read: '+url)
  calls.push(url);const occurrence=(counts.get(url)||0)+1;counts.set(url,occurrence)
  const response=structuredClone(fixture.responses[url]);mutate({url,occurrence,response,calls});return response
 }
 const settings={fetchPage:load,fetchJson:async(url,options)=>JSON.parse((await load(url,options)).body),onAudit:value=>{audit=value}}
 const jobs=await(registered?createCatalogScraper(getScraperCatalog().find(row=>row.source==='ebury')).run(settings):nativeRun(settings))
 return{jobs,audit,calls,evidence:readInventoryEvidence(jobs)}
}
test('Ebury follows its currently advertised own role and exact EU client handoff before reconciling full native country inventory',async()=>{
 const {jobs,audit,evidence,calls}=await run()
 assert.equal(jobs.length,0)
 assert.equal(evidence.listingComplete,true,evidence.reason+';'+JSON.stringify(audit.hiringLinks))
 assert.equal(evidence.reportedTotal,1);assert.equal(evidence.indiaFacetCount,0)
 assert.equal(audit.nativeJobs[0].country,'Australia')
 assert.deepEqual(audit.nativeJobs[0].nativeRecord,JSON.parse(fixture.responses['https://boards-api.greenhouse.io/v1/boards/ebury/jobs?content=true'].body).jobs[0])
 assert.ok(calls.includes('https://ebury.com/company/careers/job?gh_jid='+fixture.id))
 assert.ok(calls.includes('https://boards.eu.greenhouse.io/embed/job_board/js?for=ebury'))
})
test('Ebury registered catalog selects the current employer-bound full native source parser',async()=>{
 const {audit,evidence}=await run(()=>{},true)
 assert.ok(audit,'source-owned corporate, client and native detail reconciliation must run')
 assert.equal(evidence.listingComplete,true,evidence.reason)
})
for(const [label,mutate]of[
 ['foreign embedded tenant',c=>{if(c.url.includes('/careers/job?'))c.response.body=c.response.body.replace('?for=ebury','?for=other')}],
 ['changed native query identity',c=>{if(c.url.includes('/embed/job_board/js?'))c.response.body=c.response.body.replace("JOB_ID:       'gh_jid'","JOB_ID:       'other_id'")}],
 ['foreign embedded application account',c=>{if(c.url.includes('/embed/job_board/js?'))c.response.body=c.response.body.replace('embed/job_app?for=ebury','embed/job_app?for=other')}],
 ['inert comment-wrapped client',c=>{if(c.url.includes('/embed/job_board/js?'))c.response.body='/*'+c.response.body+'*/'}],
 ['changed client behavior retaining matching snippets',c=>{if(c.url.includes('/embed/job_board/js?'))c.response.body+='\nGrnhse.UriHelper.getParam=function(){return "other"};'}],
])test('Ebury rejects '+label+' before current own role IDs can bind the native inventory',async()=>{
 await assert.rejects(run(mutate),/binding|handoff|client|tenant|identity/i)
})
test('Ebury checks exact reviewed client bytes again after closing inventory reconciliation',async()=>{
 await assert.rejects(run(c=>{if(c.url.includes('/embed/job_board/js?')&&c.occurrence===2)c.response.body='/*'+c.response.body+'*/'}),/reviewed|client|fingerprint/i)
})
test('Ebury checks the current own role/client binding again during closing reconciliation',async()=>{
 await assert.rejects(run(c=>{if(c.url.includes('/careers/job?')&&c.occurrence===2)c.response.body=c.response.body.replace('?for=ebury','?for=other')}),/binding|handoff|client|tenant|identity/i)
})
