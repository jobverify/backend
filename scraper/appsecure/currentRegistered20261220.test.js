import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Offline genuine current replay forbids network')}
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const {readSourceObservationEvidence}=await import('../../scraper-support/utils/sourceObservationEvidence.js')
const {assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-registered-20261220.json.gz',import.meta.url))))
test('genuine five current packets preserve native and corporate raw content as unqualified observations',async t=>{
 let n=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const p=fixture.packets[n++];assert(p);assert.equal(String(url),p.request.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(p.status!==200)return{status:p.status,url:p.finalURL,headers:new Headers(p.headers),body:null}
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalURL})
 })
 const provider=getScraperCatalog().find(p=>p.source==='appsecure'),jobs=await createCatalogScraper(provider).run(),audit=jobs.nativeCollectionEvidence
 assert.equal(n,5);assert.equal(jobs.length,0);assert.equal(audit.rawDocuments.length,3)
 for(const[index,packet]of[fixture.packets[1],fixture.packets[2],fixture.packets[4]].entries())assert.equal(audit.rawDocuments[index].html,Buffer.from(packet.bodyBase64,'base64').toString())
 assert.equal(audit.hiringObservations[0].country,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.browserActivationVerified,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readSourceObservationEvidence(jobs,'appsecure').observedRecordCount,1)
 assert.equal(assessSoftFailureAcquisition(provider,jobs).cleanupOptions.replaceExisting,false)
})
