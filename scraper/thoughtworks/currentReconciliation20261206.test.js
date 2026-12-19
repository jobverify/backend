import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test,{before,after} from 'node:test'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {sourceLifecycleCleanupForbidden,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(p=>{
 const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)
 return[p.url,{...p,body:bytes.toString('utf8')}]
}))
const originalFetch=globalThis.fetch
before(()=>{globalThis.fetch=async()=>{throw Error('Unexpected network in Thoughtworks fixture test')}})
after(()=>{globalThis.fetch=originalFetch})
const provider=()=>getScraperCatalog().find(p=>p.source==='thoughtworks')
const stamp='2026-12-06T10:30:00.000Z',CORPORATE_API='https://www.thoughtworks.com/rest/careersv2/jobs',NATIVE_API='https://api.ashbyhq.com/posting-api/job-board/thoughtworks'
const ID='bb1806dc-b82f-4b45-af24-dec7e1df431b',CORPORATE='https://www.thoughtworks.com/careers/jobs/'+ID
const APPLICATION='https://jobs.ashbyhq.com/thoughtworks/'+ID+'/application'
const jsonChange=(packet,change)=>{const data=JSON.parse(packet.body);change(data);packet.body=JSON.stringify(data)}
const appChange=(packet,change)=>{
 const doc=readNativeDocument(packet.body,{sourceRanges:true}),script=doc.nodes(n=>n.tag==='script'&&n.raw?.trim().startsWith('window.__appData'))[0]
 assert.ok(script);const node=parse(script.raw,{ecmaVersion:'latest'}).body[0].expression.right
 const start=script.sourceOpenEnd+node.start,end=script.sourceOpenEnd+node.end,data=JSON.parse(packet.body.slice(start,end))
 change(data);packet.body=packet.body.slice(0,start)+JSON.stringify(data)+packet.body.slice(end)
}
const replay=async(change=()=>{},options={})=>{
 const reads=[],counts=new Map()
 const jobs=await createCatalogScraper(provider()).run({now:()=>stamp,requestIntervalMs:0,fetchPage:async(url,init)=>{
  init.signal?.throwIfAborted();assert.ok(packets.has(url),'Unobserved public endpoint '+url)
  assert.equal(init.method,'GET');assert.equal(init.body,undefined)
  const count=(counts.get(url)||0)+1;counts.set(url,count);reads.push(url)
  const source=packets.get(url),packet={url:source.responseURL||source.url,status:source.status,headers:{...source.headers},body:source.body}
  change({url,count,packet});return packet
 },...options})
 return{jobs,reads,audit:jobs.nativeCollectionEvidence,assessment:assessSoftFailureAcquisition(provider(),jobs)}
}

test('the registered current collector reconciles 39 native roles and both complete India applications',async t=>{
 // Assess this historical capture at its observation clock; production still
 // enforces current evidence freshness independently.
 t.mock.timers.enable({apis:['Date'],now:new Date(stamp)})
 const {jobs,reads,audit,assessment}=await replay()
 assert.equal(jobs.length,2);assert.equal(assessment.eligibleJobs,2)
 assert.equal(assessment.runnerOutcome.detailHealth.complete,true)
 assert.equal(assessment.runnerOutcome.partial??false,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,39)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,2)
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.sourceCompanyWideScopeComplete,false)
 assert.equal(audit.closingInventoryMatches,true)
 assert.equal(reads.at(-1),NATIVE_API)
 assert.ok(reads.filter(u=>u===CORPORATE_API).length>=2)
 for(const job of jobs){
  assert.equal(job.country,'India');assert.equal(job.scrapedAt,stamp)
  assert.equal(job.postingDate,job.nativeSourceRecord.publishedAt)
  assert.equal(job.originalPostingDate,null)
  assert.ok(job.sourceDetailComplete&&job.sourceApplicationQualificationComplete)
  assert.ok(job.sourceDescription.includes('Responsible Use of AI'))
  assert.match(job.applyUrl,/^https:\/\/jobs\.ashbyhq\.com\/thoughtworks\/[-a-f0-9]{36}\/application$/)
 }
 const developer=jobs.find(j=>j.jobId==='bb1806dc-b82f-4b45-af24-dec7e1df431b')
 assert.equal(developer.remoteStatus,null)
 assert.equal(developer.sourceWorkplaceEvidence.status,'conflicting-native-values')
 const consultant=jobs.find(j=>j.jobId==='62de561f-b140-49df-97ff-33c488077598')
 assert.equal(consultant.remoteStatus,'Hybrid');assert.equal(consultant.locations.length,6);assert.equal(consultant.city,null)
})

