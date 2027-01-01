import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './script.js'
import {GLOBAL,BOARD} from './parser.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-20261206.json.gz',import.meta.url))))
const replay=(mutate=()=>{})=>{
 const queues=new Map()
 for(const p of fixture.responses){if(!queues.has(p.url))queues.set(p.url,[]);queues.get(p.url).push(p)}
 const lastPackets=new Map([...queues].map(([url,packets])=>[url,packets.at(-1)]))
 return {now:()=>fixture.capturedAt,transport:async (url,{fresh}={})=>{
  // The archive predates fresh continuations and the closing country-facet check.
  const p=queues.get(url)?.shift()??(fresh?lastPackets.get(url):undefined);assert.ok(p,'Uncaptured request '+url)
  const packet={url,status:p.status,headers:{...p.headers},body:Buffer.from(p.rawBodyBase64,'base64'),bodyComplete:true}
  mutate(packet);return packet
 }}
}
test('current global India facet41 reconciles all three native pages and full country-qualified roles',async()=>{
 const jobs=await run(replay()),e=readInventoryEvidence(jobs)
 assert.equal(jobs.length,41);assert.equal(e.status,'complete-inventory');assert.equal(e.reportedTotal,41);assert.equal(e.indiaFacetCount,41)
 assert.equal(e.listingComplete,true);assert.equal(e.pagesFetched,3);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.sourceScopeComplete&&j.sourceListingComplete&&j.country==='India'))
 const audit=jobs[Symbol.for('jobverify.native-html-evidence')]
 assert.equal(audit.closingInventoryMatches,true);assert.equal(audit.failures.length,0);assert.equal(audit.sourceScopeComplete,true)
})
test('a contradictory global India facet retains extracted jobs and an explicit inventory hold',async()=>{
 const jobs=await run(replay(p=>{if(p.url===GLOBAL)p.body=Buffer.from(p.body.toString().replace(/(data-id="1269750"[^>]*data-count=")41"/,'$142"'))}))
 assert.equal(jobs.length,41);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('an incomplete India page cannot qualify the inventory',async()=>{
 const jobs=await run(replay(p=>{if(p.url===BOARD+'/2')p.status=500}))
 assert.equal(jobs.length,15);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a rejected native detail cannot inherit complete inventory metadata',async()=>{
 let changed=false
 const jobs=await run(replay(p=>{if(!changed&&p.url.includes('/en/job/')){p.status=500;changed=true}}))
 assert.equal(jobs.length,40);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
