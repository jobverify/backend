import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {qualifyQuadeyeWorkplaces} from './currentCollection20261206.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-collection-20261206.json.gz',import.meta.url))))
const LIST='https://www.quadeye.com/jobs',API='https://www.quadeye.com/api/zoho-recruit/job-openings'
const packets=fixture.packets.map(packet=>({...packet,body:Buffer.from(packet.bodyBase64,'base64').toString('utf8')}))
const inventory=JSON.parse(packets.find(p=>p.url===API).body)
const ids=['8','2','37']
// A clearly synthetic three-record inventory subset; each record and own detail
// is an unchanged actual response. This is a regression, not live count proof.
const subset={...inventory,data:inventory.data.filter(p=>ids.includes(p.id))}
function replay(edit=(packet,body)=>body){
 const reads=[],counts=new Map()
 return {reads,options:{requestIntervalMs:0,now:()=> '2026-12-06T03:00:00.000Z',fetchImpl:async(url,init)=>{
  reads.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const packet=packets.find(p=>p.url===url);assert.ok(packet,'Missing captured regression response: '+url)
  counts.set(url,(counts.get(url)??0)+1)
  const body=edit(packet,url===API?JSON.stringify(subset):packet.body,counts.get(url))
  const response=new Response(body,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.responseURL??packet.responseUrl??packet.url});return response
 }}}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked Quadeye network')}))

test('portable captured fixture retains original hashes and distinguishes historical responses from live proof',()=>{
 assert.equal(fixture.currentLiveInventoryProof,false);assert.equal(fixture.syntheticResponses,0)
 assert.equal(packets.length,26)
 for(const packet of packets){const body=Buffer.from(packet.bodyBase64,'base64')
  assert.equal(body.length,packet.bodyBytes)
  assert.equal(createHash('sha256').update(body).digest('hex'),packet.bodySHA256)
 }
 assert.equal(packets.find(packet=>packet.url===LIST).status,200)
})

test('current publisher-local IDs and missing optional dates still yield full own India criteria',async()=>{
 const {options}=replay(),jobs=await run(options)
 assert.deepEqual(jobs.map(j=>j.jobId).sort(),['37','8'])
 assert.ok(jobs.every(j=>j.requisitionId===null&&j.postingDate===null&&j.closingDate===null))
 assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.jobDescription.length>3000))
 assert.equal(jobs.find(j=>j.jobId==='37').sourceNativeLocations.join(', '),'Gurgaon Kty., Uttar Pradesh, India')
 assert.equal(jobs.find(j=>j.jobId==='8').sourceNativeCountry,null)
 assert.equal(jobs.find(j=>j.jobId==='8').sourceCountryEvidenceKind,'employer-office-association')
})

test('generated Chicago IN schema cannot make the actual New York/Chicago role Indian',async()=>{
 const {options}=replay(),jobs=await run(options)
 assert.equal(jobs.some(j=>j.jobId==='2'),false)
 const disposition=jobs.nativeCollectionEvidence.exclusions.find(r=>r.id==='2')
 assert.equal(disposition.reason,'current-public-workplaces-outside-India')
 assert.equal(jobs.nativeCollectionEvidence.countryHolds.length,0)
 assert.equal(jobs.nativeCollectionEvidence.generatedSchemaCountriesUsed,false)
 assert.equal(jobs.nativeCollectionEvidence.officeAuthority.offices.length,8)
 assert.equal(jobs.nativeCollectionEvidence.officeAuthority.offices.find(row=>row.city==='Hong Kong').nativeCountry,'Hong Kong')
})

const editRecord=(id,change)=>(packet,body)=>{
 if(packet.url!==API&&packet.url!==API+'/'+id)return body
 const payload=JSON.parse(body)
 const row=packet.url===API?payload.data.find(row=>row.id===id):payload.data
 change(row);return JSON.stringify(payload)
}

test('complete configured inventory closes after own descriptions and office authority, without executing applications',async()=>{
 const {options,reads}=replay(),jobs=await run(options),audit=jobs.nativeCollectionEvidence
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.lifecycleCleanupAllowed,true)
 assert.equal(audit.criteriaHolds.length,0);assert.equal(audit.countryHolds.length,0)
 assert.equal(audit.generatedSchemaDatesUsed,false)
 assert.equal(audit.publisherCodeExecuted,false)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(reads.at(-1),API)
 assert.ok(reads.lastIndexOf(LIST)>Math.max(...reads.map((url,i)=>url.startsWith(API+'/')?i:-1)))
 assert.ok(jobs.every(job=>job.applicationVisited===false&&job.applicationSubmissionPerformed===false))
 assert.ok(!reads.some(url=>url.includes('/job-apply')))
})

