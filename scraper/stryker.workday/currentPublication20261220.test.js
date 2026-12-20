import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
globalThis.fetch=async()=>{throw Error('Current genuine fixture tests forbid public network')}
const {readCurrentListing,runCurrentNative}=await import('./currentNative20261120.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publication-20261220.json.gz',import.meta.url)))),packet=fixture.packets.find(p=>new URL(p.request.url).search),html=Buffer.from(packet.bodyBase64,'base64').toString(),listing=()=>readCurrentListing(html,packet.request.url)
test('genuine current listing retains ten exact native identities and authored titles',()=>{
 const rows=listing().rows
 assert.equal(rows.length,10);assert.deepEqual(rows.map(r=>r.id),fixture.expectedJobs.map(j=>j.nativePublicJobId));assert.deepEqual(rows.map(r=>r.title),fixture.expectedJobs.map(j=>j.title))
})
test('existing title correction handles a whitespace-only mutation of the genuine current first title',()=>{
 const title=listing().rows[0].title,changed=title.replace(/ /,'  ');assert.notEqual(changed,title)
 const rows=readCurrentListing(html.replaceAll(title,changed),packet.request.url).rows
 assert.equal(rows[0].title,changed);assert.equal(rows[0].record.title,changed)
})
test('existing title correction rejects a visible-word contradiction on the genuine current first row',()=>{
 const title=listing().rows[0].title,marker='>'+title+'</a>';assert(html.includes(marker),'Genuine title anchor must be changed')
 assert.throws(()=>readCurrentListing(html.replace(marker,'>Different native role</a>'),packet.request.url),/SSR role\/title differs/)
})
test('genuine eight-response native replay preserves complete native models and partial holds',async()=>{
 let index=0
 const jobs=await runCurrentNative({now:()=>fixture.observedAt,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const p=fixture.packets[index++];assert(p,'Only eight original reads');assert.equal(url,p.request.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  return Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
 }})
 const models=rows=>rows.map(j=>({record:j.sourceNativeRecord,index:j.sourceNativeIndexVersions,role:j.sourceNativeRoleVersions}))
 const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
 assert.equal(index,8);assert.equal(digest(models(jobs)),digest(models(fixture.expectedJobs)),'Complete native row/index/role models must remain exact')
 assert.equal(jobs.length,10);assert(jobs.every(j=>j.country==='India'&&!j.sourceDetailComplete&&!j.lifecycleCleanupAllowed&&j.sourceClosingReconciled))
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
})
