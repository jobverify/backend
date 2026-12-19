import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createFirstPartyComeetProxyScraper} from '../../scraper-support/utils/firstPartyComeetProxyInventory.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-primary-20261219.json.gz',import.meta.url))))
const records=new Map(fixture.packets.map(p=>[p.url,p]))
const config={source:'claroty',companyName:'Claroty',companyDomain:'claroty.com',careersURL:'https://claroty.com/careers',listingURL:'https://claroty.com/open-positions',nativeCompanyUid:'F2.004',nativeSlug:'Claroty',primaryClientURL:'https://claroty.com/build/assets/claroty-iQSIDqFx.js',primaryClientSHA256:'8661cec8126d27be3a95cbce101f4aa005d2d63487cea2e9b2f362031eda75df'}
export function replay(t,change){
 const calls=[],counts=new Map()
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.body,undefined)
  const original=records.get(String(url));assert.ok(original,'Uncaptured request '+url)
  const occurrence=(counts.get(String(url))||0)+1;counts.set(String(url),occurrence);calls.push(String(url))
  const p=change?change({...original},occurrence):original
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 })
 return calls
}
test('Claroty genuine current primary cohort reconciles all42 native/public role details twice without a whole-company zero claim',async t=>{
 const calls=replay(t),jobs=await run({now:()=>fixture.capturedAt})
 assert.equal(calls.length,182);assert.equal(jobs.length,0)
 const proof=jobs[Symbol.for('jobverify.official-ats-discovery')]
 assert.equal(proof.nativeInventory.observedNativeRoles,42);assert.equal(proof.nativeInventory.fullContentRoles,42)
 assert.equal(proof.nativeInventory.primaryRolePagesValidated,42);assert.equal(proof.nativeInventory.snapshots,2)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null)
})
for(const [label,qualifyLocationLabel]of [['absent',undefined],['false',()=>false],['numeric',()=>1],['Promise',()=>Promise.resolve(true)],['rejected-Promise',()=>Promise.reject(Error('not authority'))]])test('Comeet '+label+' location callback cannot qualify a new label',async t=>{replay(t);await assert.rejects(createFirstPartyComeetProxyScraper({...config,qualifyLocationLabel}).run(),/country\/location geography contradicts/)})
const mutate=(p,fn)=>({...p,bodyBase64:Buffer.from(fn(Buffer.from(p.bodyBase64,'base64').toString())).toString('base64')})
for(const kind of ['commented-client','inactive-module','unrelated-stylesheet','hidden-active-style','wrong-account','closing-detail'])test('Claroty current '+kind+' control preserves authority boundaries',async t=>{
 let changed=false
 replay(t,(p,visit)=>{
  if(kind==='commented-client'&&p.url===config.primaryClientURL){changed=true;return mutate(p,s=>'/*'+s+'*/')}
  if(p.url===config.listingURL){
   if(kind==='inactive-module'){changed=true;return mutate(p,s=>s.replace('type="module"','type="application/json"'))}
   if(kind==='unrelated-stylesheet'){changed=true;return mutate(p,s=>s.replace('</head>','<style>.cg-button{display:none!important}</style></head>'))}
   if(kind==='wrong-account'){changed=true;return mutate(p,s=>s.replace('data-company-uid="F2.004"','data-company-uid="WRONG.001"'))}
  }
  if(kind==='hidden-active-style'&&p.url===config.careersURL){changed=true;return mutate(p,s=>s.replace('</head>','<div hidden><style>a{display:none!important}</style></div></head>'))}
  if(kind==='closing-detail'&&visit===2&&p.url.includes('/api/v1/comeet/positions/')){changed=true;return mutate(p,s=>{const value=JSON.parse(s);value.details+='<p>Additional mandatory qualification.</p>';return JSON.stringify(value)})}
  return p
 })
 if(kind==='unrelated-stylesheet'){
  // An unrelated selector is not evidence that the visible handoff is hidden.
  await run();assert.equal(changed,true);return
 }
 await assert.rejects(run());assert.equal(changed,true)
})
for(const kind of ['invalid-country','foreign-subdivision','listing-detail-mismatch'])test('Comeet true label callback preserves '+kind+' guard',async t=>{
 let changed=false;replay(t,p=>{
  if(!p.url.includes('/api/v1/comeet/positions/'))return p
  changed=true;return mutate(p,s=>{const value=JSON.parse(s);if(kind==='invalid-country')value.location.country='ZZ';if(kind==='foreign-subdivision')value.location.state='IN-KA';if(kind==='listing-detail-mismatch')value.location.name='different';return JSON.stringify(value)})
 })
 await assert.rejects(createFirstPartyComeetProxyScraper({...config,qualifyLocationLabel:()=>true}).run(),/country|location identity/);assert.equal(changed,true)
})
test('Comeet blocking source-owned qualifier cannot evade the original monotonic source deadline',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock);const calls=replay(t)
 await assert.rejects(createFirstPartyComeetProxyScraper({...config,qualifyLocationLabel:()=>{clock=180001;return true}}).run(),e=>e.name==='TimeoutError');assert.equal(calls.length,8)
})
const firstRole=fixture.packets.find(p=>/^https:\/\/claroty\.com\/open-positions\//.test(p.url)).url
for(const url of [config.careersURL,config.listingURL,firstRole])for(const kind of ['inline','external'])test('Claroty hidden active '+kind+' declaration on '+url+' cannot rebind current inventory',async t=>{
 let changed=false;replay(t,p=>{if(p.url!==url)return p;changed=true;return mutate(p,s=>s.replace('</body>','<div hidden>'+ (kind==='inline'?'<script>window.Alpine.data("comeet",()=>({positions:[]}));</script>':'<script src="https://foreign.invalid/rebind.js"></script>')+'</div></body>'))})
 await assert.rejects(run(),/executable|declaration|programme/);assert.equal(changed,true)
})
for(const carrier of ['<template><script>window.Alpine.data("comeet",()=>({positions:[]}));</script></template>','<script type="application/json">{"notExecutable":"Alpine.data"}</script>'])test('Claroty genuine executable model does not activate inert carrier '+carrier.slice(0,36),async t=>{
 replay(t,p=>p.url===config.listingURL?mutate(p,s=>s.replace('</body>',carrier+'</body>')):p);const jobs=await run();assert.equal(jobs[Symbol.for('jobverify.official-ats-discovery')].nativeInventory.fullContentRoles,42)
})
for(const [label,qualifyExecutableDeclarations]of [['false',()=>false],['numeric',()=>1],['Promise',()=>Promise.resolve(true)],['rejected-Promise',()=>Promise.reject(Error('not executable authority'))]])test('Comeet '+label+' executable qualifier cannot establish source authority',async t=>{
 const calls=replay(t);await assert.rejects(createFirstPartyComeetProxyScraper({...config,qualifyExecutableDeclarations}).run(),/executable declarations/);assert.equal(calls.length,1)
})
test('Comeet blocking executable qualifier is checked against original monotonic deadline before another read',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock);const calls=replay(t)
 await assert.rejects(createFirstPartyComeetProxyScraper({...config,qualifyExecutableDeclarations:()=>{clock=180001;return true}}).run(),e=>e.name==='TimeoutError');assert.equal(calls.length,1)
})
test('Comeet default hooks retain the preexisting exact-country label contract',async t=>{
 const labels=new Map([['South Korea, Seoul','South Korea'],['UAE, Dubai','United Arab Emirates']])
 const calls=replay(t,p=>p.headers['content-type']?.startsWith('application/json')?mutate(p,s=>{
  const data=JSON.parse(s)
  if(p.url.endsWith('/api/v1/comeet/positions'))for(const group of data)for(const post of group.positions)post.location=labels.get(post.location)??post.location
  else if(p.url.endsWith('/api/v1/comeet/locations'))return JSON.stringify(data.map(name=>labels.get(name)??name))
  else if(p.url.includes('/api/v1/comeet/positions/'))data.location.name=labels.get(data.location.name)??data.location.name
  return JSON.stringify(data)
 }):p)
 const jobs=await createFirstPartyComeetProxyScraper(config).run();assert.equal(calls.length,182);assert.equal(jobs.length,0);assert.equal(jobs[Symbol.for('jobverify.official-ats-discovery')].nativeInventory.fullContentRoles,42)
})
