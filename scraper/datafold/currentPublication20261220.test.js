import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-publication-20261220.json.gz',import.meta.url)))),provider=getScraperCatalog().find(row=>row.source==='datafold'),at=new Date(capture.sourceClocks[0].epoch).toISOString(),text=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
async function collect(change=()=>{},options={}){
 let calls=0,changes=0,deniedReaders=0,disposals=0,harnessError,jobs,error
 const fetchImpl=async(url,init)=>{
  try{
   const packet=capture.packets[calls++];assert(packet,'Unexpected additional request');assert.equal(url,packet.url)
   assert.deepEqual(Object.keys(init).sort(),[...(packet.request.method==='POST'?['body']:[]),'credentials','headers','method','redirect','signal'])
   assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers,...(init.body===undefined?{}:{body:init.body})},packet.request)
   const edit=change(calls,packet);if(edit)changes++
   if(edit?.status){
    const body=new ReadableStream({cancel(){disposals++}},{highWaterMark:0}),response=Object.defineProperty(new Response(body,{status:edit.status,headers:packet.headers}),'url',{value:packet.finalURL})
    response.body.getReader=()=>{deniedReaders++;throw Error('Denied entity must stay unread')};return response
   }
   return Object.defineProperties(new Response(edit?.text??Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,statusText:packet.statusText,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
  }catch(e){harnessError=e;throw e}
 }
 try{jobs=await createCatalogScraper(provider).run({now:at,requestIntervalMs:0,fetchImpl,...options})}catch(e){error=e}
 if(harnessError)throw harnessError
 return{jobs,error,calls,changes,deniedReaders,disposals}
}
const changedJSON=(packet,change)=>{const value=JSON.parse(text(packet));change(value);return{text:JSON.stringify(value)}}

test('genuine current originals retain twelve GETs and six employer-declared read-only queries',()=>{
 assert.equal(capture.synthetic,false);assert.equal(capture.packets.length,18);assert.equal(capture.sourceClocks.length,19);assert.deepEqual(capture.rejectedRequests,[])
 assert.equal(capture.packets.filter(p=>p.request.method==='GET').length,12)
 for(const p of capture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(p.status,200);assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}
 const queries=capture.packets.filter(p=>p.request.method==='POST');assert.equal(queries.length,6)
 for(const p of queries){const body=JSON.parse(p.request.body);assert.equal(body.variables.organizationHostedJobsPageName,'datafold');assert.match(body.query,/^\s*query\s/);assert(!/\bmutation\b/.test(body.query));assert.equal(p.url,'https://jobs.ashbyhq.com/api/non-user-graphql?op='+body.operationName)}
})

test('current registered publication qualifies its two foreign roles and complete declared India-empty inventory',async()=>{
 const r=await collect();assert.ifError(r.error);assert.equal(r.calls,18);assert.equal(r.jobs.length,0)
 const a=r.jobs.nativeCollectionEvidence,assessment=assessSoftFailureAcquisition(provider,r.jobs)
 assert.equal(a.observations[0].roles.length,2);assert.equal(a.sourceDeclaredBoardScopeComplete,true);assert.equal(a.sourceCompanyWideScopeComplete,false);assert.equal(a.companyIndiaTotal,null);assert.equal(a.companyGlobalTotal,null)
 assert.equal(a.observations[0].roles[0].country,null);assert.deepEqual(a.observations[0].roles[0].nativeWorkGeography.regions,['European Union'])
 assert.equal(a.declaredBackendAndFinalOriginalResponses.length,8);assert.equal(a.ownGraphQLBackendResponseAcquired,true);assert.equal(a.nativeProgramsExecuted,false);assert.equal(a.applicationsSubmitted,false)
 assert.equal(readInventoryEvidence(r.jobs).status,'verified-empty');assert.equal(readInventoryEvidence(r.jobs).listingComplete,true);assert.equal(assessment.runnerOutcome.success,true);assert.equal(assessment.zeroJobEvidence,'verified-empty')
 // The preserved complete source returns zero output records; its two native
 // foreign observations are retained in the audit, not the runner raw count.
 assert.equal(assessment.runnerOutcome.rawRecords,0)
})

