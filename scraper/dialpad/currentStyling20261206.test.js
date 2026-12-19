import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261206.json.gz',import.meta.url))))
const HOME='https://www.dialpad.com/careers/',API='https://boards-api.greenhouse.io/v1/boards/dialpad/'
const body=p=>Buffer.from(p.bodyBase64,'base64'),feed=JSON.parse(body(fixture.packets.find(p=>p.requestedUrl===API+'jobs?content=true')))
const firstDetail=API+'jobs/'+feed.jobs[0].id+'?content=true'
const currentCSS=['e6ae067522aa1778.css','46e1ec0c4f1be4df.css']
function replay(change=()=>{}){
 const calls=[],stop=Object.freeze({notAcquired:'Current full native detail cohort'})
 const provider=getScraperCatalog().find(p=>p.source==='dialpad')
 const run=()=>createCatalogScraper(provider).run({fetchImpl:async(input,options)=>{
  const url=String(input);calls.push(url)
  assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
  if(url===firstDetail)throw stop
  const original=fixture.packets.find(p=>p.requestedUrl===url);assert.ok(original,'Only original current discovery URLs: '+url)
  const packet={...structuredClone(original),html:body(original).toString()};change(packet,url)
  return Object.defineProperty(new Response(packet.html,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{run,calls,stop}
}

test('Current Dialpad discovery retains thirteen genuine original responses and all published identities',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.readOnly,true);assert.equal(fixture.packets.length,13)
 for(const p of fixture.packets){assert.equal(p.status,200);assert.equal(body(p).length,p.bytes);assert.equal(createHash('sha256').update(body(p)).digest('hex'),p.sha256)}
 assert.equal(feed.meta.total,20);assert.deepEqual([...fixture.corporateRoleIds].sort(),feed.jobs.map(r=>String(r.id)).sort())
})

test('Current Dialpad styling reaches the real native detail boundary without inventing complete inventory',async()=>{
 const r=replay();await assert.rejects(r.run(),error=>error===r.stop)
 assert.equal(r.calls.length,14);assert.equal(r.calls.at(-1),firstDetail)
 assert.deepEqual(r.calls.slice(0,-1),fixture.requests.map(r=>r.url))
})

for(const css of currentCSS)test('Current Dialpad changed '+css+' cannot conceal authority links',async()=>{
 const r=replay((p,url)=>{if(url.endsWith(css))p.html+='\na{display:none!important}'})
 await assert.rejects(r.run(),/stylesheet bytes changed/)
 assert.ok(r.calls.some(url=>url.endsWith(css)));assert.equal(r.calls.includes(firstDetail),false)
})

test('Current Dialpad unknown hidden stylesheet cannot become an unreviewed authority dependency',async()=>{
 const r=replay((p,url)=>{if(url===HOME)p.html=p.html.replace('</head>','<div hidden><link rel="preload" as="style" href="https://www.dialpad.com/unreviewed.css"></div></head>')})
 await assert.rejects(r.run(),/stylesheet declaration|styling changed/);assert.equal(r.calls.length,1)
})

test('Current Dialpad altered inline styling cannot borrow a reviewed stylesheet deployment',async()=>{
 const r=replay((p,url)=>{if(url===HOME){const before=p.html;p.html=p.html.replace('<style id="button-extended-underline-styles">','<style id="button-extended-underline-styles">a{display:none}');assert.notEqual(p.html,before)}})
 await assert.rejects(r.run(),/stylesheet declaration|styling changed/);assert.equal(r.calls.length,1)
})

test('Current Dialpad unchanged stylesheet URLs cannot qualify a hidden careers ancestor',async()=>{
 const r=replay((p,url)=>{if(url===HOME){const before=p.html;p.html=p.html.replace(/(<main[^>]*class=")([^"]*)/,(_all,start,classes)=>start+classes+' max-md:hidden');assert.notEqual(p.html,before)}})
 await assert.rejects(r.run(),/ancestor|visibility|handoff/);assert.equal(r.calls.includes(firstDetail),false)
})
