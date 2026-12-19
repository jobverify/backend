import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {nativeShellContract,clientContract,BOARD_URL,DASHBOARD_URL,API_ORIGIN} from './nativeContract.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-inputs/current-programs-20261207.json.gz',import.meta.url))))
const body=p=>Buffer.from(p.bodyBase64,'base64'),byURL=new Map(fixture.packets.map(p=>[p.requestedUrl,p]))
const scripts=['runtime-main.a5ddf9841a8ea0a1e1ea.js','18.17957bcb7ea37a2bea50.chunk.js','30.fc6035bdd37d6d06c3c3.chunk.js','main.e17cc3cefa750c25ca13.chunk.js'].map(p=>'https://monocept.turbohire.co/'+p)

test('December Monocept discovery retains fifteen exact original corporate and native entities',()=>{
 assert.equal(fixture.originalEntitiesUnmodified,true);assert.equal(fixture.packets.length,15)
 for(const p of fixture.packets){const b=body(p);assert.equal(b.length,p.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256);assert.equal(p.status,200);assert.equal(p.responseUrl,p.requestedUrl)}
})

test('December Monocept actual board and dashboard select one coherent current public program graph',()=>{
 for(const url of [BOARD_URL,DASHBOARD_URL]){
  const r=nativeShellContract(body(byURL.get(url)).toString());assert.deepEqual(r.clientURLs,scripts);assert.equal(r.publicClientURLs.length,10)
  assert.equal(r.companyScopeUnqualified,true)
  for(const client of r.publicClientURLs){const p=byURL.get(client);assert.ok(p,client);assert.equal(clientContract(client,body(p).toString()),p.sha256)}
 }
})

for(const[label,change]of[
 ['mixed runtime',s=>s.replace('runtime-main.a5ddf9841a8ea0a1e1ea.js','runtime-main.3227fc0d9e16e672d196.js')],
 ['duplicate main',s=>s.replace('30.fc6035bdd37d6d06c3c3.chunk.js','main.e17cc3cefa750c25ca13.chunk.js')],
 ['data-block main',s=>s.replace('src="/main.e17cc3cefa750c25ca13.chunk.js"','type="application/json" src="/main.e17cc3cefa750c25ca13.chunk.js"')],
 ['hidden public root',s=>s.replace('<div id="root">','<div hidden id="root">')],
 ['extra executable carrier',s=>s.replace('</body>','<script>window.extraJobs="/other"</script></body>')],
])test('December Monocept rejects '+label,()=>{
 const original=body(byURL.get(BOARD_URL)).toString(),changed=change(original);assert.notEqual(changed,original);assert.throws(()=>nativeShellContract(changed))
})

test('December Monocept changed native program bytes cannot borrow the current declaration cohort',()=>{
 for(const url of scripts){const original=body(byURL.get(url)).toString();assert.throws(()=>clientContract(url,original+'\nwindow.unreviewedJobs=true'),/unreviewed current native client bytes/)}
})

test('December Monocept registered source reaches the native session boundary using only original declared programs',async()=>{
 const stop=Object.freeze({boundary:'unacquired fresh anonymous public session'}),calls=[]
 const p=getScraperCatalog().find(p=>p.source==='monocept')
 await assert.rejects(createCatalogScraper(p).run({requestIntervalMs:0,fetchImpl:async(input,options)=>{
  const url=String(input);calls.push(url);assert.equal(options.method,'GET');assert.equal(options.redirect,'manual')
  if(url===API_ORIGIN+'/api/token/noauth')throw stop
  const packet=byURL.get(url);assert.ok(packet,'Only original current declared acquisition: '+url)
  return Object.defineProperty(new Response(body(packet),{status:packet.status,headers:packet.headers}),'url',{value:packet.responseUrl})
 }}),error=>error===stop)
 assert.equal(calls.length,16);assert.equal(calls.at(-1),API_ORIGIN+'/api/token/noauth')
})
