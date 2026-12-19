import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packets=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-acquisition-20261218.json.gz',import.meta.url))))
export async function replayCurrentTenable(change){let count=0,audit;const jobs=await run({onAudit:value=>audit=value,fetchImpl:async(url,init={})=>{
 const p=packets[count++];assert.ok(p,'No request after retained current publication')
 assert.equal(url,p.url);assert.equal(init.method,'GET')
 const r={...p,body:Buffer.from(p.bodyBase64,'base64').toString()};change?.(r,url,count)
 return Object.defineProperty(new Response(r.body,{status:r.status,headers:r.headers}),'url',{value:r.finalUrl})
}});assert.equal(count,152);return{jobs,audit}}
test('Tenable preserves paired native observations without claiming India absence or complete scope',async()=>{
 const {jobs,audit}=await replayCurrentTenable()
 assert.equal(jobs.length,0);assert.equal(audit.nativeRecordCount,53);assert.equal(audit.vacancyCount,50)
 assert.equal(audit.details.length,53);assert.equal(audit.closingDetails.length,53)
 const observations=readSourceObservationEvidence(jobs,'tenable')
 assert.equal(observations?.recordKind,'mixed');assert.equal(observations?.observedRecordCount,53)
 assert.equal(observations?.observedVacancyCount,50);assert.equal(observations?.sourceScopeComplete,false)
 const inventory=readInventoryEvidence(jobs)
 assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(audit.reasons.some(reason=>reason.includes('unreviewed-native-role-schema-or-criteria')))
 const pipeline=assessSoftFailureAcquisition({source:'tenable',companyName:'Tenable'},jobs)
 assert.equal(pipeline.runnerOutcome.partial,true)
 assert.equal(pipeline.cleanupOptions.replaceExisting,false)
})
