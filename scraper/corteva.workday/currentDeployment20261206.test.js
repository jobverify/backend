import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {runNativeCorteva} from './nativeCurrent.js'
import {readRole} from './nativeModels.js'
import {nativeBoard,canonical} from './nativeDeclarations.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/deployment-20261206.json.gz',import.meta.url)))),clock='2026-12-05T20:10:24.000Z'
const body=r=>Buffer.from(r.bodyBase64,'base64').toString('utf8'),detail=fixture.responses.find(r=>r.url.includes('/position_details?')),model=JSON.parse(body(detail)),id=model.data.id
const row=fixture.responses.filter(r=>r.url.includes('/api/pcsx/search?')).flatMap(r=>JSON.parse(body(r)).data.positions).find(r=>r.id===id)
const page=fixture.responses.find(r=>r.url==='https://apply.corteva.com/careers/job/'+id),board=fixture.responses.find(r=>r.url==='https://apply.corteva.com/careers')
const parse=change=>{const copy=structuredClone(model);change?.(copy.data);return readRole(copy,row,Date.parse(clock))}
const schemaPage=change=>{const original=body(page),script=readNativeDocument(original).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0],schema=JSON.parse(script.raw);change(schema);return original.replace(script.raw,()=>JSON.stringify(schema))}

test('genuine current role preserves full criteria and explicit additional India workplace',()=>{
 assert.equal(fixture.synthetic,false)
 for(const r of fixture.responses)assert.equal(createHash('sha256').update(Buffer.from(r.bodyBase64,'base64')).digest('hex'),r.sha256)
 const role=parse(),canonicalRole=canonical(body(page),id,role,Date.parse(clock),nativeBoard(body(board)))
 assert.ok(role.description.includes('Qualifications & Experience'))
 assert.ok(role.description.includes('8–12 years’ experience'))
 assert.deepEqual(role.model.data.efcustomTextAdditionalLocation,['Bangalore, Karnataka, India'])
 assert.equal(canonicalRole.jobPosting.hiringOrganization.name,'Corteva Agriscience')
 assert.equal(canonicalRole.jobPosting.jobLocation.address.addressCountry.name,'IN')
})

for(const locations of [['Toronto, Ontario, Canada'],['Bangalore, Karnataka'],['Remote'],['Bangalore, Karnataka, India','Toronto, Ontario, Canada'],['Bangalore, Karnataka, India','Bangalore, Karnataka, India']])test('additional native placement remains held: '+JSON.stringify(locations),()=>{
 assert.throws(()=>parse(d=>{d.efcustomTextAdditionalLocation=locations}),/placement|country|additional/i)
})

test('current native requirements and primary placement contradictions stay held',()=>{
 assert.throws(()=>parse(d=>{d.location='Toronto, Ontario, Canada'}),/placement/)
 assert.throws(()=>parse(d=>{d.jobDescription=d.jobDescription.replace('Qualifications &amp; Experience','Optional information')}),/whole role requirements/)
 const role=parse()
 assert.throws(()=>canonical(schemaPage(m=>{m.jobLocation.address.addressCountry.name='CA'}),id,role,Date.parse(clock),nativeBoard(body(board))),/country|placement/)
})

test('numbered paragraph Markdown escapes do not permit changed or truncated criteria',()=>{
 const role=parse()
 for(const change of [m=>{m.description=m.description.replace('1\\.','2\\.')},m=>{m.description=m.description.replace('8–12','0–2')},m=>{m.description=m.description.slice(0,-100)}]){
  assert.throws(()=>canonical(schemaPage(change),id,role,Date.parse(clock),nativeBoard(body(board))),/whole structured role criteria/)
 }
})

test('current collector returns one India observation while retaining company scope and application holds',async()=>{
 // The recorded opening responses are reused for controlled closing regression
 // replay. The live verification is separate and captures actual closing reads.
 const reads=[]
 const jobs=await runNativeCorteva({now:clock,fetchResponse:async url=>{
  reads.push(url)
  const packet=fixture.responses.find(r=>r.url===url)
  assert.ok(packet,'unrecorded native URL '+url)
  return{status:packet.status,finalURL:packet.url,headers:packet.headers,contentType:packet.headers['content-type'],bytes:Buffer.from(packet.bodyBase64,'base64')}
 }})
 assert.equal(jobs.length,1)
 const job=jobs[0]
 assert.equal(job.jobId,String(id))
 assert.equal(job.country,'India')
 assert.equal(job.sourceDetailComplete,true)
 assert.equal(job.nativeRoleClosingReconciled,true)
 assert.equal(job.sourceScopeComplete,false)
 assert.equal(job.lifecycleCleanupAllowed,false)
 assert.equal(job.activeApplyVerified,false)
 assert.equal(job.legalEmployer,null)
 assert.deepEqual(job.sourceWorksiteCountryProof.additionalLocations,['Bangalore, Karnataka, India'])
 assert.deepEqual(job.nativeSourceRecord.detail.data.efcustomTextWorkArrangement,['Hybrid'])
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(reads.length,16)
})

test('closing changes to any additional native workplace remain unresolved',async()=>{
 let details=0
 await assert.rejects(runNativeCorteva({now:clock,fetchResponse:async url=>{
  const packet=fixture.responses.find(r=>r.url===url)
  assert.ok(packet)
  let bytes=Buffer.from(packet.bodyBase64,'base64')
  if(url===detail.url&&++details===2){const changed=JSON.parse(bytes);changed.data.efcustomTextAdditionalLocation=['Mumbai, Maharashtra, India'];bytes=Buffer.from(JSON.stringify(changed))}
  return{status:packet.status,finalURL:packet.url,headers:packet.headers,contentType:packet.headers['content-type'],bytes}
 }}),/closing whole role model changed/)
})
