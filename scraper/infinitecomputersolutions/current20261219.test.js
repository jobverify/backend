import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-20261219.json.gz',import.meta.url)))),byURL=new Map(fixture.packets.map(p=>[p.url,p]))
const corporate='https://www.infinite.com/careers/',native='https://careers.infinite.com/TGNewUI/Search/Home/Home?partnerid=26656&siteid=5008',firstDetail=fixture.packets[7].url
function harness(change=()=>{}){const calls=[],counts=new Map();return{calls,fetchImpl:async(url,init)=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
 const p=byURL.get(url);assert.ok(p,'Only genuinely declared original URLs');const seen=(counts.get(url)??0)+1;counts.set(url,seen)
 const state={url,status:p.status,headers:structuredClone(p.headers),body:Buffer.from(p.bodyBase64,'base64').toString(),seen};change(state);calls.push(url)
 return Object.defineProperty(new Response(state.body,{status:state.status,headers:state.headers}),'url',{value:state.url})
}}}
async function current(io,options={}){const original=globalThis.fetch;globalThis.fetch=io.fetchImpl;try{return await run({...options,fetchImpl:io.fetchImpl,requestIntervalMs:0})}finally{globalThis.fetch=original}}
test('Infinite current migration preserves ten unqualified native vacancies without city or entity country inference',async()=>{
 const io=harness(),jobs=await current(io),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observation=readSourceObservationEvidence(jobs,'infinitecomputersolutions')
 assert.equal(jobs.length,0);assert.equal(io.calls.length,34);assert.equal(audit.observedRecordCount,10);assert.equal(audit.heldRecords.length,10);assert.equal(audit.qualifiedIndiaRecords,0)
 assert.ok(audit.heldRecords.every(r=>r.country===null&&r.sourceDetailComplete===false&&r.nativeModel.Jobdetails.JobDetailQuestions.length>0))
 assert.equal(audit.opening.models.search.TotalCount,596);assert.deepEqual(audit.opening.models.search.HotJobs,audit.closing.models.search.HotJobs);assert.deepEqual(audit.opening.models.details.map(r=>r.model.Jobdetails),audit.closing.models.details.map(r=>r.model.Jobdetails))
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 assert.equal(observation.observedRecordCount,10);assert.equal(observation.observedVacancyCount,10);assert.equal(observation.companyIndiaTotal,null)
})
for(const addition of ['<style>a{display:none}</style>','<iframe src="https://example.invalid"></iframe>','<script>window.location="https://example.invalid"</script>'])test('Infinite corporate current context rejects introduced hiding or execution carrier '+addition.slice(0,12),async()=>{
 const io=harness(s=>{if(s.url===corporate)s.body=s.body.replace('</body>',addition+'</body>')});await assert.rejects(current(io),/corporate.*context|whole.*publisher/i);assert.equal(io.calls.length,2)
})
test('Infinite canonical redirect target is checked rather than followed automatically',async()=>{
 const io=harness(s=>{if(s.status===301)s.headers.location='https://example.invalid/careers/'});await assert.rejects(current(io),/redirect/i);assert.equal(io.calls.length,1)
})
test('Infinite current native context rejects an introduced active template carrier',async()=>{
 const io=harness(s=>{if(s.url===native)s.body=s.body.replace('</body>','<svg><template><script>window.newRecruitment=true</script></template></svg></body>')});await assert.rejects(current(io),/native.*context|whole.*native/i)
})
test('Infinite current whole search programme is rechecked in the closing phase',async()=>{
 const script=fixture.packets[3].url,io=harness(s=>{if(s.url===script&&s.seen===2)s.body+=';window.newRecruitment=true'});await assert.rejects(current(io),/programme/i)
})
test('Infinite closing native full criteria disagreement cannot be dropped from its raw record',async()=>{
 const io=harness(s=>{if(s.url===firstDetail&&s.seen===2)s.body=s.body.replace('Dynatrace','UNREVIEWED-REQUIREMENT')});await assert.rejects(current(io),/native.*context|criteria|detail|closing/i)
})
test('Infinite explicit legacy callbacks remain an explicitly selected compatibility path',async()=>{
 const sentinel=Object.freeze({owner:'explicit legacy callback'});let calls=0
 try{await run({fetchPage:async()=>{calls++;throw sentinel}});assert.fail('Legacy callback must throw its sentinel')}catch(error){assert.equal(error,sentinel)}assert.equal(calls,1)
})
test('Infinite second genuine hidden-login carrier stays raw and unqualified while recruitment observations remain held',async()=>{
 const variant=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/login-carrier-variant-20261219.json.gz',import.meta.url)))),io=harness(s=>{if(s.url===native)s.body=Buffer.from(variant.packet.bodyBase64,'base64').toString()}),jobs=await current(io)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,10);assert.equal(jobs.nativeCollectionEvidence.hiddenLoginFormQualified,false);assert.equal(jobs.nativeCollectionEvidence.fullBrowserDocumentEquivalent,false)
 assert.equal(jobs.nativeCollectionEvidence.opening.originals[2].sha256,variant.packet.sha256)
})
test('Infinite known unqualified login form does not admit a new executable carrier',async()=>{
 const io=harness(s=>{if(s.url===native){const start=s.body.indexOf('<form id="frmSMSiteLoginAccount"'),end=s.body.indexOf('</form>',start);s.body=s.body.slice(0,end)+'<script>window.newRecruitment=true</script>'+s.body.slice(end)}});await assert.rejects(current(io),/native.*context|login.*context/i)
})
test('Infinite mixed native and legacy transports are rejected before acquisition',async()=>{
 let calls=0;await assert.rejects(run({fetchImpl:async()=>{calls++;throw Error('current read')},fetchPage:async()=>{calls++;throw Error('legacy read')}}),/mixed|legacy.*transport/i);assert.equal(calls,0)
})
for(const key of ['maxJobs','maxPages'])for(const value of [0,-1,1])test('Infinite unsupported '+key+'='+value+' cannot manufacture a capped inventory',async()=>{
 const io=harness();await assert.rejects(current(io,{[key]:value}),/caps.*unsupported|unsupported.*caps/i);assert.equal(io.calls.length,0)
})
