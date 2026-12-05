import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-http-20261129.json.gz',import.meta.url))))
const LIST='https://www.quadeye.com/jobs',API='https://www.quadeye.com/api/zoho-recruit/job-openings'
const sha=value=>createHash('sha256').update(value).digest('hex')
const decode=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const native=JSON.parse(decode(fixture.responses.find(packet=>packet.url===API)))
const headers=packet=>{
 const result=new Headers()
 for(const line of Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1').trim().split(/\r?\n\r?\n/).at(-1).split(/\r?\n/).slice(1)){
  const at=line.indexOf(':');if(at>0)result.append(line.slice(0,at),line.slice(at+1).trim())
 }
 return result
}
const replay=(edit=(packet,body)=>body)=>{
 const reads=[],counts=new Map()
 return {reads,options:{now:()=>fixture.capturedAt,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const packet=fixture.responses.find(packet=>packet.url===url)
  assert.ok(packet,'Only exact currently declared public reads '+url)
  assert.equal(init.method,'GET');assert.equal(init.body,undefined);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  init.signal.throwIfAborted();reads.push(url);counts.set(url,(counts.get(url)||0)+1)
  const value=edit(packet,decode(packet),counts.get(url)),response=new Response(value,{status:200,headers:headers(packet)})
  Object.defineProperty(response,'url',{value:packet.finalUrl});return response
 }}}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked Quadeye network')}))

