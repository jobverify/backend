import test from'node:test'
import assert from'node:assert/strict'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{createGreenhousePairScraper}from'../shared/greenhousePairNative20261027.js'
import{getScraperCatalog,createCatalogScraper}from'../providers/index.js'
import{readInventoryEvidence}from'../utils/inventoryEvidence.js'
import{readNativeDocument}from'../utils/activeNativeHtml.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-public-ats-20261218/dutchie-current.json.gz',import.meta.url))))
const config={source:'dutchie',companyName:'Dutchie',boardToken:'thedutchie',companyCareerPage:'https://dutchie.com/business/careers',
 currentPublicDeclaration:{url:'https://api.greenhouse.io/v1/boards/thedutchie/departments?content=true',bytes:4844,sha256:'e086e4960aaeba065c1dcf80d440aa4e6a28218976fdf68f3cde5a1c2cdddec9'}}
const activeDeclaration=readNativeDocument(fixture.responses[config.companyCareerPage].body).nodes(node=>node.tag==='script'&&node.raw?.includes(config.currentPublicDeclaration.url))[0].raw
const run=async(mutate=()=>{},registered=false)=>{
 const calls=[],counts=new Map();let audit
 const load=async(url,options={})=>{
  assert.equal(options.method||'GET','GET');assert.ok(fixture.responses[url],'only current declared public routes are requested: '+url)
  calls.push(url);const occurrence=(counts.get(url)||0)+1;counts.set(url,occurrence)
  const response=structuredClone(fixture.responses[url]);mutate({url,occurrence,response,calls})
  return{...response,ok:response.status===200,text:async()=>response.body}
 }
 const settings={fetchImpl:load,fetchPage:load,fetchJson:async(url,options)=>JSON.parse((await load(url,options)).body),onAudit:value=>{audit=value}}
 const jobs=await(registered?createCatalogScraper(getScraperCatalog().find(row=>row.source==='dutchie')).run(settings):createGreenhousePairScraper(config).run(settings))
 return{jobs,calls,audit,evidence:readInventoryEvidence(jobs)}
}
test('Dutchie exact active employer declaration binds all current native rows and explicit role-owned US offices through closing inventory',async()=>{
 const {jobs,calls,audit,evidence}=await run()
 assert.equal(evidence.listingComplete,true,evidence.reason)
 assert.equal(evidence.reportedTotal,7);assert.equal(evidence.indiaFacetCount,0);assert.equal(jobs.length,0)
 assert.equal(calls.length,8);assert.equal(audit.nativeJobs.length,7)
 const raw=JSON.parse(fixture.responses['https://boards-api.greenhouse.io/v1/boards/thedutchie/jobs?content=true'].body)
 for(const row of raw.jobs){const job=audit.nativeJobs.find(job=>job.jobId===String(row.id));assert.deepEqual(job.nativeRecord,row);assert.equal(job.nativeApiDescriptionHtml,row.content);assert.equal(job.country,'United States');assert.equal(job.companyDomain,'dutchie.com')}
})
test('Dutchie registered catalog runs current employer declaration and full native source parser',async()=>{
 const {audit,evidence}=await run(()=>{},true);assert.ok(audit);assert.equal(evidence.listingComplete,true,evidence.reason)
})
for(const [label,modify]of[
 ['wrong native account',body=>body.replace('boards/thedutchie/departments','boards/other/departments')],
 ['inert HTML script',body=>body.replace('<script>'+activeDeclaration+'</script>','<template><script>'+activeDeclaration+'</script></template>')],
 ['non-executable script type',body=>body.replace('<script>'+activeDeclaration+'</script>','<script type="text/plain">'+activeDeclaration+'</script>')],
 ['inert script comment',body=>body.replace("fetch('https://api.greenhouse.io/v1/boards/thedutchie/departments?content=true')","/*fetch('https://api.greenhouse.io/v1/boards/thedutchie/departments?content=true')*/")],
])test('Dutchie cannot bind current inventory through '+label,async()=>{
 const {calls,evidence}=await run(c=>{if(c.url===config.companyCareerPage){const changed=modify(c.response.body);assert.notEqual(changed,c.response.body);c.response.body=changed}})
 assert.equal(calls.length,1);assert.equal(evidence.listingComplete,false);assert.equal(evidence.indiaFacetCount,null)
})
for(const label of ['Remote | Worldwide','Remote | India'])test('Dutchie keeps ambiguous or mixed geography incomplete: '+label,async()=>{
 const {evidence}=await run(c=>{if(c.url.endsWith('/jobs?content=true')){const p=JSON.parse(c.response.body);p.jobs[0].location.name=label;c.response.body=JSON.stringify(p)}})
 assert.equal(evidence.listingComplete,false);assert.equal(evidence.indiaFacetCount,null)
})
test('Dutchie closing-only active employer declaration changes retain incomplete totals',async()=>{
 const {evidence}=await run(c=>{if(c.url===config.companyCareerPage&&c.occurrence===2)c.response.body=c.response.body.replace('boards/thedutchie/departments','boards/other/departments')})
 assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null)
})
