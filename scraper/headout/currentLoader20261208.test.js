import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-loader-20261208.json.gz',import.meta.url))))
const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/ashby-20261118.json.gz',import.meta.url))))
const contract={"client":"https://assets.headout.com/hobrandpages/_next/static/chunks/app/careers/page-d59c407845719081.js","clientSHA256":"50b379ac219e7fa71c3e7aab40e20e9747dca14f9d1e046c678ac3293c9685b7","routeClient":"https://assets.headout.com/hobrandpages/_next/static/chunks/15617-e6822aa4087e6d71.js","routeSHA256":"3087f239b9fda549317c3e71583661de714fef626675ae21a77e467c2a944f46","reviewedOn":"2026-12-08","scope":"Current first-party public roles API declaration only; no company-wide hiring or application execution authority."}
const careers='https://www.headout.com/careers/',publisher='https://www.headout.com/brand-pages/api/open-roles/',native='https://api.ashbyhq.com/posting-api/job-board/headout'
// Genuine current complete declaration/program bodies plus explicitly historical
// public job payloads. These tests do not claim a current live job inventory.
async function replay(change=()=>{}){
 const calls=[]
 const read=async url=>{calls.push(url);const packet=structuredClone((url===publisher||url===native?historical:current).rows.find(row=>row.url===url));assert.ok(packet,'Only the declared recorded public read: '+url);change(packet,url,calls.filter(value=>value===url).length);return packet.body}
 const jobs=await run({fetchText:read,fetchJson:async url=>JSON.parse(await read(url))})
 return{jobs,calls}
}

test('current advertised Headout client routes to the existing Ashby collector without a Greenhouse fallback',async()=>{
 const {jobs,calls}=await replay()
 assert.equal(jobs.length,13)
 assert.equal(calls.length,9)
 assert.equal(calls.filter(url=>url==='https://assets.headout.com/hobrandpages/_next/static/chunks/85347-e87915fe98af72d0.js').length,1)
 assert.equal(calls.filter(url=>url===contract.client).length,1)
 assert.equal(calls.filter(url=>url===contract.routeClient).length,1)
 assert.equal(calls.filter(url=>url===publisher).length,2)
 assert.equal(calls.filter(url=>url===native).length,2)
 assert.equal(calls.some(url=>url.includes('greenhouse')),false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.publisherRoles.length,21)
})
for(const[label,change,expected]of[
 ['changed complete jobs program',(packet,url)=>{if(url===contract.client)packet.body+=';unreviewed()'},/client contract/],
 ['changed complete route helper program',(packet,url)=>{if(url===contract.routeClient)packet.body+=';unreviewed()'},/route client contract/],
 ['changed complete HTTP helper program',(packet,url)=>{if(url==='https://assets.headout.com/hobrandpages/_next/static/chunks/85347-e87915fe98af72d0.js')packet.body+=';unreviewed()'},/HTTP client contract/],
 ['changed closing client cohort',(packet,url,n)=>{if(url===careers&&n===2)packet.body=historical.rows.find(row=>row.url===careers).body},/client changed during/],
 ['mixed current and historical helper declarations',(packet,url)=>{if(url===careers)packet.body=packet.body.replace(contract.routeClient,'https://assets.headout.com/hobrandpages/_next/static/chunks/14738-819489188d7a4ba4.js')},/client handoff/],
 ['duplicate current jobs declaration',(packet,url)=>{if(url===careers)packet.body+='<script src="'+contract.client+'"></script>'},/client handoff/],
 ['inert current jobs declaration',(packet,url)=>{if(url===careers)packet.body=packet.body.replace('<script src="'+contract.client+'"','<script type="application/json" src="'+contract.client+'"')},/client handoff/],
])test('current Headout still rejects '+label,()=>assert.rejects(replay(change),expected))
