import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test,{before,after} from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(p=>[p.url,p])),stamp='2026-12-06T11:00:00.000Z'
const CAREERS='https://helloalma.com/careers/',PARENT='https://www.springhealth.com/open-roles',CORPORATE_API='https://www.springhealth.com/sh-app/api/jobs'
const NATIVE_API='https://api.ashbyhq.com/posting-api/job-board/deaa6ad2-d184-436b-b69e-17f761da1d94'
const SAMPLE='https://jobs.ashbyhq.com/deaa6ad2-d184-436b-b69e-17f761da1d94/b4860817-c620-4037-92a7-395caeea8fe7/application'
const UNKNOWN='ab07cc01-b512-4380-8df6-026c38bb3809'
const changeJSON=(packet,edit)=>{const data=JSON.parse(packet.body);edit(data);packet.body=JSON.stringify(data)}
const originalFetch=globalThis.fetch
before(()=>{globalThis.fetch=async()=>{throw Error('Unexpected network in Alma replay')}})
after(()=>{globalThis.fetch=originalFetch})
const provider=()=>getScraperCatalog().find(p=>p.source==='alma')
const replay=async(change=()=>{},options={})=>{
 const reads=[],counts=new Map()
 const fetchImpl=async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.body,undefined);assert.equal(init.credentials,'omit')
  const source=packets.get(url);assert.ok(source,'Unobserved URL '+url)
  const count=(counts.get(url)||0)+1;counts.set(url,count);reads.push(url)
  const packet={...source,headers:{...source.headers},body:Buffer.from(source.bodyBase64,'base64').toString()}
  change({url,count,packet})
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL||url})
 }
 const jobs=await createCatalogScraper(provider()).run({now:()=>stamp,fetchImpl,requestIntervalMs:0,...options})
 return {jobs,reads,audit:jobs.nativeCollectionEvidence,assessment:assessSoftFailureAcquisition(provider(),jobs)}
}
test('the registered source follows the current Alma handoff and retains the unresolved remote-country gap',async()=>{
 const {jobs,reads,audit,assessment}=await replay()
 assert.equal(jobs.length,0)
 assert.equal(reads.some(url=>url.includes('greenhouse')),false)
 assert.equal(audit.observedListingCount,115);assert.equal(audit.nativePostingCount,106)
 assert.equal(audit.affiliatedRoleCount,13);assert.equal(audit.explicitBrandedRoleCount,6)
 assert.deepEqual(audit.unresolvedCountryIds,['ab07cc01-b512-4380-8df6-026c38bb3809'])
 assert.equal(audit.closingInventoryMatches,true)
 assert.equal(audit.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(assessment.zeroJobEvidence,'coverage-gap');assert.equal(assessment.runnerOutcome.partial,true)
 assert.equal(reads.at(-1),NATIVE_API);assert.equal(reads.length,12)
})

test('all twelve diagnostic packets retain their genuine response bytes',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.readOnly,true);assert.equal(packets.size,12)
 for(const packet of packets.values()){
  const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(bytes.length,packet.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)
 }
})

test('description-only affiliations and country-free applications remain explicit in the audit',async()=>{
 const {audit,assessment}=await replay()
 assert.equal(audit.affiliatedRecords.filter(row=>!row.title.includes('Alma')&&row.department!=='Alma').length,7)
 const unknown=audit.openingApplications[UNKNOWN]
 assert.equal(unknown.posting.locationName,'Remote');assert.equal(unknown.posting.locationAddress,null)
 assert.deepEqual(unknown.schemas[0].jobLocation.address,{'@type':'PostalAddress'})
 assert.equal(assessment.runnerOutcome.partial,true)
 assert.ok(audit.failures.some(f=>f.stage==='native-detail'&&f.id===UNKNOWN))
 assert.ok(audit.failures.some(f=>f.stage==='parent-employer-scope'))
})

for(const [name,url,edit] of [
 ['current Alma handoff',CAREERS,body=>body.replaceAll('href="'+PARENT+'"','href="https://other.example/jobs"')],
 ['current Alma migration declaration',CAREERS,body=>body.replaceAll('Alma is joining Spring Health!','An unrelated announcement')],
 ['whole parent job program',PARENT,body=>body.replace('Error loading jobs:','Changed error text:')],
])test(name+' must be qualified before acquiring native roles',async()=>{
 let changed=false
 await assert.rejects(replay(input=>{if(input.url===url){const body=edit(input.packet.body);assert.notEqual(body,input.packet.body);input.packet.body=body;changed=true}}),/Alma current/)
 assert.equal(changed,true)
})

