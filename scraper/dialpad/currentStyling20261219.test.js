import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url))))
const HOME='https://www.dialpad.com/careers/',API='https://boards-api.greenhouse.io/v1/boards/dialpad/',CSS='https://www.dialpad.com/_next/static/css/335608d67bdde784.css'
const feed=JSON.parse(Buffer.from(fixture.packets.find(p=>p.url===API+'jobs?content=true').bodyBase64,'base64')),first=API+'jobs/'+feed.jobs[0].id+'?content=true'
function replay(change=()=>{}){
 const calls=[],stop=Object.freeze({unacquired:'Full native detail cohort'})
 const run=()=>createCatalogScraper(getScraperCatalog().find(p=>p.source==='dialpad')).run({fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');if(url===first)throw stop
  const original=fixture.packets.find(p=>p.url===url);assert.ok(original,'No uncaptured read '+url)
  const p={...structuredClone(original),html:Buffer.from(original.bodyBase64,'base64').toString()};change(p,url)
  return Object.defineProperty(new Response(p.html,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }})
 return{run,calls,stop}
}
test('Dialpad current originals retain13 exact bodies and17 published native identities',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,13)
 for(const p of fixture.packets)assert.equal(createHash('sha256').update(Buffer.from(p.bodyBase64,'base64')).digest('hex'),p.sha256)
 assert.equal(feed.jobs.length,17)
})
test('Dialpad reviewed current styling reaches actual native detail without fabricating completion',async()=>{
 const r=replay();await assert.rejects(r.run(),e=>e===r.stop);assert.equal(r.calls.length,14);assert.equal(r.calls.at(-1),first)
 assert.deepEqual(r.calls.slice(0,-1),fixture.packets.map(p=>p.url))
})
for(const [label,change]of [
 ['altered active CSS',(p,url)=>{if(url===CSS)p.html+='a{display:none!important}'}],
 ['hidden active stylesheet',(p,url)=>{if(url===HOME)p.html=p.html.replace('</head>','<div hidden><link rel="stylesheet" href="/unreviewed.css"></div></head>')}],
 ['inline hiding rule',(p,url)=>{if(url===HOME)p.html=p.html.replace('<style id="button-extended-underline-styles">','<style id="button-extended-underline-styles">a{display:none!important}')}],
 ['hidden authority ancestor',(p,url)=>{if(url===HOME)p.html=p.html.replace(/(<main[^>]*class=")/, '$1max-md:hidden ')}],
])test('Dialpad current '+label+' stays held',async()=>{const r=replay(change);await assert.rejects(r.run(),/styling|stylesheet|ancestor|handoff/);assert.equal(r.calls.includes(first),false)})
