import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test,{before,after} from 'node:test'
import {parse} from 'acorn'
import {run} from './script.js'
import catalog from './catalog.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(packet=>{
 const body=Buffer.from(packet.bodyBase64,'base64')
 assert.equal(createHash('sha256').update(body).digest('hex'),packet.sha256)
 return [packet.url,{...packet,body:body.toString('utf8')}]
}))
const originalFetch=globalThis.fetch
before(()=>{globalThis.fetch=async()=>{throw Error('Unexpected network in Abnormal fixture test')}})
after(()=>{globalThis.fetch=originalFetch})
const apiURL='https://api.ashbyhq.com/posting-api/job-board/abnormal.ai'
const stamp='2026-12-06T10:00:00.000Z'
const native=JSON.parse(packets.get(apiURL).body)
const first=native.jobs.find(row=>row.address?.postalAddress?.addressCountry==='India')
const firstRole='https://abnormal.ai/careers/jobs/'+first.id
const updateApp=(packet,change)=>{
 const doc=readNativeDocument(packet.body),script=doc.nodes(n=>n.tag==='script'&&n.raw?.includes('window.__appData'))[0]
 const assignment=parse(script.raw,{ecmaVersion:'latest'}).body[0].expression
 const app=JSON.parse(script.raw.slice(assignment.right.start,assignment.right.end));change(app)
 packet.body=packet.body.replace(script.raw,script.raw.slice(0,assignment.right.start)+JSON.stringify(app)+script.raw.slice(assignment.right.end))
}
const replay=async(change=()=>{},options={})=>{
 const reads=[],counts=new Map()
 const read=async(url,json)=>{
  assert.ok(packets.has(url),'Unexpected public endpoint: '+url)
  const count=(counts.get(url)||0)+1;counts.set(url,count);reads.push(url)
  const packet={url,count,body:packets.get(url).body}
  if(json)packet.json=JSON.parse(packet.body)
  change(packet)
  return json?packet.json:packet.body
 }
 const jobs=await run({fetchText:url=>read(url,false),fetchJson:url=>read(url,true),requestIntervalMs:0,now:()=>stamp,...options})
 return {jobs,reads,audit:jobs.nativeCollectionEvidence}
}

test('current employer-declared Ashby inventory returns all six India roles with complete criteria',async()=>{
 const {jobs,reads,audit}=await replay()
 assert.equal(jobs.length,6)
 assert.equal(new Set(jobs.map(j=>j.jobId)).size,6)
 assert.equal(reads.filter(url=>url===apiURL).length,2)
 assert.equal(reads.at(-1),apiURL)
 assert.ok(reads.every(url=>!url.includes('greenhouse')))
 assert.equal(audit.sourceScopeComplete,true)
 assert.equal(audit.sourceCompanyWideScopeComplete,false)
 assert.equal(audit.closingInventoryMatches,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,84)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,6)
 for(const job of jobs){
  assert.equal(job.country,'India')
  assert.ok(job.sourceDetailComplete&&job.sourceApplicationQualificationComplete)
  assert.ok(job.jobDescription.length>1000)
  assert.equal(job.jobDescription,job.nativeSourceRecord.descriptionHtml)
  assert.equal(job.postingDate,job.nativeSourceRecord.publishedAt)
  assert.equal(job.originalPostingDate,null)
  assert.equal(job.scrapedAt,stamp)
  assert.match(job.applyUrl,/^https:\/\/jobs\.ashbyhq\.com\/abnormal\.ai\/[-a-f0-9]{36}\/application$/)
  if(job.location==='India'){assert.equal(job.city,null);assert.equal(job.state,null)}
 }
})

