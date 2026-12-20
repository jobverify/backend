import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readParadoxPreload} from '../../scraper-support/shared/paradoxPublicInventory.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/native-current-20261220.json.gz',import.meta.url)))),provider=getScraperCatalog().find(row=>row.source==='gevernova'),index='https://careers.gevernova.com/jobs'
const text=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8'),now=new Date(fixture.sourceClocks[0].epoch)
function transport(change=()=>{}){
 const calls=[],counts=new Map();let mutations=0
 return{calls,get mutations(){return mutations},fetch:async(url,init)=>{
  const packet=fixture.packets[calls.length];assert(packet,'No additional read');assert.equal(url,packet.url);assert.deepEqual(Object.keys(init).sort(),['headers','redirect','signal']);assert.deepEqual({redirect:init.redirect,headers:init.headers},packet.request);assert.equal(init.body,undefined)
  const count=(counts.get(url)??0)+1;counts.set(url,count);calls.push(url);let html=text(packet)
  const changed=change(html,url,count);if(changed){html=changed;mutations++}
  return Object.defineProperties(new Response(Buffer.from(html),{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 }}
}
async function collect(t,io){t.mock.method(globalThis,'fetch',io.fetch);return createCatalogScraper(provider).run({now})}
const rewrite=(html,change)=>{const state=readParadoxPreload(html);change(state.jobSearch);return html.replace(/window\.__PRELOAD_STATE__\s*=\s*[\s\S]*?;\s*window\.__BUILD__/,`window.__PRELOAD_STATE__ = ${JSON.stringify(state)}; window.__BUILD__`)}
test('fresh successful capture retains all 36 genuine bodies and independently recovered page ten',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,36);assert.equal(fixture.sourceClocks.length,1)
 for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(p.status,200);assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}
 assert.equal(fixture.packets.filter(p=>p.url===index+'/page/10').length,2);assert.equal(fixture.packets.some(p=>p.reviewedPartialPaginationStop),false)
})
test('registered current healthy run retains eight complete India jobs and partial inventory',async t=>{
 const io=transport(),jobs=await collect(t,io),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(io.calls.length,36);assert.equal(io.mutations,0);assert.equal(jobs.length,8);assert.equal(audit.observedRecordCount,100);assert.equal(audit.selectedListingPages.length,10);assert.equal(audit.paginationStop,undefined);assert.deepEqual(audit.countDriftEvents,[])
 assert(jobs.every(job=>job.source==='gevernova'&&job.country==='India'&&job.sourceDetailComplete&&job.jobDescription.length>1000&&!job.sourceScopeComplete&&!job.lifecycleCleanupAllowed))
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(assessment.runnerOutcome.success,true)
})
test('controlled unselected count drift still retains rechecked roles without completing inventory',async t=>{
 const io=transport((html,url,count)=>url===index&&count===2?rewrite(html,search=>{search.totalJob++;search.facets.find(f=>f.field==='country').facet_field_keyvalue[0].doc_count++}):undefined)
 const jobs=await collect(t,io);assert.equal(io.mutations,1);assert.equal(jobs.length,8);assert.equal(jobs.nativeCollectionEvidence.countDriftEvents.length,1);assert.equal(jobs.nativeCollectionEvidence.selectedPaginationComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('controlled selected country change remains fatal despite count-drift permission',async t=>{
 const io=transport((html,url,count)=>url===index&&count===2?rewrite(html,search=>{search.totalJob++;search.facets.find(f=>f.field==='country').facet_field_keyvalue[0].doc_count++;search.jobs[0].locations[0].country='India'}):undefined)
 await assert.rejects(collect(t,io),/closing native listing changed/);assert.equal(io.mutations,1);assert.equal(io.calls.length,27)
})
