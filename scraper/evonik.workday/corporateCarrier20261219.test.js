import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readEvonikCorporate,runCurrentEvonikData} from './currentNativeData20261114.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/corporate-carrier-20261219.json.gz',import.meta.url))))
const [carrier,seed]=fixture.packets
const page=(p,change=s=>s)=>{const text=change(Buffer.from(p.bodyBase64,'base64').toString());return{text,bytes:Buffer.from(text)}}

test('Evonik authentic December carrier retains ten literal native records and its newly declared seed',()=>{
 const value=readEvonikCorporate(page(carrier))
 assert.equal(value.observation.roleDeclarations.length,10)
 assert.equal(value.observation.orderedCardIds.length,10)
 assert.equal(value.observation.orderedCardIds[0],'R44725')
 assert.equal(value.handshake.seedURL,seed.url)
 assert.equal(value.observation.bytes,310973)
 assert.ok(value.observation.roleDeclarations[0].text.includes('Germany | Darmstadt'))
 assert.ok(value.observation.roleDeclarations[0].text.includes('2026-12-18'))
})

test('Evonik authentic December seed binds its full foreign-country JobPosting and own current account',()=>{
 const model=readEvonikCorporate(page(seed),true,seed.url)
 assert.equal(model.identifier.value,'R44725')
 assert.equal(model.title,'Ingenieur (m/w/d) Elektrotechnik')
 assert.equal(model.jobLocation[0].address.addressCountry,'Germany')
 assert.equal(model.datePosted,'2026-12-18')
 assert.ok(model.description.includes('Anforderungen'))
 assert.equal(model.hiringOrganization.name,'Evonik')
 assert.equal(model.sameAs,'https://evonik.wd3.myworkdayjobs.com/External_Careers/job/Darmstadt/EMR-Betriebsingenieur--m-w-d-_R44725-2/apply')
})

test('Evonik genuine recommendation permutation preserves the complete seed JobPosting and every outside byte',()=>{
 const second=fixture.packets[2]
 assert.notEqual(second.sha256,seed.sha256)
 assert.deepEqual(readEvonikCorporate(page(second),true,seed.url),readEvonikCorporate(page(seed),true,seed.url))
})

for(const [name,change]of[
 ['unknown recommendation identity',s=>s.replaceAll('jobId=R51746','jobId=R99999')],
 ['hidden recommendation',s=>s.replace('class="tile-recojob group','hidden class="tile-recojob group')],
 ['changed main criteria',s=>s.replace('Anforderungen','Unreviewed criteria')],
 ['changed main native account',s=>s.replaceAll('evonik.wd3.myworkdayjobs.com','foreign.wd3.myworkdayjobs.com')],
])test('Evonik seed permutation still rejects '+name,()=>{
 const second=fixture.packets[2],before=Buffer.from(second.bodyBase64,'base64').toString();assert.notEqual(change(before),before)
 assert.throws(()=>readEvonikCorporate(page(second,change),true,seed.url))
})

for(const [name,p,change]of[
 ['foreign corporate href',carrier,s=>s.replace('job.html?jobId=R44725','job.html?jobId=R99999')],
 ['hidden corporate owner',carrier,s=>s.replace('class="tile-job relative','hidden class="tile-job relative')],
 ['foreign namespace wrapper',carrier,s=>s.replace('<a class="tile-job relative','<math><a class="tile-job relative')],
 ['changed current program declaration',carrier,s=>s.replace('clientlib-base.lc-fde70d7820d75138930c3f9a392b5f52','clientlib-base.lc-unknown')],
 ['changed inherited presentation',carrier,s=>s.replace('</head>','<style>.tile-job{display:none}</style></head>')],
 ['duplicate native record',carrier,s=>s.replaceAll('jobId=R48965','jobId=R44725')],
 ['seed explicit country contradiction',seed,s=>s.replaceAll('"addressCountry":"Germany"','"addressCountry":"India"')],
 ['seed full criteria change',seed,s=>s.replace('Anforderungen','Unreviewed criteria')],
])test('Evonik current carrier retains authority hold for '+name,()=>{
 const before=Buffer.from(p.bodyBase64,'base64').toString();assert.notEqual(change(before),before)
 assert.throws(()=>readEvonikCorporate(page(p,change),p===seed,seed.url))
})

test('Evonik genuine native429 stops after three originals and retains the current foreign seed and corporate observations',async()=>{
 const f=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-denial-20261219.json.gz',import.meta.url))))
 const reads=[]
 await assert.rejects(runCurrentEvonikData({now:()=>f.capturedAt,fetchImpl:async(url,init)=>{
  const p=f.packets[reads.length];assert.ok(p,'No request after the denied origin');assert.equal(url,p.url)
  assert.equal(init.method,p.method);assert.equal(init.body??null,p.requestBody);reads.push(url)
  return Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.responseURL},redirected:{value:p.redirected}})
 }}),error=>{
  assert.equal(error.status,429)
  const o=error.recruitmentObservations
  assert.equal(o.receipts.length,3);assert.equal(o.sourceScopeComplete,false);assert.equal(o.lifecycleCleanupAllowed,false)
  assert.equal(o.nativeOpeningCorporate.observation.roleDeclarations.length,10)
  assert.deepEqual(o.nativeOpeningCorporate,readEvonikCorporate(page(f.packets[0])))
  assert.deepEqual(o.nativeOpeningSeed,readEvonikCorporate(page(f.packets[1]),true,f.packets[1].url))
  assert.equal(o.nativeOpeningSeed.jobLocation[0].address.addressCountry,'Germany')
  assert.deepEqual(o.observations,[])
  return true
 })
 assert.equal(reads.length,3)
})
