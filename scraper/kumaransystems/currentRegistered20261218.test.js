import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261218.json.gz',import.meta.url))))

test('current registered Kumaran retains52 full India roles and real RSS/scope gaps from136 originals',async context=>{
 context.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.capturedAt)})
 let index=0,inFlight=0,maximum=0
 const provider=getScraperCatalog().find(p=>p.source==='kumaransystems')
 const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,now:()=>fixture.capturedAt,fetchImpl:async(url,options)=>{
  inFlight++;maximum=Math.max(maximum,inFlight)
  try{
   const packet=fixture.packets[index++];assert.ok(packet,'No uncaptured read');assert.equal(url,packet.requestedUrl)
   assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
   const body=Buffer.from(packet.bodyBase64,'base64');assert.equal(createHash('sha256').update(body).digest('hex'),packet.bodySha256)
   await Promise.resolve()
   return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseUrl})
  }finally{inFlight--}
 }})
 const audit=jobs.nativeCollectionEvidence,pipeline=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(index,136);assert.equal(index,fixture.packets.length);assert.equal(maximum,1)
 assert.equal(jobs.length,52);assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.sourceClosingQualified))
 assert.equal(audit.configuredPublicRecordCount,74);assert.equal(audit.configuredPublicActiveRecordCount,73);assert.equal(audit.declaredRss.length,70)
 assert.equal(pipeline.eligibleJobs,27);assert.deepEqual(audit.heldRecords,[])
 assert.ok(audit.coverageIssues.includes('declared-rss-native-identities-not-reconciled'))
 assert.equal(readInventoryEvidence(jobs).verifiedAt,fixture.capturedAt);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(pipeline.runnerOutcome.success,true);assert.equal(pipeline.runnerOutcome.partial,true);assert.equal(pipeline.cleanupOptions.replaceExisting,false)
})
