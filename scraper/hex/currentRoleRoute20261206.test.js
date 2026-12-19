import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {createHexProjectionScraper} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {CAREERS,readCurrentHexInventory,inspectCurrentHexRole,runCurrentHex} from './currentPublished20261120.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-route-alias-20261206.json.gz',import.meta.url))))
const [home,missing,alias]=fixture.packets,body=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const row=fixture.advertisedRow

// Use a controlled one-role inventory for route tests. Original publisher,
// card, missing-response and successful-detail bytes remain in the fixture.
function oneRoleHome(){
 let html=body(home)
 const inventory=readCurrentHexInventory(html,{observedAt:fixture.sourceNow}),d=document(html)
 for(const anchor of d.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const url=new URL(anchor.attrs.href,CAREERS).href
  if(inventory.cards.some(card=>card.url===url)&&url!==row.url){
   const original=d.outer(anchor);assert.equal(html.split(original).length,2)
   html=html.replace(original,'')
  }
 }
 const count='[<!-- -->'+inventory.total+'<!-- -->]'
 assert.equal(html.split(count).length,2)
 html=html.replace(count,'[<!-- -->1<!-- -->]')
 assert.equal(readCurrentHexInventory(html,{observedAt:fixture.sourceNow}).total,1)
 return html
}
const homeBody=oneRoleHome()
function transport({encodedStatus=404,encodedHeaders,aliasStatus=200,changeAlias,forged=false,cancel}={}){
 const calls=[]
 return {calls,async fetchImpl(url,init){
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  calls.push(url)
  assert.ok(calls.length<=6)
  if(url===row.url&&forged)throw Object.assign(Error('Caller-supplied status'),{status:404})
  let packet,text,status,headers
  if(url===CAREERS){packet=home;text=homeBody;status=200;headers=home.headers}
  else if(url===row.url){packet=missing;text=encodedStatus===200?body(alias):body(missing);status=encodedStatus;headers={...missing.headers,...encodedHeaders};cancel?.()}
  else{assert.equal(url,alias.requestedUrl);packet=alias;text=changeAlias?changeAlias(body(alias)):body(alias);status=aliasStatus;headers=alias.headers}
  return Object.defineProperty(new Response(text,{status,headers}),'url',{value:packet.url===alias.url?alias.url:url})
 }}
}
const options=io=>({fetchImpl:io.fetchImpl,now:fixture.sourceNow,requestIntervalMs:0})

test('Genuine Hex response bytes bind an advertised encoded 404 to its matching literal-ampersand role',()=>{
 assert.equal(fixture.synthetic,false)
 for(const packet of fixture.packets){const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(bytes.length,packet.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)}
 assert.equal(missing.status,404);assert.equal(alias.status,200)
 assert.equal(alias.requestedUrl,row.url.replace(/%26/gi,'&'))
 const detail=inspectCurrentHexRole(body(alias),row,{observedAt:fixture.sourceNow})
 assert.equal(detail.title,row.title);assert.deepEqual(detail.countries,['United States'])
 assert.equal(detail.nativeApplicationSelector.nativeSelectorID,'5cd0e16b-9f39-4026-a6d0-e9ae7e6ad777')
})

test('Hex own projection qualifies the exact route alias in both observations and retains original 404 receipts',async()=>{
 const io=transport()
 const jobs=await createHexProjectionScraper().run(options(io)),audit=jobs.nativeCollectionEvidence
 assert.deepEqual(io.calls,[CAREERS,row.url,alias.url,row.url,alias.url,CAREERS])
 assert.deepEqual(audit.originalResponses.map(r=>r.status),[200,404,200,404,200,200])
 assert.deepEqual(audit.nativeRoleRequestAliases,[0,1].map(()=>({advertisedUrl:row.url,requestedUrl:alias.url,reason:'advertised-encoded-ampersand-returned-404'})))
 assert.equal(audit.observations.length,2)
 assert.ok(audit.observations.every(phase=>phase.roles[0].url===row.url&&phase.roles[0].title===row.title))
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('An encoded role that responds successfully needs no alias request',async()=>{
 const io=transport({encodedStatus:200}),jobs=await runCurrentHex(options(io))
 assert.deepEqual(io.calls,[CAREERS,row.url,row.url,CAREERS])
 assert.equal(jobs.nativeCollectionEvidence.configuredOwnListingComplete,true)
})

for(const status of[301,403,429,503])test('HTTP '+status+' never activates the route spelling fallback',async()=>{
 const io=transport({encodedStatus:status})
 await assert.rejects(runCurrentHex(options(io)))
 assert.deepEqual(io.calls,[CAREERS,row.url])
})

test('A caller-thrown 404 without an acquired native response cannot authorize another URL',async()=>{
 const io=transport({forged:true})
 await assert.rejects(runCurrentHex(options(io)))
 assert.deepEqual(io.calls,[CAREERS,row.url])
})

test('A challenge response carrying 404 cannot authorize another URL',async()=>{
 const io=transport({encodedHeaders:{'cf-mitigated':'challenge'}})
 await assert.rejects(runCurrentHex(options(io)))
 assert.deepEqual(io.calls,[CAREERS,row.url])
})

test('A missing literal alias is not retried or accepted as empty inventory',async()=>{
 const io=transport({aliasStatus:404})
 await assert.rejects(runCurrentHex(options(io)))
 assert.deepEqual(io.calls,[CAREERS,row.url,alias.url])
})

for(const [label,changeAlias] of [
 ['different title',html=>{const changed=html.replaceAll('Engineering Director, Agent &amp; Analytics','Different role');assert.notEqual(changed,html);return changed}],
 ['different country',html=>{const changed=html.replaceAll('"addressCountry":"United States"','"addressCountry":"India"').replaceAll('"addressCountry":"US"','"addressCountry":"IN"');assert.notEqual(changed,html);return changed}],
])test('A route alias with '+label+' still fails full role qualification',async()=>{
 const io=transport({changeAlias})
 await assert.rejects(runCurrentHex(options(io)),error=>error.nativeContradiction===true)
 assert.deepEqual(io.calls,[CAREERS,row.url,alias.url])
})

test('Opaque cancellation after the advertised request prevents an alias request',async()=>{
 const controller=new AbortController(),reason=Object.freeze({source:'hex-caller'})
 const io=transport({cancel:()=>controller.abort(reason)})
 await assert.rejects(runCurrentHex({...options(io),signal:controller.signal}),error=>error===reason)
 assert.deepEqual(io.calls,[CAREERS,row.url])
})
