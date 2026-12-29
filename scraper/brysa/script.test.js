import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {SOURCE,COMPANY,CAREERS_URL,createBrysaScraper,run} from './script.js'

const originalFixture=new URL('./fixtures/current-native-20261206.json.gz',import.meta.url)
test('registered Brysa path uses the retained native reader with authoritative publication metadata',
 {skip:!existsSync(originalFixture)&&'Original December 6 Brysa fixture is absent from this checkout'},async()=>{
 const fixture=JSON.parse(gunzipSync(readFileSync(originalFixture)))
 const provider=getScraperCatalog().find(p=>p.source===SOURCE)
 assert.equal(COMPANY,'Brysa')
 assert.equal(provider.companyCareerPage,CAREERS_URL)
 assert.equal(provider.authoritativeCurrentPublication,true)
 assert.equal(typeof createBrysaScraper().run,'function');assert.equal(typeof run,'function')
 const seen=[],original=globalThis.fetch
 globalThis.fetch=async(url,options={})=>{
  const packets=fixture.packets.filter(p=>p.url===String(url)),count=seen.filter(u=>u===String(url)).length
  const packet=packets[Math.min(count,packets.length-1)]
  assert.ok(packet,'Uncaptured public read: '+url);assert.equal(options.method||'GET','GET');seen.push(String(url))
  const response=new Response(packet.body,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.responseURL});return response
 }
 try{
  const jobs=await createCatalogScraper(provider).run({sourceTimeoutMs:30000})
  assert.equal(jobs.length,9,JSON.stringify(jobs.nativeCollectionEvidence?.heldRecords))
  assert.equal(readInventoryEvidence(jobs).listingComplete,true)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,true)
  assert.ok(jobs.every(job=>job.source==='brysa'&&job.country==='India'))
 }finally{globalThis.fetch=original}
})