test('registered and source catalogs use Ashby with no stale Greenhouse counts or binding',()=>{
 const registered=getScraperCatalog().find(p=>p.source==='abnormalsecurity')
 for(const provider of [catalog,registered]){
  assert.equal(provider.atsPlatform,'ashby')
  assert.equal(provider.boardToken,'abnormal.ai')
  assert.equal(provider.companyCareerPage,'https://abnormal.ai/careers')
  assert.equal(provider.verifiedPublicJobCount,null)
  assert.equal(provider.verifiedIndiaJobCount,null)
  assert.equal(provider.bindingEvidence,null)
  assert.equal(provider.backfillMode,'live-parser')
 }
})

test('the runner reconciles all native candidates, India details and explicit foreign exclusions',async()=>{
 const {jobs}=await replay(),provider=getScraperCatalog().find(p=>p.source==='abnormalsecurity')
 const assessment=assessSoftFailureAcquisition(provider,jobs),health=assessment.runnerOutcome.detailHealth
 assert.equal(health.complete,true)
 assert.equal(health.nativeCollections[0].observedListingRows,84)
 assert.equal(health.nativeCollections[0].candidateDetails,84)
 assert.equal(health.nativeCollections[0].parsedDetails,6)
 assert.equal(health.nativeCollections[0].excludedDetails,78)
 assert.equal(health.nativeCollections[0].countsReconciled,true)
 assert.equal(assessment.runnerOutcome.partial??false,false)
 assert.equal(assessment.filterCounts.old,4)
})

for(const [name,change] of [
 ['duplicate identity',p=>p.jobs.push(p.jobs[0])],
 ['inactive listed role',p=>{p.jobs[0].isListed=false}],
 ['foreign board application',p=>{p.jobs[0].applyUrl=p.jobs[0].applyUrl.replace('/abnormal.ai/','/another-employer/')}],
 ['truncated inventory',p=>p.jobs.pop()],
 ['partial page',p=>{p.hasMore=true}],
 ['failed envelope',p=>{p.success=false}],
 ['explicit country conflicts with India label',p=>{p.jobs.find(r=>r.id===first.id).address.postalAddress.addressCountry='United States'}],
 ['native schema changed',p=>{p.apiVersion='2'}],
])test('rejects '+name+' without treating it as zero inventory',async()=>{
 await assert.rejects(replay(packet=>{if(packet.url===apiURL)change(packet.json)}))
})

test('missing explicit country retains a source coverage hold',async()=>{
 const {jobs,audit}=await replay(packet=>{
  if(packet.url===apiURL)delete packet.json.jobs.find(row=>row.id===first.id).address.postalAddress.addressCountry
 })
 assert.equal(jobs.length,5);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.ok(audit.failures.some(f=>f.stage==='native-country'))
})

test('a hidden rendered role card cannot be replaced by Flight data',async()=>{
 await assert.rejects(replay(packet=>{
  if(packet.url==='https://abnormal.ai/careers/open-roles')packet.body=packet.body.replace('href="/careers/jobs/'+first.id+'"','hidden href="/careers/jobs/'+first.id+'"')
 }),/rendered listing/)
})

test('inert employer handoff cannot authorize the ATS',async()=>{
 await assert.rejects(replay(packet=>{if(packet.url==='https://abnormal.ai/careers')packet.body='<template>'+packet.body+'</template>'}),/careers identity/)
})