test('registered collector preserves full criteria and configured completion evidence',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const provider=getScraperCatalog().find(row=>row.source==='quadeye'),{options}=replay()
 const jobs=await createCatalogScraper(provider).run(options)
 assert.deepEqual(jobs.map(job=>job.jobId).sort(),['37','8'])
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.ok(jobs.every(job=>job.jobDescription.length>3000&&job.sourceDetailComplete))
})

test('caller cap zero makes no request, and a positive cap retains the missing-coverage hold',async()=>{
 const empty=replay(),zero=await run({...empty.options,maxJobs:0})
 assert.equal(zero.length,0);assert.deepEqual(empty.reads,[]);assert.equal(sourceLifecycleCleanupForbidden(zero),true)
 const capped=replay(),one=await run({...capped.options,maxJobs:1})
 assert.equal(one.length,1);assert.equal(one.nativeCollectionEvidence.fullCriteriaJobs,2)
 assert.equal(one.nativeCollectionEvidence.callerResultCapApplied,true)
 assert.equal(one.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(one),true)
 assert.equal(capped.reads.at(-1),API)
})

test('closing changes in an unselected role invalidate the whole collection',async()=>{
 const {options}=replay((packet,body,count)=>{
  if(packet.url!==API||count!==2)return body
  const payload=JSON.parse(body);payload.data.find(row=>row.id==='37').UnknownClosingField='changed'
  return JSON.stringify(payload)
 })
 await assert.rejects(run({...options,maxJobs:1}),/closing configured inventory/)
})

for(const [name,change,reason] of [
 ['invalid calendar',row=>{row.Date_Opened='2026-02-30'},/Impossible native calendar/],
 ['expiry before publication',row=>{row.Date_Opened='2026-12-05';row.Target_Date='2026-12-04'},/expiry precedes publication/],
])test('actual optional native dates are validated: '+name,async()=>{
 const {options}=replay(editRecord('8',change)),jobs=await run(options)
 assert.deepEqual(jobs.map(job=>job.jobId),['37'])
 assert.match(jobs.nativeCollectionEvidence.criteriaHolds.find(row=>row.id==='8').reason,reason)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('native expiry excludes a closed role without using generated schema dates',async()=>{
 const {options}=replay(editRecord('8',row=>{row.Date_Opened='2026-12-01';row.Target_Date='2026-12-05'})),jobs=await run(options)
 assert.deepEqual(jobs.map(job=>job.jobId),['37'])
 assert.equal(jobs.nativeCollectionEvidence.exclusions.find(row=>row.id==='8').reason,'native-expired')
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
})

for(const [name,change] of [
 ['identity',row=>{row.id='999'}],
 ['criteria',row=>{row.Job_Description+='<p>Different own requirement.</p>'}],
])test('own '+name+' disagreement holds the affected role and source completion',async()=>{
 const {options}=replay((packet,body)=>{
  if(packet.url!==API+'/8')return body
  const payload=JSON.parse(body);change(payload.data);return JSON.stringify(payload)
 }),jobs=await run(options)
 assert.deepEqual(jobs.map(job=>job.jobId),['37'])
 assert.match(jobs.nativeCollectionEvidence.criteriaHolds.find(row=>row.id==='8').reason,/own public criteria\/fields mismatch/)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('explicit native country conflicting with an India workplace remains unresolved',async()=>{
 const {options}=replay(editRecord('8',row=>{row.Country='US'})),jobs=await run(options)
 assert.deepEqual(jobs.map(job=>job.jobId),['37'])
 assert.equal(jobs.nativeCollectionEvidence.countryHolds.find(row=>row.id==='8').reason,'native-country-workplace-conflict')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

const offices=[{city:'Gurugram',country:'India'},{city:'New York',country:'United States'}]
for(const locations of [['Remote'],['Unrecognized city']])test('unresolved workplace cannot inherit the employer headquarters: '+locations[0],()=>{
 assert.equal(qualifyQuadeyeWorkplaces({Country:null,Job_Location:locations},offices).known,false)
})

test('a separately published India workplace survives foreign and remote options with original labels retained',()=>{
 const locations=['Gurgaon','New York','Remote'],result=qualifyQuadeyeWorkplaces({Country:null,Job_Location:locations},offices)
 assert.equal(result.known,true);assert.equal(result.india,true)
 assert.deepEqual(result.locations,locations)
 assert.deepEqual(result.evidence.map(row=>row.country),['India','United States',null])
 assert.equal(result.sourceNativeCountry,null)
})

for(const url of ['https://www.quadeye.com/_next/static/chunks/1i8-hyjvkjyix.js','https://www.quadeye.com/_next/static/chunks/3fr_jrj7opixd.js'])test('changed office/detail rendering program cannot certify criteria: '+url.split('/').at(-1),async()=>{
 const {options}=replay((packet,body)=>packet.url===url?body+'\n/* changed */':body)
 await assert.rejects(run(options),/reviewed active program changed/)
})
