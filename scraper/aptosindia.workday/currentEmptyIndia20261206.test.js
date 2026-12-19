import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence,isFreshCompleteInventoryEvidence,isVerifiedEmptyEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {resolveZeroJobOutcome,isAuthoritativeEmptyScrape} from '../../scraper-support/runner.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-census-20261206.json.gz',import.meta.url))))
const API='https://aptos.wd108.myworkdayjobs.com/wday/cxs/aptos/Aptos/jobs',CAREERS='https://www.aptos.com/careers'
const canada=fixture.responses.find(r=>r.url.includes('/job/CA-Montreal-Office/')).url
async function replay(t,change,reader=run){
 const counts=new Map(),calls=[];let harnessError
 t.mock.method(globalThis,'fetch',async(url,init={})=>{
  try{
   const n=counts.get(url)??0;counts.set(url,n+1)
   const r=fixture.responses.filter(r=>r.url===url)[n];assert.ok(r,'Uncaptured current request '+url+' #'+n)
   assert.equal(init.method??'GET',r.method);assert.equal(init.body??null,r.requestBody??null)
   const body=Buffer.from(r.rawBodyBase64,'base64');assert.equal(body.length,r.bytes);assert.equal(createHash('sha256').update(body).digest('hex'),r.sha256)
   const packet={url,n,status:r.status,body:body.toString('utf8')};change?.(packet)
   calls.push(url)
   return Object.defineProperties(new Response(packet.body,{status:packet.status,headers:r.headers}),{url:{value:r.finalUrl},redirected:{value:r.redirected}})
  }catch(error){harnessError=error;throw error}
 })
  const jobs=await reader({now:()=>fixture.capturedAt})
 if(harnessError)throw harnessError
 return {jobs,calls,evidence:readInventoryEvidence(jobs),audit:jobs.nativeCollectionEvidence}
}

test('Aptos current two-role global census proves zero India roles only after paired native country models and corporate closure',async t=>{
 const {jobs,calls,evidence,audit}=await replay(t)
 assert.equal(jobs.length,0);assert.equal(calls.length,10)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.firstParty,true);assert.equal(evidence.listingComplete,true)
 assert.equal(evidence.reportedTotal,2,'preserve the genuine global total rather than fabricate an empty global board')
 assert.equal(evidence.indiaFacetCount,0);assert.equal(isFreshCompleteInventoryEvidence(evidence,{now:fixture.capturedAt}),true)
 assert.equal(isVerifiedEmptyEvidence(evidence),false,'global board is not empty')
 assert.equal(audit.complete,true);assert.equal(audit.rawRoles,2);assert.equal(audit.indiaRoles,0);assert.equal(audit.foreignRoles,2)
 assert.deepEqual(audit.openingNativeModels.map(r=>r.code).sort(),['CA','US']);assert.equal(audit.closingNativeModels.length,2)
 assert.equal(audit.openingNativeModels.find(r=>r.code==='CA').employer,'Aptos Canada Inc')
})

test('registered Aptos catalog preserves the complete two-role global census and runner accepts its India zero',async t=>{
 const provider=getScraperCatalog().find(p=>p.source==='aptosindia')
 assert.equal(provider.adapter,'script');assert.match(provider.modulePath,/aptosindia[.]workday[\\/]script[.]js$/)
 const scraper=createCatalogScraper(provider)
 // Replay the native receipts at this attempt's clock so evidence freshness is
 // exercised without making this fixture depend on the original capture date.
 const {jobs,calls,evidence,audit}=await replay(t,undefined,()=>scraper.run({now:()=>new Date().toISOString()}))
 assert.equal(jobs.length,0);assert.equal(calls.length,10)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.firstParty,true);assert.equal(evidence.listingComplete,true)
 assert.equal(evidence.reportedTotal,2);assert.equal(evidence.indiaFacetCount,0)
 assert.equal(isFreshCompleteInventoryEvidence(evidence),true)
 assert.equal(audit.complete,true);assert.equal(audit.rawRoles,2);assert.equal(audit.foreignRoles,2);assert.equal(audit.indiaRoles,0)
 assert.equal(audit.openingNativeModels.length,2);assert.equal(audit.closingNativeModels.length,2)
 assert.equal(resolveZeroJobOutcome(scraper,jobs,[]),'fetched-zero')
 assert.equal(isAuthoritativeEmptyScrape(scraper,jobs),false,'the complete global inventory contains two roles')
})

const mutations=[
 ['conflicting country',p=>p.jobPostingInfo.country.descriptor='India'],
 ['unreviewed country identity',p=>p.jobPostingInfo.country.id='unreviewed-country-id'],
 ['unbound employer',p=>p.hiringOrganization.name='Unrelated Employer'],
 ['conflicting worksite country',p=>p.jobPostingInfo.jobRequisitionLocation.country.alpha2Code='IN'],
 ['additional unreviewed workplace',p=>p.jobPostingInfo.additionalLocations=[{country:{descriptor:'India'}}]],
]
for(const [label,mutate]of mutations)test('Aptos empty-candidate path keeps a hold for '+label,async t=>{
 let applied=false
 const {jobs,evidence,audit}=await replay(t,packet=>{if(packet.url===canada&&packet.n===0){const p=JSON.parse(packet.body);mutate(p);packet.body=JSON.stringify(p);applied=true}})
 assert.equal(applied,true);assert.equal(jobs.length,0);assert.equal(audit.complete,false);assert.equal(evidence.listingComplete,false);assert.equal(isFreshCompleteInventoryEvidence(evidence,{now:fixture.capturedAt}),false)
})

test('Aptos missing India facet cannot replace a complete closing census',async t=>{
 let applied=false
 const {evidence,audit}=await replay(t,packet=>{if(packet.url===API&&packet.n===2){const p=JSON.parse(packet.body);p.total++;packet.body=JSON.stringify(p);applied=true}})
 assert.equal(applied,true);assert.equal(audit.complete,false);assert.equal(evidence.listingComplete,false)
})

test('Aptos foreign native criteria changes invalidate a zero-India closing proof',async t=>{
 let applied=false
 const {evidence,audit}=await replay(t,packet=>{if(packet.url===canada&&packet.n===1){const p=JSON.parse(packet.body);p.jobPostingInfo.jobDescription+='<p>Additional current role criterion.</p>';packet.body=JSON.stringify(p);applied=true}})
 assert.equal(applied,true);assert.equal(audit.complete,false);assert.equal(evidence.listingComplete,false)
})

test('Aptos closing corporate handoff withdrawal prevents complete India-zero evidence',async t=>{
 let applied=false
 const {evidence,audit}=await replay(t,packet=>{if(packet.url===CAREERS&&packet.n===1){packet.body=packet.body.replaceAll('https://aptos.wd108.myworkdayjobs.com/Aptos','https://unrelated.invalid/jobs');applied=true}})
 assert.equal(applied,true);assert.equal(audit.complete,false);assert.equal(evidence.listingComplete,false)
})