for(const [name,change] of [
 ['wrong employer',app=>{app.organization.organizationId='other-company'}],
 ['wrong role',app=>{app.posting.id='00000000-0000-0000-0000-000000000000'}],
 ['unlisted role',app=>{app.posting.isListed=false}],
 ['confidential role',app=>{app.posting.isConfidential=true}],
 ['maintenance page',app=>{app.maintenanceMode=true}],
 ['changed workplace',app=>{app.posting.locationName='United States'}],
 ['changed secondary workplace',app=>{app.posting.secondaryLocationNames=['United States']}],
 ['changed criteria',app=>{app.posting.descriptionHtml+='<p>Additional mandatory qualification.</p>'}],
])test('holds one native application with '+name+' and retains the other qualified roles',async()=>{
 const {jobs,audit}=await replay(packet=>{if(packet.url===first.applyUrl)updateApp(packet,change)})
 assert.equal(jobs.length,5);assert.ok(!jobs.some(job=>job.jobId===first.id))
 assert.equal(audit.sourceScopeComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(audit.failures.some(f=>f.id===first.id))
 const health=assessSoftFailureAcquisition(getScraperCatalog().find(p=>p.source==='abnormalsecurity'),jobs).runnerOutcome.detailHealth
 assert.equal(health.nativeCollections[0].countsReconciled,true)
 assert.equal(health.nativeCollections[0].unextractedDetailFailures,1)
})

test('hidden corporate criteria do not qualify a role from API text alone',async()=>{
 const {jobs,audit}=await replay(packet=>{if(packet.url===firstRole)packet.body=packet.body.replace('<main ','<main hidden ')})
 assert.equal(jobs.length,5);assert.equal(audit.sourceScopeComplete,false)
})

test('later inline application data replacement is not silently ignored',async()=>{
 const {jobs,audit}=await replay(packet=>{
  if(packet.url!==first.applyUrl)return
  const doc=readNativeDocument(packet.body),script=doc.nodes(n=>n.tag==='script'&&n.raw?.includes('window.__appData'))[0]
  packet.body=packet.body.replace(script.raw,script.raw+'\nwindow.__appData.posting.isListed=false;')
 })
 assert.equal(jobs.length,5);assert.equal(audit.sourceScopeComplete,false)
})

test('a closing application change holds the affected role',async()=>{
 const {jobs,audit}=await replay(packet=>{if(packet.url===first.applyUrl&&packet.count===2)updateApp(packet,app=>{app.posting.applicationDeadline='2026-12-31T00:00:00Z'})})
 assert.equal(jobs.length,5);assert.ok(audit.failures.some(f=>f.stage==='native-detail'&&f.phase==='closing'))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('changed closing API criteria invalidates the acquisition',async()=>{
 await assert.rejects(replay(packet=>{if(packet.url===apiURL&&packet.count===2)packet.json.jobs[0].descriptionHtml+='<p>Changed</p>'}),/changed during collection/)
})

test('positive caller limits retain a coverage hold and zero means unlimited',async()=>{
 const limited=await replay(()=>{},{maxJobs:2})
 assert.equal(limited.jobs.length,2);assert.equal(limited.audit.limited,true);assert.equal(sourceLifecycleCleanupForbidden(limited.jobs),true)
 assert.equal((await replay(()=>{},{maxJobs:0})).jobs.length,6)
})

for(const status of [403,429])test('registered acquisition stops after native HTTP '+status,async()=>{
 const reads=[],provider=getScraperCatalog().find(p=>p.source==='abnormalsecurity')
 await assert.rejects(createCatalogScraper(provider).run({now:()=>stamp,requestIntervalMs:0,fetchImpl:async(url,options)=>{
  reads.push(url);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'manual')
  assert.equal(options.body,undefined)
  const denied=url===first.applyUrl,body=denied?'Access unavailable':packets.get(url)?.body
  assert.ok(body,'Unexpected request '+url)
  return Object.defineProperty(new Response(body,{status:denied?status:200,headers:{'content-type':url===apiURL?'application/json':'text/html'}}),'url',{value:url})
 }}),error=>error.status===status)
 assert.equal(reads.at(-1),first.applyUrl);assert.equal(reads.filter(url=>url===first.applyUrl).length,1)
})

test('caller cancellation is propagated without a public read',async()=>{
 const controller=new AbortController(),reason=Error('caller stopped source');controller.abort(reason)
 await assert.rejects(run({signal:controller.signal,fetchText:async()=>assert.fail('Unexpected request')}),error=>error===reason)
})

test('source deadline terminates a stalled response',async()=>{
 await assert.rejects(run({timeoutMs:25,requestIntervalMs:0,fetchImpl:()=>new Promise(()=>{})}),/source deadline exceeded/)
})
