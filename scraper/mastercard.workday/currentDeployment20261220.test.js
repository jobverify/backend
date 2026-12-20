import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readCurrentRobots,readCurrentSitemap} from './currentNative20261120.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publication-20261220.json.gz',import.meta.url)))),provider=getScraperCatalog().find(row=>row.source==='mastercard'),home='https://careers.mastercard.com/us/en/',robots='https://careers.mastercard.com/robots.txt',map=home+'sitemap.xml',query=home+'search-results',firstRole=fixture.packets.find(p=>p.url.includes('/job/')).url,firstID=firstRole.split('/').at(-2),at=new Date(fixture.sourceClocks[0].epoch).toISOString(),text=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8')
function editModel(html,change){const dom=document(html),script=dom.nodes(n=>n.tag==='script'&&!n.attrs.src&&n.raw.includes('phApp.ddo ='))[0],tree=parse(script.raw,{ecmaVersion:'latest'}),node=tree.body.find(n=>n.type==='ExpressionStatement'&&n.expression.type==='AssignmentExpression'&&n.expression.left.object?.name==='phApp'&&n.expression.left.property?.name==='ddo').expression.right,model=JSON.parse(script.raw.slice(node.start,node.end));change(model);return html.slice(0,script.openEnd)+script.raw.slice(0,node.start)+JSON.stringify(model)+script.raw.slice(node.end)+html.slice(script.closeStart)}
function collect(change=()=>{}){
 const calls=[],counts=new Map();let mutations=0,harnessError
 const promise=createCatalogScraper(provider).run({now:()=>at,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  try{
   const n=counts.get(url)??0;counts.set(url,n+1);const packet=fixture.packets.filter(p=>p.url===url)[n];assert(packet,'No uncaptured request '+url+' #'+n)
   assert.deepEqual(Object.keys(init).sort(),['cache','credentials','headers','method','redirect','signal']);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,cache:init.cache,headers:init.headers},packet.request);assert.equal(init.body,undefined)
   const p={...packet,headers:{...packet.headers},text:text(packet)},changed=change(p,url,n);if(changed)mutations++;calls.push(url)
   return Object.defineProperties(new Response(p.text,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
  }catch(error){harnessError=error;throw error}
 }}).then(jobs=>{if(harnessError)throw harnessError;return jobs})
 return{calls,promise,get mutations(){return mutations}}
}
test('current capture preserves 26 genuine bodies, direct sitemap and nine paired role URLs',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,26);assert.equal(fixture.sourceClocks.length,1);assert.deepEqual(fixture.rejectedRequests,[])
 for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(p.status,200);assert.equal(p.finalURL,p.url);assert.equal(p.redirected,false);assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}
 assert.equal(readCurrentRobots(text(fixture.packets.find(p=>p.url===robots))),map)
 const declared=readCurrentSitemap(text(fixture.packets.find(p=>p.url===map)),'urlset');assert.equal(declared.links.length,682);assert.equal(declared.lastModifiedIsPublication,false)
 for(const url of new Set(fixture.packets.filter(p=>p.url.includes('/job/')).map(p=>p.url))){assert(declared.links.includes(url));assert.equal(fixture.packets.filter(p=>p.url===url).length,2)}
})
test('registered current publication retains nine India jobs and incomplete company coverage',async()=>{
 const io=collect(),jobs=await io.promise,audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.deepEqual(io.calls,fixture.packets.map(p=>p.url));assert.equal(io.mutations,0);assert.equal(jobs.length,9);assert.equal(audit.openingNativeRecords.length,10);assert.equal(audit.fullCriteriaIndiaJobs,9);assert.equal(audit.heldNativeRoles.length,1);assert.equal(audit.heldNativeRoles[0].id,'R-275112')
 assert(jobs.every(job=>job.country==='India'&&job.nativeEmployerDisplayName==='Mastercard'&&job.sourceDetailComplete&&job.jobDescription.length>3000&&job.sourceNativeRoleVersions.length===2&&!job.sourceScopeComplete&&!job.lifecycleCleanupAllowed))
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.backendApplicationActivationVerified,false);assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(assessment.runnerOutcome.success,true);assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
test('foreign robots declaration stops before a sitemap request',async()=>{
 const io=collect((p,url)=>{if(url===robots){p.text=p.text.replace(map,'https://other.example/us/en/sitemap.xml');return true}})
 await assert.rejects(io.promise,/native|publisher/i);assert.deepEqual(io.calls,[home,robots]);assert.equal(io.mutations,1)
})
test('declared XML entities remain refused before listing or role reads',async()=>{
 const io=collect((p,url)=>{if(url===map){p.text='<!DOCTYPE urlset [<!ENTITY x "bad">]>'+p.text;return true}})
 await assert.rejects(io.promise,/native|XML|bound/i);assert.deepEqual(io.calls,[home,robots,map]);assert.equal(io.mutations,1)
})
test('closing literal sitemap withdrawal holds the affected job before any detail read',async()=>{
 const io=collect((p,url,n)=>{if(url===map&&n===1){p.text=p.text.replaceAll(firstRole,home+'withdrawn-role');return true}}),jobs=await io.promise
 assert.equal(io.mutations,1);assert.equal(jobs.length,8);assert(!io.calls.includes(firstRole));assert(!jobs.some(job=>job.requisitionId===firstID));assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('unselected global count drift cannot turn bounded selected jobs into full inventory',async()=>{
 const io=collect((p,url,n)=>{if(url===query&&n===1){p.text=editModel(p.text,m=>m.eagerLoadRefineSearch.totalHits++);return true}}),jobs=await io.promise
 assert.equal(io.mutations,1);assert.equal(jobs.length,9);assert.equal(jobs.nativeCollectionEvidence.nativeOpeningClosingQueryMatch,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('closing selected country contradiction holds the affected job before detail reads',async()=>{
 const io=collect((p,url,n)=>{if(url===query&&n===1){p.text=editModel(p.text,m=>{m.eagerLoadRefineSearch.data.jobs.find(row=>row.jobId===firstID).country='Canada'});return true}}),jobs=await io.promise
 assert.equal(io.mutations,1);assert.equal(jobs.length,8);assert(!io.calls.includes(firstRole));assert(!jobs.some(job=>job.requisitionId===firstID))
})
test('complete200 closing role country contradiction holds the affected job',async()=>{
 const io=collect((p,url,n)=>{if(url===firstRole&&n===1){p.text=editModel(p.text,m=>{m.jobDetail.data.job.country='Canada'});return true}}),jobs=await io.promise
 assert.equal(io.mutations,1);assert.equal(jobs.length,8);assert(!jobs.some(job=>job.requisitionId===firstID));assert.equal(io.calls.length,26)
})
test('closing access denial stops subsequent origin reads and keeps company coverage held',async()=>{
 const io=collect((p,url,n)=>{if(url===firstRole&&n===1){p.status=403;p.text='Denied';return true}}),jobs=await io.promise
 assert.equal(io.mutations,1);assert.equal(io.calls.length,10);assert.equal(io.calls.at(-1),firstRole);assert.equal(jobs.length,1);assert.equal(jobs[0].sourceDetailComplete,false);assert.deepEqual(jobs.nativeCollectionEvidence.deniedOrigins,['https://careers.mastercard.com']);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('registered entry preserves opaque caller cancellation before any public read',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'current-capture-control'});controller.abort(reason);let reads=0
 await assert.rejects(createCatalogScraper(provider).run({signal:controller.signal,fetchImpl:async()=>{reads++;throw Error('No read expected')}}),error=>error===reason);assert.equal(reads,0)
})