for(const [name,edit] of [
 ['missing native role',data=>data.jobs.pop()],
 ['duplicate native role',data=>{data.jobs[1]=data.jobs[0]}],
 ['unlisted role',data=>{data.jobs[0].isListed=false}],
 ['different application tenant',data=>{data.jobs[0].applyUrl='https://jobs.ashbyhq.com/other/test/application'}],
 ['changed complete assigned locations',data=>{data.jobs[0].secondaryLocations.push({location:'Singapore',address:{postalAddress:{addressCountry:'Singapore'}}})}],
 ['missing full criteria',data=>{data.jobs[0].descriptionHtml=''}],
])test(name+' cannot silently change the reconciled inventory',async()=>{
 await assert.rejects(replay(({url,packet})=>{if(url===NATIVE_API)changeJSON(packet,edit)}),/Alma current/)
})

test('a title-only Alma selection cannot turn the combined parent board into a verified zero',async()=>{
 const {jobs,audit}=await replay(({url,packet})=>{
  if(url===NATIVE_API)changeJSON(packet,data=>{for(const row of data.jobs)if(!row.title.includes('Alma')&&row.department!=='Alma')row.descriptionPlain=row.descriptionPlain.replaceAll('Alma','the subsidiary')})
 })
 assert.equal(audit.affiliatedRoleCount,6);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const [name,from,to] of [
 ['employer organization','b0a54273-43f0-46b4-bb32-0d59ccd5752b','00000000-0000-0000-0000-000000000000'],
 ['active publication','"isListed":true','"isListed":false'],
 ['complete criteria','Our mission: eliminating every barrier','Our changed mission: eliminating every barrier'],
])test('changed native application '+name+' is rejected',async()=>{
 await assert.rejects(replay(({url,packet})=>{if(url===SAMPLE){assert.ok(packet.body.includes(from));packet.body=packet.body.replaceAll(from,to)}}),/Alma current/)
})

for(const [name,url,edit] of [
 ['parent collection',CORPORATE_API,packet=>changeJSON(packet,data=>{data.teams[0].roles.pop()})],
 ['native collection',NATIVE_API,packet=>changeJSON(packet,data=>{data.jobs[0].publishedAt='2000-01-01T00:00:00Z'})],
 ['native application',SAMPLE,packet=>{packet.body=packet.body.replaceAll('"applicationDeadline":null','"applicationDeadline":"2030-01-01"')}],
])test('closing '+name+' changes cannot retain an opening-only result',async()=>{
 let changed=false
 await assert.rejects(replay(input=>{if(input.url===url&&input.count===2){const old=input.packet.body;edit(input.packet);assert.notEqual(input.packet.body,old);changed=true}}),/Alma current/)
 assert.equal(changed,true)
})

for(const status of [403,429])test('native HTTP '+status+' stops without retrying or falling back to the retired board',async()=>{
 let denied=false,count=0
 await assert.rejects(replay(({url,packet})=>{assert.equal(denied,false);if(url===NATIVE_API){denied=true;count++;packet.status=status}}),error=>error.publicReadFailure&&error.abortRetries)
 assert.equal(count,1)
})

test('a 200 access challenge and a changed final response URL do not supply native records',async()=>{
 for(const edit of [packet=>{packet.headers['cf-mitigated']='challenge'},packet=>{packet.responseURL='https://other.example/jobs'}]){
  await assert.rejects(replay(({url,packet})=>{if(url===NATIVE_API)edit(packet)}),error=>error.publicReadFailure)
 }
})

test('opaque caller cancellation survives pre-collection and awaited native reads',async()=>{
 for(const pre of [true,false]){
  const controller=new AbortController(),reason=pre?null:{userCancelled:true};if(pre)controller.abort(reason)
  let count=0
  await assert.rejects(replay(({url})=>{count++;if(url===NATIVE_API)controller.abort(reason)},{signal:controller.signal}),error=>error===reason)
  assert.equal(count===0,pre)
 }
})

test('a future explicitly located India role is retained with its actual parent employer and scope hold',async()=>{
 const {jobs,audit}=await replay(({url,packet})=>{
  if(url===NATIVE_API)changeJSON(packet,data=>{data.jobs.find(row=>row.id===UNKNOWN).address={postalAddress:{addressCountry:'India'}}})
 })
 assert.equal(jobs.length,1);assert.equal(jobs[0].jobId,UNKNOWN);assert.equal(jobs[0].country,'India')
 assert.equal(jobs[0].nativeEmployerName,'Spring Health');assert.equal(jobs[0].sourceAffiliationEvidence.descriptionMentionsAlma,true)
 assert.equal(jobs[0].jobDescription,jobs[0].nativeSourceRecord.descriptionHtml)
 assert.equal(jobs[0].postingDate,jobs[0].nativeSourceRecord.publishedAt)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
