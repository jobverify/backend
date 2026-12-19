import assert from'node:assert/strict'
import test from'node:test'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{createHash}from'node:crypto'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/configured-current-20261219.json.gz',import.meta.url)))),provider=getScraperCatalog().find(p=>p.source==='thoughtworks')
test('Thoughtworks authentic current registered capture preserves the 52 versus 54 native membership gap',async()=>{
 let count=0
 await assert.rejects(createCatalogScraper(provider).run({now:()=>fixture.capturedAt,requestIntervalMs:0,fetchPage:async(url,init)=>{
  const p=fixture.packets[count++];assert.ok(p,'No uncaptured endpoint');assert.equal(url,p.url);assert.equal(init.method,p.method);assert.equal(init.body??null,p.requestBody)
  const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)
  return{url:p.responseURL??p.url,status:p.status,headers:p.headers,body:bytes.toString()}
 }}),error=>{assert.match(error.message,/corporate and native inventory counts differ/);assert.equal(error.abortRetries,true);assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false);return true})
 assert.equal(count,11);assert.equal(count,fixture.packets.length)
 const json=url=>JSON.parse(Buffer.from(fixture.packets.find(p=>p.url===url).bodyBase64,'base64').toString())
 const corporate=json('https://www.thoughtworks.com/rest/careersv2/jobs'),native=json('https://api.ashbyhq.com/posting-api/job-board/thoughtworks')
 assert.equal(corporate.jobs.length,52);assert.equal(native.jobs.length,54)
 assert.equal(corporate.jobs.filter(r=>r.country==='India').length,1)
})
