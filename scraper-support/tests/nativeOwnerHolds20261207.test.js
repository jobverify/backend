import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createCatalogScraper,getScraperCatalog} from '../providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../utils/inventoryEvidence.js'
import {classifyScraperError} from '../utils/failureClassification.js'

async function verifyOwnedHold(source,explicit){
 const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/native-owner-holds-20261207/'+source+'.json.gz',import.meta.url))))
 const RealDate=globalThis.Date,originalFetch=globalThis.fetch,attempts=[]
 let responseIndex=0,recoveryCalls=0
 globalThis.Date=class SourceDate extends RealDate{constructor(...args){super(...(args.length?args:[fixture.sourceClock]))}}
 globalThis.fetch=async(url,init={})=>{
  attempts.push(String(url))
  const row=fixture.responses[responseIndex++];assert.ok(row,'No extra acquisition after the reviewed source hold')
  assert.equal(String(url),row.requestedUrl);assert.equal(init.method,row.method);assert.equal(init.redirect,row.redirect);assert.equal(init.credentials,row.credentials)
  assert.equal(init.body,undefined)
  if(Object.hasOwn(row,'cache'))assert.equal(init.cache,row.cache)
  assert.deepEqual(Object.fromEntries([...new Headers(init.headers)].sort(([a],[b])=>a.localeCompare(b))),row.requestHeaders)
  const bytes=Buffer.from(row.bodyBase64,'base64')
  assert.equal(bytes.length,row.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256)
  return Object.defineProperty(new Response(bytes,{status:row.status,headers:row.headers}),'url',{value:row.url})
 }
 try{
  const key=fixture.expected.mode==='error'?'softFailureRecovery':'emptyOnlyRecovery'
  const options=explicit?{[key]:{fetchImpl:async()=>{recoveryCalls++;throw new Error('An explicit transport cannot replace this source-owned hold')}}}:undefined
  let jobs,error
  try{jobs=await createCatalogScraper(getScraperCatalog().find(row=>row.source===source)).run(options)}catch(observed){error=observed}
  assert.equal(attempts.length,fixture.responses.length,'Only reviewed source requests are attempted')
  assert.equal(responseIndex,fixture.responses.length)
  assert.equal(recoveryCalls,0,'No explicit recovery transport is called')
  let audit
  if(fixture.expected.mode==='error'){
   assert.ok(error)
   for(const field of ['name','message','failureKind','softFailure'])assert.equal(error[field],fixture.expected[field])
   assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:false,failureKind:'source_inventory_unavailable'})
   assert.equal(error.softFailureRecruitmentRecovery,undefined)
   assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false)
   audit=error.nativeCollectionEvidence
  }else{
   assert.equal(error,undefined);assert.deepEqual(jobs,[])
   assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
   assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
   audit=jobs.nativeCollectionEvidence
  }
  if(fixture.expected.mode==='held-array'){
   assert.ok(audit.originalModels);assert.ok(audit.acquisition)
  }else{
   assert.ok(audit.nativeOpeningModel);assert.ok(audit.nativeClosingModel)
  }
  assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
  assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
  assert.notEqual(audit.verifiedEmpty,true)
 }finally{globalThis.Date=RealDate;globalThis.fetch=originalFetch}
}
for(const source of ['cuemath','juzgodigital','smarthealthglobaltechnologies']){
 test(source+' registered default preserves the reviewed source hold without generic acquisition',()=>verifyOwnedHold(source,false))
 test(source+' explicit recovery cannot override the reviewed source hold',()=>verifyOwnedHold(source,true))
}
