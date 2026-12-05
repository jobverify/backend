import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {runCurrentGatiInventory} from './nativeInventory.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-declared-client-20261129.json.gz',import.meta.url))))
const origin='https://allcargologistics.darwinbox.in',client=origin+'/ms/candidatev2/main.ff6ebae425393f3c.js',config=origin+'/ms/candidateapi/getCompanyConfig?is_preview=false&companyId=main'
// Original corporate/shell/main bytes are current. Reusing the captured public
// seed metadata here is a controlled prefix test, never current API evidence.
function replay(edit=(p,text)=>text){const reads=[],boundary=Object.freeze({unobservedCurrentConfiguration:true});return{reads,boundary,fetchImpl:async(url,init)=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');reads.push(url)
 if(url===config)throw boundary
 assert.ok(!url.includes('/ms/candidateapi/'),'No unobserved API payload or POST is fabricated')
 const p=fixture.responses.find(p=>p.url===url);assert.ok(p,'Only the current declared source prefix: '+url)
 return Object.defineProperty(new Response(edit(p,Buffer.from(p.bodyBase64,'base64').toString()),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
}}}

test('Gati exact reviewed current client reaches the first unobserved native configuration boundary',async()=>{
 const r=replay();await assert.rejects(runCurrentGatiInventory({fetchImpl:r.fetchImpl}),error=>error===r.boundary)
 assert.equal(r.reads.filter(url=>url===client).length,1);assert.equal(r.reads.at(-1),config)
 assert.equal(fixture.currentNativeInventoryObserved,false)
})

test('Gati whole current executable changes remain terminal before native configuration',async()=>{
 const r=replay((p,text)=>p.url===client?text+';window.changedHiring=true;':text)
 await assert.rejects(runCurrentGatiInventory({fetchImpl:r.fetchImpl}),/client executable bytes changed/)
 assert.equal(r.reads.includes(config),false)
})

test('Gati current release admission does not authorize unknown releases or foreign bases',async()=>{
 for(const mode of ['release','base']){const r=replay((p,text)=>p.url===origin+'/ms/candidatev2/main/careers/home'?mode==='release'?text.replaceAll('main.ff6ebae425393f3c.js','main.ffffffffffffffff.js'):text.replace('href="/ms/candidatev2/"','href="https://foreign.invalid/"'):text)
  await assert.rejects(runCurrentGatiInventory({fetchImpl:r.fetchImpl}),/unreviewed declared native client URL|unreviewed native client base URL/)
  assert.equal(r.reads.includes(config),false)
 }
})
