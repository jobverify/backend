import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import * as source from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=name=>JSON.parse(gunzipSync(readFileSync(new URL('./test-data/'+name,import.meta.url))))
const native=fixture('current-native-20261206.json.gz')
const blocked=fixture('current-corporate-block-20261206.json.gz')
const body=row=>Buffer.from(row.rawBodyBase64,'base64').toString('utf8')

test('a simulated current corporate handoff permits 27 captured detail identities while preserving regional and identity holds',async()=>{
 // Only the corporate link below is synthetic. This is an offline regression,
 // not evidence that the live corporate access challenge has been resolved.
 assert.equal(native.corporateBindingQualified,false)
 const calls=[]
 const read=async url=>{
  calls.push(url)
  if(url===source.OFFICIAL_CAREERS_URL)return '<a href="https://ivgroup.greythr.com/hire/jobs/">Explore opportunities</a>'
  const receipt=native.responses.find(row=>row.url===url)
  assert.ok(receipt,'unexpected request: '+url)
  return body(receipt)
 }
 const jobs=await source.run({now:()=>native.capturedAt,detailConcurrency:1,fetchText:read,fetchJson:async url=>JSON.parse(await read(url))})
 assert.equal(jobs.length,27)
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceListingComplete===false))
 const diagnostics=source.readIValueSourceDiagnostics(jobs)
 assert.equal(diagnostics.rawObservedRows,34)
 assert.equal(diagnostics.rawObservedIndiaRows,28)
 assert.equal(diagnostics.publicIdentityCollisions.length,1)
 assert.equal(diagnostics.rejectedNativeIdentities.length,1)
 assert.equal(diagnostics.unresolvedNativeLocations.length,1)
 const unresolved=diagnostics.unresolvedNativeLocations[0]
 assert.equal(unresolved.nativeId,'6e348f94-ecff-4688-b9e9-5b0deff010b1')
 assert.equal(unresolved.nativeRecord.id,unresolved.nativeId)
 assert.deepEqual(unresolved.locations,[{id:'1565',name:'South Asia',countryCode:null}])
 assert.equal(jobs.some(job=>job.jobId===unresolved.nativeId),false)
 const inventory=readInventoryEvidence(jobs)
 assert.equal(inventory.status,'coverage-gap')
 assert.equal(inventory.listingComplete,false)
 assert.equal(inventory.indiaFacetCount,null)
 assert.match(inventory.reason,/native-location-country-unqualified/)
 assert.equal(diagnostics.companyHealthComplete,false)
 assert.equal(calls.filter(url=>url===source.JOBS_API_URL).length,2)
 assert.equal(calls.filter(url=>url===source.EMPLOYMENT_CATEGORIES_URL).length,2)
})

test('the real current corporate challenge still blocks extraction and cannot reuse an expired approval',async()=>{
 let nativeReads=0
 const html=body(blocked.responses[0])
 await assert.rejects(source.run({now:()=>blocked.capturedAt,fetchText:async url=>{
  assert.equal(url,source.OFFICIAL_CAREERS_URL)
  return html
 },fetchJson:async()=>{nativeReads++;throw Error('unexpected native read')}}),error=>{
  assert.match(error.message,/Incapsula interstitial requires fresh approved binding/)
  assert.equal(error.failureEvidence.bindingExpired,true)
  assert.equal(error.failureEvidence.inventoryComplete,false)
  assert.equal(error.lifecycleCleanupAllowed,false)
  return true
 })
 assert.equal(nativeReads,0)
})
