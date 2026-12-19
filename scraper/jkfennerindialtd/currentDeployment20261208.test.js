import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test,{mock} from 'node:test'
import {run} from './script.js'
import {fixture,currentTransport} from './currentFixture20261208.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const history=JSON.parse(fs.readFileSync(new URL('./test-data/provider-before-20261208.json',import.meta.url)))
const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-data-20261121.json.gz',import.meta.url))))
const ID='6afef8c18464bddc41f7f67e'
mock.method(globalThis,'fetch',async()=>{throw Error('Uncaptured publisher acquisition forbidden in JK regressions')})
const options=io=>({fetchImpl:io.fetchImpl,now:()=>fixture.observedAt})
const provider=()=>getScraperCatalog().find(row=>row.source==='jkfennerindialtd')
const changeFirstModel=mutate=>(packet,_n,context)=>{
 if(!packet.url.includes('GetCareerRequisitionById')||!packet.url.includes(ID))return
 const model=JSON.parse(Buffer.from(packet.bodyBase64,'base64').toString('utf8'));mutate(model,context)
 packet.bodyBase64=Buffer.from(JSON.stringify(model)).toString('base64')
}
async function heldFirst(mutate){
 const io=currentTransport(changeFirstModel(mutate)),jobs=await run(options(io)),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,1);assert.equal(audit.nativePayload.length,1);assert.equal(audit.heldRecords.length,1)
 assert.equal(audit.heldRecords[0].requisitionId,ID);assert.equal(audit.completeInventory,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);return{io,jobs,audit}
}

