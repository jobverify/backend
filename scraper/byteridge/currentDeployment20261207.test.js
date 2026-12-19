import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {nativePageContract,listingContract,PROXY_URL,API_ORIGIN,LEGAL_EMPLOYER} from './nativeContract.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-programs-20261207.json.gz',import.meta.url))))
const body=p=>Buffer.from(p.bodyBase64,'base64'),byURL=new Map(fixture.packets.map(p=>[p.requestedUrl,p]))
const proxy=listingContract(JSON.parse(body(byURL.get(PROXY_URL))),'corporate'),page=fixture.packets[4],html=body(page).toString()
const provider=getScraperCatalog().find(p=>p.source==='byteridge')

test('December Byteridge discovery retains fifteen original entities including the recovered corporate proxy',()=>{
 assert.equal(fixture.originalEntitiesUnmodified,true);assert.equal(fixture.packets.length,15)
 for(const p of fixture.packets){const b=body(p);assert.equal(b.length,p.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256);assert.equal(p.status,200);assert.equal(p.requestedUrl,p.responseUrl)}
 assert.ok(proxy.records.length>0)
})

test('December Byteridge original role keeps employer and country while selecting its current program cohort',()=>{
 const p=nativePageContract(html,proxy.records[0]);assert.equal(p.posting.hiringOrganization.name,LEGAL_EMPLOYER)
 assert.deepEqual(p.countries,['India']);assert.equal(p.clientURLs.length,4);assert.equal(p.publicClientURLs.length,10)
 assert.equal(p.companyScopeUnqualified,true)
 for(const url of p.publicClientURLs)assert.ok(byURL.has(url),url)
})

for(const[label,mutate]of[
 ['mixed runtime',s=>s.replace('runtime-main.a5ddf9841a8ea0a1e1ea.js','runtime-main.5580c07b07167ec174dd.js')],
 ['duplicate main',s=>s.replace('30.fc6035bdd37d6d06c3c3.chunk.js','main.e17cc3cefa750c25ca13.chunk.js')],
 ['data-block main',s=>s.replace('src="/main.e17cc3cefa750c25ca13.chunk.js"','type="application/json" src="/main.e17cc3cefa750c25ca13.chunk.js"')],
 ['hidden root',s=>s.replace('<div id="root">','<div hidden id="root">')],
 ['unreviewed inline client',s=>s.replace('</body>','<script>window.extraJobs="/other"</script></body>')],
])test('December Byteridge rejects '+label,()=>{
 const next=mutate(html);assert.notEqual(next,html);assert.throws(()=>nativePageContract(next,proxy.records[0]))
})

async function boundary(change){
 const calls=[],stop=Object.freeze({boundary:'Fresh native anonymous public session'})
 const task=createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(input,init)=>{
  const url=String(input);calls.push(url);assert.equal(init.redirect,'manual')
  if(url===API_ORIGIN+'/api/token/noauth')throw stop
  const p=byURL.get(url);assert.ok(p,'Only original current declared acquisitions: '+url)
  const bytes=change&&url.includes('/main.')?Buffer.concat([body(p),Buffer.from('\nwindow.changedNativeBehavior=true')]):body(p)
  return Object.defineProperty(new Response(bytes,{status:p.status,headers:p.headers}),'url',{value:p.responseUrl})
 }})
 return{calls,stop,task}
}
test('December Byteridge registered source reaches the native API boundary after exact original dependencies',async()=>{
 const r=await boundary(false);await assert.rejects(r.task,error=>error===r.stop);assert.equal(r.calls.length,16)
})
test('December Byteridge changed program bytes cannot qualify a current native read',async()=>{
 const r=await boundary(true);await assert.rejects(r.task,/current native client bytes changed/);assert.equal(r.calls.includes(API_ORIGIN+'/api/token/noauth'),false)
})
