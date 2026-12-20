import test from 'node:test'
import assert from 'node:assert/strict'
import {run,createKoinXScraper,HOMEPAGE_URL} from './script.js'
import {runCurrentKoinx} from './currentNative20261219.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
// Explicit interface controls; the original429 gzip is missing and is NOT
// recreated from these synthetic public Response adapters.
for(const status of [401,403,429])for(const [name,entry]of [['public',run],['factory',options=>createKoinXScraper().run(options)],['native',runCurrentKoinx],['default registered',()=>createCatalogScraper(getScraperCatalog().find(p=>p.source==='koinx')).run()]])test('synthetic '+status+' '+name+' denial remains unread and source-owned',async t=>{
 let requests=0,reads=0,cancels=0
 t.mock.method(globalThis,'fetch',(url,init)=>{requests++;assert.equal(url,HOMEPAGE_URL);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return{status,url,headers:new Headers({'content-type':'text/html','x-koinx-test-evidence':'synthetic'}),body:{getReader(){reads++;throw Error('Forbidden denied body read')},cancel(){cancels++;return Promise.resolve()}}}})
 await assert.rejects(entry(),error=>{assert.equal(error.httpStatus,status);assert.equal(error.failureKind,'blocked_or_access_denied');const a=error.nativeCollectionEvidence;assert.equal(a,error.recruitmentObservations);assert.equal(a.sourceScopeComplete,false);assert.equal(a.listingComplete,false);assert.equal(a.lifecycleCleanupAllowed,false);assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.observedRecordCount,null);assert.equal(a.originals.length,0);assert.equal(a.acquisition.receipts[0].bodyComplete,false);return true})
 assert.equal(requests,1);assert.equal(reads,0);assert.equal(cancels,1)
})
test('synthetic unqualified200 default registered cannot fall back to a different publication',async t=>{
 let requests=0
 t.mock.method(globalThis,'fetch',(url,init)=>{requests++;assert.equal(url,HOMEPAGE_URL);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return Object.defineProperty(new Response('<html><h1>Unreviewed timing/control body</h1></html>',{headers:{'content-type':'text/html'}}),'url',{value:url})})
 await assert.rejects(createCatalogScraper(getScraperCatalog().find(p=>p.source==='koinx')).run(),error=>{assert.match(error.message,/unqualified current corporate/);assert.equal(error.nativeCollectionEvidence.originals.length,1);assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false);return true})
 assert.equal(requests,1)
})
