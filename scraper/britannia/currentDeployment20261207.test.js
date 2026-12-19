import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {verifyBritanniaPublicClient} from './publicClient.js'
import {qualifyCurrentBritanniaService} from './currentService20261128.js'
import {BOARD_URL,NOAUTH_TOKEN_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-deployment-20261207.json.gz',import.meta.url))))
const byURL=new Map(fixture.packets.map(p=>[p.requestedUrl,p])),body=p=>Buffer.from(p.bodyBase64,'base64').toString(),board=body(byURL.get(BOARD_URL))
const main=fixture.packets.find(p=>p.requestedUrl.includes('/main.')),scripts=fixture.packets.filter(p=>p.requestedUrl.endsWith('.js'))
const sha=s=>createHash('sha256').update(s).digest('hex')
const qualify=(html=board,change=s=>s)=>verifyBritanniaPublicClient({boardHTML:html,fetchScript:async url=>{const p=byURL.get(url);assert.ok(p,'Only original declared scripts: '+url);return change(body(p),url)}})

test('December Britannia fixture contains six original unmodified discovery entities',()=>{
 assert.equal(fixture.originalEntitiesUnmodified,true);assert.equal(fixture.packets.length,6)
 for(const p of fixture.packets){const b=Buffer.from(p.bodyBase64,'base64');assert.equal(b.length,p.bytes);assert.equal(sha(b),p.sha256);assert.equal(p.responseUrl,p.requestedUrl);assert.equal(p.status,200)}
})

test('December Britannia public service methods retain the complete November binding',()=>{
 assert.deepEqual(qualifyCurrentBritanniaService(body(main)),{apiBaseURL:'https://thapi-stage2.azurewebsites.net',publicMethods:['constructor','getUnAuthenticatedAccessToken','getPublicOrgInfo','getPublicJobRefsForOrgFiltered','getJobInfoPublic']})
})

test('December Britannia requires the exact coherent four-script deployment before qualifying its public client',async()=>{
 const calls=[]
 const result=await verifyBritanniaPublicClient({boardHTML:board,fetchScript:async url=>{calls.push(url);return body(byURL.get(url))}})
 assert.equal(result.url,main.requestedUrl);assert.equal(result.sha256,main.sha256);assert.equal(result.apiBaseURL,'https://thapi-stage2.azurewebsites.net')
 assert.deepEqual([...calls].sort(),scripts.map(p=>p.requestedUrl).sort());assert.equal(Object.keys(result.programs).length,4)
})

for(const p of scripts)test('December Britannia rejects changed original script bytes: '+new URL(p.requestedUrl).pathname,async()=>{
 await assert.rejects(qualify(board,(text,url)=>url===p.requestedUrl?text+'\nchanged':text),/current public (?:client|deployment) bytes changed/)
})

for(const[label,mutate]of[
 ['mixed runtime',s=>s.replace('runtime-main.f9833d7326ca70b5d6b7.js','runtime-main.a5ddf9841a8ea0a1e1ea.js')],
 ['inert main',s=>s.replace('src="/main.76897f3dd09029f5fb5e.chunk.js"','type="application/json" src="/main.76897f3dd09029f5fb5e.chunk.js"')],
 ['duplicate main',s=>s.replace('</body>','<script src="/main.76897f3dd09029f5fb5e.chunk.js"></script></body>')],
 ['extra native executable',s=>s.replace('</body>','<script src="/other.js"></script></body>')],
])test('December Britannia rejects '+label+' before acquiring programs',async()=>{
 const html=mutate(board);assert.notEqual(html,board);let reads=0
 await assert.rejects(verifyBritanniaPublicClient({boardHTML:html,fetchScript:async()=>{reads++;throw Error('Unexpected script acquisition')}}),/deployment.*declaration|missing, ambiguous or inert/)
 assert.equal(reads,0)
})

test('December Britannia registered source reaches the anonymous public session only after all original current programs',async()=>{
 const stop=Object.freeze({at:'fresh anonymous public session'}),calls=[],provider=getScraperCatalog().find(p=>p.source==='britannia')
 await assert.rejects(createCatalogScraper(provider).run({fetchImpl:async(input,init)=>{
  const url=String(input);calls.push(url);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(url===NOAUTH_TOKEN_URL)throw stop
  const p=byURL.get(url);assert.ok(p,'No uncaptured requests: '+url)
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.responseUrl})
 }}),error=>error===stop)
 assert.equal(calls.length,7);assert.equal(calls.at(-1),NOAUTH_TOKEN_URL)
})
