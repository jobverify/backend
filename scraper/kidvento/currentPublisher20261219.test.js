import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import baselines from'./native.scope.json'with{type:'json'}
import{verifyGoogleSitesPublisher}from'./publisherChain.js'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-publisher.json.gz',import.meta.url)))),official='https://www.kidvento.com/careers',shell='https://kidvento.keka.com/careers'
const body=p=>Buffer.from(p.bodyBase64,'base64').toString(),packet=url=>fixture.packets.find(p=>p.url===url)
test('Kidvento current full publisher cohort binds its own native embed without executing programs',async()=>{
 const reads=[],proof=await verifyGoogleSitesPublisher(async url=>{reads.push(url);assert.ok(packet(url));return body(packet(url))},baselines.$publisher)
 assert.equal(reads.length,4);assert.equal(proof.nativeShell,shell);assert.equal(proof.websiteJavaScriptExecuted,false)
 assert.equal(proof.controllerSha256,'f408bebadd18907bddb21e0fcacfcb5be0a037774814b4961afb3c73fd39f4c4')
})
for(const suffix of ['/m=view','/m=N0NZx','intermediate-frame-minified.html'])test('Kidvento current cohort rejects altered complete '+suffix,async()=>{
 await assert.rejects(verifyGoogleSitesPublisher(async url=>body(packet(url))+(url.endsWith(suffix)?'\n/* unreviewed */':''),baselines.$publisher),/controller bytes changed|bridge program changed/)
})
for(const [label,edit]of[
 ['foreign employer',html=>html.replaceAll('data-url="https://kidvento.keka.com/careers"','data-url="https://other.keka.com/careers"')],
 ['inert controller',html=>html.replace('id="base-js"','id="base-js" type="application/json"')],
 ['hidden embed',html=>html.replace('data-url="https://kidvento.keka.com/careers"','hidden data-url="https://kidvento.keka.com/careers"')],
])test('Kidvento current cohort rejects '+label,async()=>{
 await assert.rejects(verifyGoogleSitesPublisher(async url=>url===official?edit(body(packet(url))):body(packet(url)),baselines.$publisher))
})
test('Kidvento registered current prefix reaches only its observed employer native shell',async()=>{
 const reads=[],boundary=Object.freeze({uncapturedNativeShell:true})
 await assert.rejects(createCatalogScraper(getScraperCatalog().find(p=>p.source==='kidvento')).run({fetchImpl:async url=>{
  reads.push(url);if(url===shell)throw boundary
  const p=packet(url);assert.ok(p,'No speculative endpoint '+url)
  return Object.defineProperty(new Response(body(p),{status:p.status,headers:p.headers}),'url',{value:p.responseURL})
 }}),e=>e===boundary)
 assert.equal(reads.length,6);assert.equal(reads.at(-1),shell)
})