test('raw corporate criteria and full native records survive the comparison-only legacy HTML projection',async()=>{
 const {jobs,audit}=await replay()
 for(const job of jobs){
  const observation=audit.observations.find(o=>o.listingRecord.sourceSystemId===job.jobId)
  assert.equal(job.jobDescription,observation.criteriaHTML)
  assert.equal(job.sourceDescription,observation.criteriaHTML)
  assert.equal(job.sourceNativeApplicationEvidence.model.posting.descriptionHtml,job.nativeSourceRecord.descriptionHtml)
  assert.ok(job.sourceNativeApplicationEvidence.model.posting.descriptionHtml.includes('&lt;'))
  assert.equal(job.sourceCountryEvidence.countryInferredFromCity,false)
 }
 assert.equal(audit.openingApplications[ID].criteriaComparison.encodedParagraphs,2)
 assert.equal(audit.candidateDetails,39);assert.equal(audit.extractedDetailJobs,2);assert.equal(audit.exclusions.length,37)
 assert.equal(audit.producerProgramsReadAgainAtClosing,true)
 assert.equal(audit.finalInventoryReadAfterDetails,true)
 assert.equal(audit.workplaceDiscrepancies.length,13)
 assert.ok(audit.exclusions.some(row=>row.locations[0].address.postalAddress.addressCountry==='Việt Nam'))
})

for(const [name,change] of [
 ['missing role',data=>{data.jobs.pop()}],
 ['duplicate role',data=>{data.jobs[1]=data.jobs[0]}],
 ['unknown envelope',data=>{data.nextPage='2'}],
 ['unknown role qualifier',data=>{data.jobs[0].newEligibility='India'}],
 ['unlisted role',data=>{data.jobs[0].isListed=false}],
 ['unknown postal country',data=>{data.jobs[0].address.postalAddress.addressCountry='Unknown'}],
 ['missing postal country',data=>{delete data.jobs[0].address.postalAddress.addressCountry}],
 ['secondary India on a foreign role',data=>{const row=data.jobs.find(j=>j.address.postalAddress.addressCountry!=='India');row.secondaryLocations.push({location:'India',address:{postalAddress:{addressCountry:'India',addressLocality:'Bangalore'}}})}],
 ['foreign native application tenant',data=>{data.jobs[0].applyUrl='https://jobs.ashbyhq.com/other/'+data.jobs[0].id+'/application'}],
 ['missing complete assigned address',data=>{const a=data.jobs[0].address.postalAddress;delete a.addressLocality;delete a.addressRegion}],
])test('the complete native inventory rejects '+name,async()=>{
 let applications=0
 await assert.rejects(replay(({url,packet})=>{
  if(url===NATIVE_API)jsonChange(packet,change)
  if(url.endsWith('/application'))applications++
 }),/Thoughtworks current/)
 assert.equal(applications,0)
})

for(const [name,change] of [
 ['employer tenant',data=>{data.organization.organizationId='00000000-0000-0000-0000-000000000000'}],
 ['corporate authority',data=>{data.organization.customJobsPageUrl='https://other.example/careers'}],
 ['role identity',data=>{data.posting.id='00000000-0000-0000-0000-000000000000'}],
 ['unlisted role',data=>{data.posting.isListed=false}],
 ['confidential role',data=>{data.posting.isConfidential=true}],
 ['maintenance mode',data=>{data.maintenanceMode=true}],
 ['assigned locations',data=>{data.posting.secondaryLocationNames.push('Singapore')}],
 ['full description',data=>{data.posting.descriptionHtml+='<p>A new unpublished requirement.</p>'}],
 ['employment type',data=>{data.posting.employmentType='Contract'}],
 ['invalid application deadline',data=>{data.posting.applicationDeadline='yesterday'}],
])test('same-role native application rejects changed '+name,async()=>{
 await assert.rejects(replay(({url,packet})=>{if(url===APPLICATION)appChange(packet,change)}),/Thoughtworks current/)
})

test('matching API/application edits cannot replace or omit the corporate full criteria',async()=>{
 for(const change of [html=>html+'<p>Additional qualification required.</p>',html=>html.replace('Lead Developers','Principal Developers')]){
  await assert.rejects(replay(({url,packet})=>{
   if(url===NATIVE_API)jsonChange(packet,data=>{const row=data.jobs.find(j=>j.id===ID),next=change(row.descriptionHtml);assert.notEqual(next,row.descriptionHtml);row.descriptionHtml=next})
   if(url===APPLICATION)appChange(packet,data=>{data.posting.descriptionHtml=change(data.posting.descriptionHtml)})
  }),/complete corporate and native criteria differ/)
 }
})

test('additional active application assignments invalidate a stale first data block',async()=>{
 await assert.rejects(replay(({url,packet})=>{if(url===APPLICATION)packet.body=packet.body.replace('</body>','<script>window.__appData.posting.isListed=false;</script></body>')}),/additional inline application data program/)
})

test('the corporate mutable updatedAt is retained separately from the native publication date',async()=>{
 const {jobs}=await replay(({url,packet})=>{if(url===CORPORATE_API)jsonChange(packet,data=>{for(const row of data.jobs)row.updatedAt='01-01-2000'})})
 assert.ok(jobs.every(job=>job.sourceListingUpdatedAt==='01-01-2000'&&job.postingDate===job.nativeSourceRecord.publishedAt&&job.originalPostingDate===null))
})

