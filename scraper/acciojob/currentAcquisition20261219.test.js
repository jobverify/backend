import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createAcciojobScraper} from './script.js'

test('Accio replays all 48 genuine current responses and preserves the physical corporate HTTP502 without a closing proof',async()=>{
 const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-authority-upstream502-20261219.json.gz',import.meta.url))))
 assert.equal(original.synthetic,false)
 let index=0
 let audited=false
 await assert.rejects(createAcciojobScraper().collect({onAudit:()=>{audited=true},fetchImpl:async(url,init)=>{
  const p=original.packets[index++];assert.ok(p,'No unrecorded request');assert.equal(url,p.url)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.deepEqual(init.headers,p.requestHeaders)
  const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)
  return Object.defineProperty(new Response(bytes,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}),error=>{
  assert.equal(error.status,502);assert.equal(error.httpStatus,502)
  assert.equal(error.failureKind,'network_or_timeout');assert.equal(error.upstreamOutage,true)
  assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false)
  return true
 })
 assert.equal(index,48);assert.equal(index,original.packets.length);assert.equal(audited,false)
 assert.equal(original.packets.at(-1).url,'https://acciojob.com/')
 assert.equal(original.packets.at(-1).status,502)
})

test('Accio replays all 60 genuine registered reads including opening and closing CSS while holding unproved board authority',async()=>{
 const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-authority-acquisition-20261219.json.gz',import.meta.url))))
 assert.equal(original.synthetic,false)
 let index=0
 const result=await createAcciojobScraper().collect({fetchImpl:async(url,init)=>{
  const p=original.packets[index++];assert.ok(p,'No unrecorded request');assert.equal(url,p.url)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.deepEqual(init.headers,p.requestHeaders)
  const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)
  return Object.defineProperty(new Response(bytes,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }})
 assert.equal(index,60);assert.equal(index,original.packets.length)
 assert.equal(result.nativeRoles.length,0);assert.equal(result.closingNativeRoles.length,0)
 assert.equal(result.employeeAuthority.currentContextQualified,true)
 assert.equal(result.employeeAuthority.visibilityQualified,false)
 assert.equal(result.employeeAuthority.stylesheets.opening.length,8)
 assert.deepEqual(result.employeeAuthority.stylesheets.opening,result.employeeAuthority.stylesheets.closing)
 assert.equal(result.nativeEmployeeBoard.status,'coverage-gap')
 assert.equal(result.nativeEmployeeBoard.listingComplete,false);assert.equal(result.nativeEmployeeBoard.reportedTotal,null)
 assert.equal(result.inventoryEvidence.listingComplete,false);assert.equal(result.inventoryEvidence.reportedTotal,null)
 assert.equal(result.ownHiringSignals.length,1);assert.equal(result.ownHiringSignals[0].workCountry,null)
 assert.equal(result.studentPlacementProduct.classification,'unqualified-advertised-jobs-surface')
 assert.equal(result.sourceScopeComplete,false);assert.equal(result.lifecycleCleanupAllowed,false)
})