test('JK current assembled fixture contains17genuine bodies without registered current authority',()=>{
 assert.equal(fixture.packets.length,17);assert.equal(fixture.validCurrentCheck,false)
 assert.equal(fixture.registeredCurrentVacancyRun,false);assert.equal(fixture.completeCurrentCohortVerified,false)
 assert.equal(fixture.originalSignedReadURLsExpiredAtCreation,true)
})
test('JK current build reconciles both complete criteria and QR files with unknown country in34reads',async()=>{
 const io=currentTransport(),jobs=await run(options(io)),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,2);assert.equal(io.calls.length,34);assert.equal(audit.nativePayload.length,2);assert.equal(audit.heldRecords.length,0)
 assert.equal(audit.openingNativeRows,2);assert.equal(audit.closingNativeRows,2);assert.equal(audit.closingReconciled,true)
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.ok(io.calls.every(row=>row.headers['accept-encoding']==='identity'&&!row.headers.authorization&&!row.headers.cookie))
 assert.deepEqual(io.calls.map(row=>row.url),[...fixture.packets,...fixture.packets].map(row=>row.url))
 for(const job of jobs){assert.equal(job.country,null);assert.equal(job.postingDate,null);assert.equal(job.applyUrl,null);assert.equal(job.sourceDetailComplete,false);assert.equal(job.applicationVisited,false);assert.equal(job.sourceQRCodeTargetQualified,false);assert.ok(job.nativeOriginalQRCodeCarrier.bodyBase64);assert.equal(job.nativeOriginalQRCodeCarrier.sha256.length,64)}
 assert.match(jobs[1].sourceNativeCriteriaConflict,/4\+|>4/)
})
test('JK registered current output retains complete source-owned native audit',async()=>{
 const io=currentTransport(),jobs=await createCatalogScraper(provider()).run(options(io))
 assert.equal(jobs.length,2);assert.equal(io.calls.length,34);assert.equal(jobs.nativeCollectionEvidence.nativePayload.length,2)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('JK current metadata preserves the exact old provider and holds dates counts scope and cleanup',()=>{
 const row=provider();assert.equal(row.companyCareerPage,'https://jkfenner.com/about-us/careers')
 assert.equal(row.authoritativeCurrentPublication,true);assert.equal(row.runtimeVerified,false);assert.equal(row.requiresRuntimeVerification,true)
 assert.equal(row.sourceScopeComplete,false);assert.equal(row.sourceListingComplete,false);assert.equal(row.lifecycleCleanupAllowed,false)
 assert.equal(row.verifiedOn,null);assert.equal(row.verifiedPublicJobCount,null);assert.equal(row.verifiedIndiaJobCount,null)
 assert.deepEqual(row.legacyRecruitmentVerification,history)
})
test('JK unknown whole homepage rejects before any programme or legacy route',async()=>{
 const io=currentTransport((packet,n)=>{if(n===1)packet.bodyBase64=Buffer.from('<title>JK Fenner</title><p>Careers</p>').toString('base64')})
 await assert.rejects(run(options(io)),/homepage authority|profile/i);assert.equal(io.calls.length,1)
})
test('JK registered unknown root uses global transport and never generic recovery',async()=>{
 const io=currentTransport((packet,n)=>{if(n===1)packet.bodyBase64=Buffer.from('<title>JK Fenner</title><p>Careers</p>').toString('base64')})
 const stub=mock.method(globalThis,'fetch',io.fetchImpl)
 try{await assert.rejects(createCatalogScraper(provider()).run(),/homepage authority|profile/i);assert.equal(io.calls.length,1)}finally{stub.mock.restore()}
})
test('JK closing cannot switch from the current build to the historical whole root',async()=>{
 const io=currentTransport((packet,n)=>{if(n===18)packet.bodyBase64=historical.packets[0].bodyBase64})
 await assert.rejects(run(options(io)),/homepage authority|profile|closing/i);assert.equal(io.calls.length,18)
})
test('JK changed complete current native app programme rejects before data calls',async()=>{
 const io=currentTransport((packet,n)=>{if(n===8)packet.bodyBase64=Buffer.concat([Buffer.from(packet.bodyBase64,'base64'),Buffer.from('\n// changed')]).toString('base64')})
 await assert.rejects(run(options(io)),/programme|authority/i);assert.equal(io.calls.length,8)
})
test('JK closing QR read signature and expiry may rotate only with the same complete image',async()=>{
 const io=currentTransport((packet,_n,context)=>{
  if(context.occurrence!==2||!packet.url.includes('GetCareerRequisitionById'))return
  const model=JSON.parse(Buffer.from(packet.bodyBase64,'base64').toString('utf8')),before=model.data.qrCodeImage,url=new URL(before)
  url.searchParams.set('se',new Date(Date.parse(fixture.observedAt)+20*60000).toISOString().replace(/\.\d{3}Z$/,'Z'))
  url.searchParams.set('sig','A'.repeat(43)+'=');model.data.qrCodeImage=url.href;context.replaceExpectedURL(before,url.href)
  packet.bodyBase64=Buffer.from(JSON.stringify(model)).toString('base64')
 })
 const jobs=await run(options(io)),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,2);assert.equal(io.calls.length,34);assert.equal(audit.closingReconciled,true)
 assert.notEqual(audit.openingNativeModels[0].data.qrCodeImage,audit.closingNativeModels[0].data.qrCodeImage)
 assert.equal(jobs[0].nativeOriginalQRCodeCarrier.sha256,fixture.packets[13].sha256)
 assert.equal(jobs[0].nativeClosingRawModel.qrCodeImage,audit.closingNativeModels[0].data.qrCodeImage)
})
test('JK unreviewed QR image path is held before that URL is read',async()=>{
 const {io}=await heldFirst(model=>{model.data.qrCodeImage=model.data.qrCodeImage.replace('804ad51224d0472da556470a30a60439','004ad51224d0472da556470a30a60439')})
 assert.ok(io.calls.every(row=>!row.url.includes('004ad51224d0472da556470a30a60439')))
})
for(const [name,mutate]of[
 ['write permission',url=>url.searchParams.set('sp','w')],
 ['expired lease',url=>url.searchParams.set('se','2020-01-01T00:00:00Z')],
 ['extra query field',url=>url.searchParams.set('unreviewed','1')],
])test('JK QR '+name+' remains held without fetching the unqualified carrier',async()=>{
 const {io}=await heldFirst(model=>{const url=new URL(model.data.qrCodeImage);mutate(url);model.data.qrCodeImage=url.href})
 assert.equal(io.calls.filter(row=>row.url.includes('804ad51224d0472da556470a30a60439')).length,0)
})
test('JK changed QR bytes remain held even with the same original model and image path',async()=>{
 const io=currentTransport(packet=>{if(packet.url.includes('804ad51224d0472da556470a30a60439'))packet.bodyBase64=Buffer.concat([Buffer.from(packet.bodyBase64,'base64'),Buffer.from(' changed')]).toString('base64')})
 const jobs=await run(options(io));assert.equal(jobs.length,1);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('JK final closing QR body drift rejects the complete result',async()=>{
 const io=currentTransport((packet,n)=>{if(n===34)packet.bodyBase64=Buffer.concat([Buffer.from(packet.bodyBase64,'base64'),Buffer.from(' changed')]).toString('base64')})
 await assert.rejects(run(options(io)),/closing/i);assert.equal(io.calls.length,34)
})
test('JK actual application declarations stay bound while QR read tokens are normalized',async()=>{
 await heldFirst(model=>{model.data.longURL+='&changed=1'})
})
test('JK unknown new country fields cannot qualify a changed full model',async()=>{
 await heldFirst(model=>{model.data.country='India'})
})
test('JK source cap zero still acquires and reconciles all34current reads',async()=>{
 const io=currentTransport(),jobs=await run({...options(io),maxJobs:0})
 assert.equal(jobs.length,0);assert.equal(io.calls.length,34);assert.equal(jobs.nativeCollectionEvidence.nativePayload.length,2);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('JK current last carrier read preserves the exact opaque caller cancellation reason',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'last-current-QR-carrier'})
 const io=currentTransport((_packet,n)=>{if(n===34)caller.abort(reason)})
 await assert.rejects(run({...options(io),signal:caller.signal}),error=>error===reason);assert.equal(io.calls.length,34)
})