test('a changed employer social identity cannot borrow current publisher authority',async()=>{
 const r=await collect((n,p)=>{if(n!==1)return;const original=text(p);assert(original.includes('https://github.com/datafold'));return{text:original.replaceAll('https://github.com/datafold','https://github.com/other-employer')}})
 assert.equal(r.changes,1);assert.equal(r.calls,1);assert.equal(r.error.nativeContradiction,true)
})

test('a current explicit India country cannot qualify the preserved foreign projection',async()=>{
 const r=await collect((n,p)=>n===3?changedJSON(p,model=>{model.jobs[0].address.postalAddress.addressCountry='India'}):undefined)
 assert.equal(r.changes,1);assert.equal(r.calls,4);assert.equal(r.error.nativeContradiction,true)
})

test('current board and public-feed membership must agree before role queries',async()=>{
 const r=await collect((n,p)=>n===3?changedJSON(p,model=>{model.jobs.pop()}):undefined)
 assert.equal(r.changes,1);assert.equal(r.calls,3);assert.equal(r.error.nativeContradiction,true)
})

for(const status of [401,403,429])test('declared public query '+status+' stops before denied bytes and later requests',async()=>{
 const r=await collect(n=>n===11?{status}:undefined)
 assert.equal(r.calls,11);assert.equal(r.changes,1);assert.equal(r.deniedReaders,0);assert.equal(r.disposals,1);assert.equal(r.error.httpStatus,status);assert.equal(r.error.failureKind,'blocked_or_access_denied')
})

test('declared query board membership must reconcile with the complete native collection',async()=>{
 const r=await collect((n,p)=>n===11?changedJSON(p,model=>{model.data.jobBoardWithTeams.jobPostings.pop()}):undefined)
 assert.equal(r.changes,1);assert.equal(r.calls,11);assert.match(r.error.message,/query\/native public role inventory differs/)
})

test('a missing compensation projection cannot be treated as complete query evidence',async()=>{
 const r=await collect((n,p)=>n===12?changedJSON(p,model=>{delete model.data.jobPosting.compensationTiers}):undefined)
 assert.equal(r.changes,1);assert.equal(r.calls,12);assert.match(r.error.message,/compensation query returned an incomplete/)
})

test('closing declared board changes cannot certify India exclusion',async()=>{
 const r=await collect((n,p)=>n===14?changedJSON(p,model=>{model.data.jobBoardWithTeams.jobPostings[0].title+=' Changed'}):undefined)
 assert.equal(r.changes,1);assert.equal(r.calls,14);assert.match(r.error.message,/query\/native public role inventory differs/)
})

test('final current publisher identity is rechecked after declared query reads',async()=>{
 const r=await collect((n,p)=>n===17?{text:text(p).replaceAll('https://github.com/datafold','https://github.com/other-employer')}:undefined)
 assert.equal(r.changes,1);assert.equal(r.calls,17);assert.equal(r.error.nativeContradiction,true)
})

test('final whole public criteria drift keeps the current inventory unqualified',async()=>{
 const r=await collect((n,p)=>n===18?changedJSON(p,model=>{model.jobs[0].descriptionPlain+=' Additional current condition.'}):undefined)
 assert.equal(r.changes,1);assert.equal(r.calls,18);assert.match(r.error.message,/Final native inventory\/criteria changed/)
})

test('zero caller cap cannot inherit genuine complete-inventory qualification',async()=>{
 const r=await collect(undefined,{maxJobs:0});assert.ifError(r.error);assert.equal(r.calls,0);assert.equal(readInventoryEvidence(r.jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(r.jobs),true)
})

test('registered final audit callback retains the exact caller cancellation reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({current:'audit cancellation'})
 const r=await collect(undefined,{signal:controller.signal,onAudit(){controller.abort(reason)}});assert.equal(r.calls,18);assert.equal(r.error,reason)
})
