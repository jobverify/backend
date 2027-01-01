import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,CAREERS_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-native-20261129.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(packet=>[packet.url,packet]))
const provider=getScraperCatalog().find(value=>value.source==='zoopplusindia')
const digest=body=>createHash('sha256').update(body).digest('hex')
function replay(mutate){
 const calls=[],counts=new Map()
 return {calls,options:{now:()=>fixture.capturedAt,fetchImpl:async(url,init)=>{
  const original=packets.get(url);assert.ok(original,'Unexpected public request '+url)
  const count=counts.get(url)??0;counts.set(url,count+1);calls.push({url,method:init.method,body:init.body,signal:init.signal})
  const packet=structuredClone(original);mutate?.(packet,url,count,init)
  const response=new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.finalUrl})
  return response
 }}}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked HTTP in current ZoopPlus test')}))

test('current fixture preserves original public entities without claiming an actual registered closing graph',()=>{
 assert.equal(fixture.genuineOriginalBodies,true);assert.equal(fixture.registeredRun,false);assert.equal(fixture.closingTransportIsOfflineReplay,true)
 assert.equal(packets.size,23);assert.equal(fixture.profile.programs.length,21)
 for(const packet of packets.values()){const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(bytes.length,packet.bytes);assert.equal(digest(bytes),packet.sha256);assert.equal(packet.status,200);assert.equal(packet.finalUrl,packet.url)}
 assert.equal(JSON.parse(Buffer.from(packets.get(fixture.profile.apiURL).bodyBase64,'base64')).results.length,10)
})

test('registered current native GET data retains ten India card identities with criteria and application holds',async()=>{
 const transport=replay(),audits=[]
 const jobs=await createCatalogScraper(provider).run({...transport.options,onAudit:audit=>audits.push(audit)})
 assert.equal(jobs.length,10);assert.equal(new Set(jobs.map(job=>job.jobId)).size,10)
 for(const job of jobs){
  assert.equal(job.source,'zoopplusindia');assert.equal(job.country,'India');assert.equal(job.sourceCountryScopeUnresolved,false)
  assert.equal(job.location,job.city+', India');assert.equal(job.sourceNativeLocationText,job.nativeSourceRecord.nativeRecord.data.location)
  assert.equal(job.sourceDetailComplete,false);assert.equal(job.jobDescription,null);assert.equal(job.postingDate,null);assert.equal(job.closingDate,null)
  assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.equal(job.nativeRoleClosingReconciled,true)
  assert.equal(job.companyCareerPage,CAREERS_URL);assert.equal(job.sourceUrl,null);assert.equal(job.applyUrl,null)
  assert.equal(job.nativeSourceRecord.nativePublicRosterURL,CAREERS_URL+'#open-positions');assert.equal(job.nativeSourceRecord.nativeRecord.id,job.jobId)
 }
 assert.equal(transport.calls.length,46);assert.equal(transport.calls.every(call=>call.method==='GET'&&!call.body),true)
 assert.equal(transport.calls.some(call=>/forms\.gle|application|candidate|login/.test(call.url)),false)
 for(const url of packets.keys())assert.equal(transport.calls.filter(call=>call.url===url).length,2)
 assert.equal(audits.length,1);assert.equal(audits[0].observedRecordCount,10);assert.equal(audits[0].observedIndiaWorksites,10)
 assert.equal(audits[0].unresolvedWorksites,0);assert.equal(audits[0].browserRenderingQualified,false);assert.equal(audits[0].applicationQualified,false)
 assert.equal(audits[0].companyGlobalTotal,null);assert.equal(audits[0].companyIndiaTotal,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 const assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(assessment.rawJobs,10);assert.equal(assessment.indiaJobs,10);assert.equal(assessment.eligibleJobs,0)
 assert.equal(assessment.runnerOutcome.partial,true);assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),false)
 assert.notEqual(assessment.zeroJobEvidence,'verified-empty');assert.equal(assessment.cleanupOptions.replaceExisting,false)
})

test('current caller cap zero performs no public read and carries no authoritative zero evidence',async()=>{
 const transport=replay(),jobs=await run({...transport.options,maxJobs:0})
 assert.equal(jobs.length,0);assert.equal(transport.calls.length,0)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('current pre-aborted caller preserves an opaque null reason before starting public reads',async()=>{
 const controller=new AbortController();controller.abort(null);const transport=replay()
 await assert.rejects(run({...transport.options,signal:controller.signal}),error=>error===null)
 assert.equal(transport.calls.length,0)
})
