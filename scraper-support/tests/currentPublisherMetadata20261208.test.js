import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import localCatalog from '../../scraper/indiitsolutions/catalog.js'
import history from './fixtures/currentPublisherMetadataBefore20261208.json' with {type:'json'}
import {createCatalogScraper,getScraperCatalog} from '../providers/index.js'

const rows=JSON.parse(readFileSync(new URL('../providers/customProviders.json',import.meta.url),'utf8').replace(/^\uFEFF/,''))
const sources=['macreq','indiitsolutions']
test('Current publisher metadata keeps both source inventories and dates unverified',()=>{
 for(const source of sources){
  const row=rows.find(row=>row.source===source)
  assert.equal(row.verifiedOn,null);assert.equal(row.runtimeVerified,false);assert.equal(row.requiresRuntimeVerification,true)
  assert.equal(row.authoritativeCurrentPublication,true)
  assert.equal(row.sourceScopeComplete,false);assert.equal(row.sourceListingComplete,false);assert.equal(row.lifecycleCleanupAllowed,false)
  assert.equal(row.verifiedPublicJobCount,null);assert.equal(row.verifiedIndiaJobCount,null)
 }
})
test('Current publisher metadata preserves every original present verification and strategy value',()=>{
 for(const source of sources)assert.deepEqual(rows.find(row=>row.source===source).legacyRecruitmentVerification,history.registered[source])
})
test('Indi IT local catalog retains its exact historical claims while exporting current unknown inventory',()=>{
 assert.deepEqual(localCatalog.legacyRecruitmentVerification,history.local.indiitsolutions)
 assert.equal(localCatalog.verifiedOn,null);assert.equal(localCatalog.runtimeVerified,false);assert.equal(localCatalog.requiresRuntimeVerification,true)
 assert.equal(localCatalog.sourceScopeComplete,false);assert.equal(localCatalog.sourceListingComplete,false);assert.equal(localCatalog.lifecycleCleanupAllowed,false)
 assert.match(localCatalog.verifiedSurfaceSummary,/current|Current/);assert.doesNotMatch(localCatalog.verifiedSurfaceSummary,/five visible roles|Verified on August/)
})
test('Current publisher batch preserves every other complete provider row and its order',()=>{
 const other=rows.filter(row=>!sources.includes(row.source))
 assert.equal(other.length,history.otherProviderRows)
 assert.equal(createHash('sha256').update(JSON.stringify(other)).digest('hex'),history.otherProviderRowsJSONSHA256)
})
for(const source of sources)test(source+' registered unknown root cannot enter generic recovery or probe another route',async t=>{
 const calls=[],home=source==='macreq'?'https://macreq.com/':'https://indiit.com/'
 t.mock.method(globalThis,'fetch',async url=>{
  calls.push(String(url))
  const response=new Response(calls.length===1?'<title>Unknown future publisher</title><a href="/careers/">Careers</a>':'<title>Access denied</title>',
   {status:calls.length===1?200:403,headers:{'content-type':'text/html'}})
  return Object.defineProperty(response,'url',{value:String(url)})
 })
 const scraper=createCatalogScraper(getScraperCatalog().find(row=>row.source===source))
 await assert.rejects(scraper.run({sourceTimeoutMs:1500,requestTimeoutMs:1000}),/unreviewed|302|root200|profile/i)
 assert.deepEqual(calls,[home])
})