test('genuine current Quadeye evidence has16 distinct responses and does not claim a separately captured closing phase',()=>{
 assert.equal(fixture.distinctPhysicalResponses,16);assert.equal(fixture.separateClosingCapture,false)
 assert.equal(fixture.offlineTwoPhaseReplayReusesSingleCapturedSet,true)
 assert.equal(fixture.responses.length,16)
 for(const packet of fixture.responses){const body=Buffer.from(packet.bodyBase64,'base64'),rawHeaders=Buffer.from(packet.rawHeadersBase64,'base64')
  assert.equal(body.length,packet.bodyBytes);assert.equal(sha(body),packet.bodySHA256);assert.equal(sha(rawHeaders),packet.headerSHA256)
 }
 assert.equal(native.data.length,20);assert.ok(native.data.every(row=>row.Country==null&&row.Date_Opened==null&&row.Target_Date==null))
 assert.ok(native.data.every(row=>typeof row.id==='string'&&!/^\d{12,24}$/.test(row.id)))
})
test('current publisher observations retain20 complete DTOs without upgrading local IDs,countries,dates,criteria or Zoho binding',async()=>{
 const {options,reads}=replay(),jobs=await run({...options,maxJobs:1})
 assert.equal(jobs.length,0);assert.equal(reads.length,32)
 assert.deepEqual([...new Set(reads)],fixture.responses.map(packet=>packet.url))
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.observedGlobalRecords,20);assert.equal(audit.records.length,20)
 assert.deepEqual(audit.nativeOpeningInventory,native);assert.deepEqual(audit.nativeClosingInventory,native)
 assert.deepEqual(audit.records.map(record=>record.nativeRecord),native.data)
 assert.ok(audit.records.every(record=>record.nativeRequisitionId===null&&record.country===null&&record.postingDate===null&&record.lifecycleCleanupAllowed===false))
 for(const key of ['zohoAccountBindingQualified','nativeRequisitionIdentityQualified','nativeCountryQualified','sourceRenderedCriteriaComplete','sourceAvailabilityVerified','browserRenderingQualified','applicationQualified','companyInventoryComplete','lifecycleCleanupAllowed'])assert.equal(audit[key],false,key)
 assert.equal(audit.observedPayloadPairReconciled,true);assert.equal(audit.nativeClosingReconciled,false)
 const observation=readSourceObservationEvidence(jobs,'quadeye')
 assert.equal(observation.observedRecordCount,20);assert.equal(observation.observedVacancyCount,20)
 assert.equal(observation.companyGlobalTotal,null);assert.equal(observation.companyIndiaTotal,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('registered current observation keeps the complete audit through catalog mapping',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const provider=getScraperCatalog().find(row=>row.source==='quadeye'),{options,reads}=replay()
 const jobs=await createCatalogScraper(provider).run({...options,maxJobs:1})
 assert.equal(jobs.length,0);assert.equal(reads.length,32)
 assert.equal(jobs.nativeCollectionEvidence.records.length,20)
 assert.deepEqual(jobs.nativeCollectionEvidence.nativeOpeningInventory.data,native.data)
 assert.equal(readSourceObservationEvidence(jobs,'quadeye').observedRecordCount,20)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('cap0 performs no acquisition and leaves observations unknown with cleanup forbidden',async()=>{
 const {options,reads}=replay(),jobs=await run({...options,maxJobs:0})
 assert.equal(jobs.length,0);assert.deepEqual(reads,[])
 assert.equal(readSourceObservationEvidence(jobs,'quadeye'),null)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a genuinely observed empty API remains measured0 and partial rather than company-empty authority',async()=>{
 const {options,reads}=replay((packet,body)=>packet.url===API?JSON.stringify({...JSON.parse(body),data:[]}):body)
 const jobs=await run(options)
 assert.equal(reads.length,32);assert.equal(jobs.length,0)
 assert.equal(readSourceObservationEvidence(jobs,'quadeye').observedRecordCount,0)
 assert.equal(jobs.nativeCollectionEvidence.observedGlobalRecords,0)
 assert.deepEqual(jobs.nativeCollectionEvidence.nativeOpeningInventory.data,[])
 assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('unreviewed DTO fields remain exact evidence and cannot make an observation eligible',async()=>{
 const extra={criteria:['current authored requirement'],metadata:{country:'IN'}}
 const {options}=replay((packet,body)=>{if(packet.url!==API)return body;const value=JSON.parse(body);value.data.at(-1).UnknownAuthoredField=extra;return JSON.stringify(value)})
 const jobs=await run(options)
 assert.equal(jobs.length,0)
 assert.deepEqual(jobs.nativeCollectionEvidence.nativeOpeningInventory.data.at(-1).UnknownAuthoredField,extra)
 assert.deepEqual(jobs.nativeCollectionEvidence.records.at(-1).nativeRecord.UnknownAuthoredField,extra)
 assert.equal(jobs.nativeCollectionEvidence.nativeCountryQualified,false)
})
test('explicit India text and a long adapted ID cannot waive the unqualified current account and requisition model',async()=>{
 const {options}=replay((packet,body)=>{if(packet.url!==API)return body;const value=JSON.parse(body);Object.assign(value.data[0],{id:'199893000000864279',Country:'India',Job_Location:['Gurugram'],City:'Gurugram',State:'Haryana',Is_Locked:false});return JSON.stringify(value)})
 const jobs=await run(options)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.zohoAccountBindingQualified,false)
 assert.equal(jobs.nativeCollectionEvidence.records[0].nativeRecord.Country,'India')
 assert.equal(jobs.nativeCollectionEvidence.records[0].country,null)
 assert.equal(jobs.nativeCollectionEvidence.records[0].nativeRequisitionId,null)
})
test('unselected unknown-field closing drift cannot certify the paired publisher observation',async()=>{
 const {options}=replay((packet,body,count)=>{if(packet.url!==API||count!==2)return body;const value=JSON.parse(body);value.data.at(-1).UnknownClosingField={requirement:'changed'};return JSON.stringify(value)})
 await assert.rejects(run(options),/closing|paired|payload/i)
})
for(const packet of fixture.responses.filter(packet=>packet.url!==LIST&&packet.url!==API))test('complete declared asset mutation is rejected before API acquisition: '+packet.url.split('/').at(-1),async()=>{
 const {options,reads}=replay((current,body)=>current.url===packet.url?body+'\n/* changed original asset */':body)
 await assert.rejects(run(options),/profile|programme|program|stylesheet|bytes/i)
 assert.equal(reads.includes(API),false)
})
for(const [name,edit] of [
 ['inline executable',body=>body.replace('</body>','<script>window.unreviewed=true</script></body>')],
 ['script declaration attribute',body=>body.replace('src="/_next/static/chunks/2_wgt9elsk0p9.js"','data-unreviewed="1" src="/_next/static/chunks/2_wgt9elsk0p9.js"')],
 ['document base',body=>body.replace('<head>','<head><base href="https://unqualified.example/">')],
 ['inline event handler',body=>body.replace('<body','<body onload="window.unreviewed=true"')],
 ['foreign program',body=>body.replace('</body>','<svg><script href="https://unqualified.example/program.js"></script></svg></body>')],
])test('current active carrier refuses '+name,async()=>{
 const {options,reads}=replay((packet,body)=>packet.url===LIST?edit(body):body)
 await assert.rejects(run(options),/unreviewed|profile|declaration|program|event|base/i)
 assert.equal(reads.length,1)
})
