import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../utils/inventoryEvidence.js'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export function deploymentReplay(current,{edit=()=>{},closing=current}={}){
 const reads=[]
 return{reads,fetchImpl:async(url,init)=>{
  init.signal?.throwIfAborted()
  const index=reads.length,rows=index<current.length?current:closing
  const row=structuredClone(rows[index<current.length?index:(index-current.length)%closing.length])
  reads.push(url);assert.equal(url,row.requestedURL)
  assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.method??'GET','GET')
  assert.equal(init.body,undefined);assert.equal(new Headers(init.headers).has('authorization'),false)
  assert.equal(new Headers(init.headers).has('cookie'),false)
  edit(row,index+1)
  const response=new Response(Buffer.from(row.bodyBase64,'base64'),{status:row.status,headers:row.headers})
  return Object.defineProperty(response,'url',{value:row.finalURL})
 }}
}

export function registerDeploymentTests({source,run,fixture,historical,expectedModel,firstParty}){
 const originals=fixture.originals
 test(source+' Dec08 fixture retains genuine complete bodies and an explicitly derived replay policy',()=>{
  assert.equal(fixture.source,source);assert.equal(fixture.synthetic,false);assert.equal(fixture.validCurrentCheck,false)
  assert.equal(fixture.publisherProgramsExecuted,false);assert.match(fixture.scope,/derived regression/)
  assert.equal(new Set(originals.map(row=>row.requestedURL)).size,originals.length)
  for(const row of originals){const bytes=Buffer.from(row.bodyBase64,'base64');assert.equal(sha(bytes),row.bodySHA256);assert.equal(bytes.length,row.bytes)}
 })
 test(source+' current whole publisher cohort retains unknown inventory and exact opening/closing models',async()=>{
  const io=deploymentReplay(originals),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),evidence=readInventoryEvidence(jobs),audit=jobs.nativeCollectionEvidence
  assert.deepEqual(jobs,[]);assert.equal(io.reads.length,originals.length*2)
  assert.equal(evidence.status,'discovery-only');assert.equal(evidence.firstParty,firstParty)
  assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null);assert.equal(evidence.indiaFacetCount,null)
  assert.equal(evidence.lifecycleCleanupAllowed,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
  assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
  assert.deepEqual(audit.originalModels,{opening:expectedModel(originals),closing:expectedModel(originals)})
  assert.equal(io.reads.some(url=>/\/api\/|\/submit|one-tap/.test(url)),false)
 })
 for(const [index,row]of originals.entries())test(source+' unreviewed whole body at '+new URL(row.requestedURL).pathname+' rejects at its acquisition boundary',async()=>{
  const io=deploymentReplay(originals,{edit:(packet,at)=>{if(at===index+1)packet.bodyBase64=Buffer.concat([Buffer.from(packet.bodyBase64,'base64'),Buffer.from('\n<!-- unknown deployment -->')]).toString('base64')}})
  await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/profile|carrier|redirect/i)
  assert.equal(io.reads.length,index+1)
 })
 test(source+' fully supported historical closing cohort cannot replace the current opening silently',async()=>{
  const io=deploymentReplay(originals,{closing:historical})
  await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/closing changed/i)
  assert.equal(io.reads.length,originals.length+historical.length)
 })
}
