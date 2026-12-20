import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current20261220.json.gz',import.meta.url))))
test('actual registered default stays on eight current reads without generic legacy recovery',async t=>{
 let mono=0;t.mock.method(performance,'now',()=>mono+=1100)
 const reads=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  reads.push(url)
  const expected=fixture.packets[(reads.length-1)%4]
  assert.equal(url,expected.url,'No bare host or unqualified recovery read')
  assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  return Object.defineProperties(new Response(Buffer.from(expected.bodyBase64,'base64'),{status:200,headers:expected.headers}),{url:{value:expected.url},redirected:{value:false}})
 })
 const provider=getScraperCatalog().find(p=>p.source==='cbnits')
 const jobs=await createCatalogScraper(provider).run({})
 assert.equal(reads.length,8)
 assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
 assert.equal(provider.authoritativeCurrentPublication,true)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
