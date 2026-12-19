import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {buildScrapers,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-deployment-20261206.json.gz',import.meta.url))))
const host='https://vapt-production-fbewe3c2f5axg3fu.centralindia-01.azurewebsites.net'
const board=host+'/job-listings/',sitemap=host+'/careers-sitemap.xml',clock='2026-12-06T02:30:00.000Z'
const provider=()=>getScraperCatalog().find(row=>row.source==='g7cr')
async function currentRegistered({qualifyMumbai=false}={}){
 const counts=new Map(),source=buildScrapers().find(row=>row.name==='g7cr')
 return source.run({requestIntervalMs:0,now:()=>clock,fetchImpl:async(url)=>{
  const ordinal=counts.get(url)||0;counts.set(url,ordinal+1)
  const packets=capture.responses.filter(row=>row.status===200&&row.requestedURL===url)
  // Hypothetical unit cases only; the genuine current Mumbai location omits
  // its country, and the additional final census has separate live evidence.
  const packet=packets[ordinal]||(ordinal===2&&[board,sitemap].includes(url)?packets.at(-1):null)
  assert.ok(packet,'Captured current native URL only: '+url)
  let body=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
  if(qualifyMumbai&&url.endsWith('/azure-cloud-administrator-level-3/'))body=body.replace('Location: Mumbai','Location: Mumbai, India')
  return Object.defineProperty(new Response(body,{status:200,headers:{'content-type':url===sitemap?'application/xml':'text/html'}}),'url',{value:url})
 }})
}

test('G7 CR catalog records the current configured inventory and distinct geographic inference',()=>{
 const row=provider()
 assert.equal(row.companyCareerPage,'https://noventiqai.com/career/')
 assert.equal(row.verifiedJobsSearchUrl,board)
 assert.equal(row.inventoryVerification.status,'complete-inventory')
 assert.equal(row.inventoryVerification.listingComplete,true)
 assert.equal(row.inventoryVerification.reportedTotal,3)
 assert.equal(row.inventoryVerification.indiaFacetCount,3)
 assert.match(row.inventoryVerification.reason,/Mumbai.*geographically inferred/)
})

test('G7 CR registered adapter preserves three complete details and explicit inferred-country provenance',async()=>{
 const jobs=await currentRegistered(),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,3);assert.equal(audit.observedListingCount,3)
 assert.equal(audit.candidateDetails,3);assert.equal(audit.extractedDetailJobs,3)
 assert.deepEqual(audit.failures,[])
 assert.equal(jobs[0].nativeCollectionEvidence,audit)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(jobs.at(-1).sourceCountryInferredFromCity,true)
 assert.equal(jobs.at(-1).sourceNativeCountry,null)
 assert.ok(jobs.every(job=>job.sourceDetailComplete))
})

test('G7 CR resolved native countries can qualify configured completion through actual registered runner diagnostics',async()=>{
 const jobs=await currentRegistered({qualifyMumbai:true})
 assert.equal(jobs.length,3)
 verifyCurrentRegisteredCompletion(jobs,'g7cr',clock,3)
})
