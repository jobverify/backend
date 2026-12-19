import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {HOME,BOARD,FEED,currentPrimary,currentOwnRole,currentBoard,currentFeed} from './currentCollection20261121.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-flight-country-holds-20261206.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(p=>p.source==='hightouch'),at=fixture.sourceNow
const text=url=>Buffer.from(fixture.packets.find(p=>p.requestedUrl===url).bodyBase64,'base64').toString()
function replay(change,options={}){
 const calls=[]
 const promise=createCatalogScraper(provider).run({now:at,requestIntervalMs:0,...options,fetchImpl:async(url,init)=>{
  const packet=fixture.packets[calls.length]
  assert.ok(packet,'only the original nine current responses are available')
  assert.equal(url,packet.requestedUrl)
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual')
  const body=Buffer.from(packet.bodyBase64,'base64')
  assert.equal(createHash('sha256').update(body).digest('hex'),packet.sha256)
  calls.push(url)
  const status=change?.(packet,calls.length)??packet.status
  return Object.defineProperty(new Response(body,{status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{calls,promise}
}
test('Hightouch registered current scraper completes Flight discovery and holds the genuine unresolved native geography',async()=>{
 assert.equal(provider.adapter,'script')
 assert.ok(provider.modulePath.replaceAll('\\','/').endsWith('/hightouch/script.js'))
 const r=replay()
 await assert.rejects(r.promise,error=>error.message===fixture.error.message&&error.nativeContradiction===true)
 assert.equal(r.calls.length,9)
 assert.equal(r.calls.filter(url=>url.endsWith('.js')).length,2)
 assert.equal(r.calls.filter(url=>url.startsWith(HOME+'/')).length,4)
})
test('Hightouch genuine current native inventory independently qualifies 84 foreign roles and retains two geography holds',()=>{
 const primary=currentPrimary(text(HOME),at),board=currentBoard(text(BOARD),at),feed=JSON.parse(text(FEED)),accepted=[],held=[]
 const roles=fixture.packets.filter(p=>p.requestedUrl.startsWith(HOME+'/')).map(p=>currentOwnRole(text(p.requestedUrl),primary.rows.find(r=>r.id===p.requestedUrl.split('/').at(-1)),at))
 for(const record of feed.jobs){
  try{
   const collection=currentFeed(JSON.stringify({apiVersion:'1',jobs:[record]}),{...board,rows:board.rows.filter(r=>r.id===record.id)},{...primary,rows:primary.rows.filter(r=>r.id===record.id)},roles,at)
   assert.equal(collection.rows.length,1);assert.equal(collection.rows[0].indiaExcluded,true)
   accepted.push(record.id)
  }catch(error){assert.equal(error.nativeContradiction,true);held.push({id:record.id,error:error.message})}
 }
 assert.equal(accepted.length,84)
 assert.deepEqual(held,[
  {id:'02b90ed8-4037-499c-a6a0-23b0e6af1590',error:'Current published role: original primary address wrapper absent'},
  {id:'1a5c4adc-7866-4dce-9f4a-9e92d05fe4dc',error:'Current published role: missing/ambiguous actual current role-exclusive country requirement'},
 ])
})
for(const cap of['maxJobs','maxPages'])test('Hightouch registered zero '+cap+' cap makes no original requests or zero-India claim',async()=>{
 const r=replay(undefined,{[cap]:0}),jobs=await r.promise,evidence=readInventoryEvidence(jobs)
 assert.equal(r.calls.length,0);assert.equal(evidence.status,'coverage-gap')
 assert.equal(evidence.listingComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false)
})
test('Hightouch registered caller abort preserves its original reason and starts no requests',async()=>{
 const controller=new AbortController(),reason=Object.freeze({stop:'current-flight-test'})
 controller.abort(reason)
 const r=replay(undefined,{signal:controller.signal})
 await assert.rejects(r.promise,error=>error===reason);assert.equal(r.calls.length,0)
})
for(const status of[403,429])test('Hightouch registered current source stops after an acquired '+status,async()=>{
 const r=replay(()=>status)
 await assert.rejects(r.promise,error=>error.status===status&&error.nativeUnavailable===true)
 assert.equal(r.calls.length,1)
})