for(const value of ['2000-01-01T00:00:00.000Z','2030-01-01T00:00:00.000Z','not-a-date'])test('native publication '+value+' cannot replace the verified corporate date',async()=>{
 await assert.rejects(replay(({url,packet})=>{if(url===NATIVE_API)jsonChange(packet,data=>{data.jobs.find(row=>row.id===ID).publishedAt=value})}),/Thoughtworks current.*(?:publication|fields)/)
})

for(const [name,target,occurrence,change] of [
 ['corporate inventory',CORPORATE_API,3,packet=>jsonChange(packet,data=>{data.jobs[0].updatedAt='01-01-2000'})],
 ['native inventory',NATIVE_API,2,packet=>jsonChange(packet,data=>{data.jobs[0].team='Changed team'})],
 ['corporate criteria',CORPORATE,3,packet=>{
  const doc=readNativeDocument(packet.body,{sourceRanges:true}),main=doc.nodes(n=>doc.hasClass(n,'cmp-job-details__main'))[0]
  const criteria=packet.body.slice(main.sourceOpenEnd,main.sourceCloseStart)
  const changed=criteria.replace('Job responsibilities','Changed job responsibilities');assert.notEqual(changed,criteria)
  packet.body=packet.body.slice(0,main.sourceOpenEnd)+changed+packet.body.slice(main.sourceCloseStart)
 }],
 ['native application',APPLICATION,2,packet=>appChange(packet,data=>{data.posting.teamNames.push('Changed team')})],
 ['declared embed','https://jobs.ashbyhq.com/thoughtworks/embed?version=2',2,packet=>{packet.body+=';unreviewed()'}],
])test('closing '+name+' drift prevents an opening-only success',async()=>{
 let changed=false
 await assert.rejects(replay(({url,count,packet})=>{if(url===target&&count===occurrence){const old=packet.body;change(packet);assert.notEqual(packet.body,old);changed=true}}),/Thoughtworks current.*(?:closing|program)/)
 assert.equal(changed,true)
})

for(const status of [403,429])test('HTTP '+status+' on the native source stops on its first request',async()=>{
 let terminal=false,reads=0
 await assert.rejects(replay(({url,packet})=>{
  assert.equal(terminal,false,'No reads after denial')
  if(url===NATIVE_API){reads++;terminal=true;packet.status=status;packet.headers['retry-after']='60'}
 }),error=>error.publicReadFailure===true&&error.abortRetries===true)
 assert.equal(reads,1)
})

test('a successful HTTP status carrying an access challenge is not usable inventory',async()=>{
 await assert.rejects(replay(({url,packet})=>{if(url===NATIVE_API)packet.headers['cf-mitigated']='challenge'}),error=>error.publicReadFailure===true)
})

test('foreign final URLs and wrong MIME types cannot authorize the native inventory',async()=>{
 for(const change of [packet=>{packet.url='https://other.example/jobs'},packet=>{packet.headers['content-type']='text/html'}]){
  await assert.rejects(replay(({url,packet})=>{if(url===NATIVE_API)change(packet)}),error=>error.publicReadFailure===true)
 }
})

test('output limits leave cleanup blocked even when all fetched details agree',async()=>{
 const {jobs,audit,assessment}=await replay(undefined,{maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(audit.limited,true);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(assessment.runnerOutcome.partial,true)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
})

test('opaque caller cancellation is preserved before collection and during awaited native reads',async()=>{
 for(const pre of [true,false]){
  const controller=new AbortController(),reason=pre?null:{cancelledByCaller:true}
  if(pre)controller.abort(reason)
  let reads=0
  await assert.rejects(replay(({url})=>{reads++;if(url===NATIVE_API)controller.abort(reason)},{signal:controller.signal}),error=>error===reason)
  assert.equal(reads===0,pre)
 }
})

test('a native empty board or a collection without India cannot silently claim verified zero',async()=>{
 for(const empty of [true,false])await assert.rejects(replay(({url,packet})=>{
  if(url===CORPORATE_API)jsonChange(packet,data=>{data.jobs=empty?[]:data.jobs.filter(row=>row.country!=='India')})
  if(url===NATIVE_API)jsonChange(packet,data=>{data.jobs=empty?[]:data.jobs.filter(row=>row.address.postalAddress.addressCountry!=='India')})
 }),/Thoughtworks current.*(?:empty state|no-India)/)
})

test('closing whole corporate programs must still match their reviewed bytes',async()=>{
 let altered=false
 await assert.rejects(replay(({url,count,packet})=>{
  if(url.includes('clientlib-site.min.')&&count===2){packet.body+=';unreviewed()';altered=true}
 }),/closing whole corporate producer program/)
 assert.equal(altered,true)
})
