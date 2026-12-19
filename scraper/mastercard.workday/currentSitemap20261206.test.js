import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readCurrentRobots,readCurrentSitemap,runCurrentNative} from './currentNative20261120.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-sitemap-20261206.json.gz',import.meta.url))))
const HOME='https://careers.mastercard.com/us/en/',ROBOTS='https://careers.mastercard.com/robots.txt',MAP=HOME+'sitemap.xml',QUERY=HOME+'search-results'
const receipt=url=>fixture.responses.find(r=>r.url===url),text=url=>Buffer.from(receipt(url).rawBodyBase64,'base64').toString('utf8')

test('Mastercard current captured robots declares its own single urlset without inventing an index',()=>{
 for(const r of fixture.responses){const body=Buffer.from(r.rawBodyBase64,'base64');assert.equal(body.length,r.bytes);assert.equal(createHash('sha256').update(body).digest('hex'),r.sha256);assert.equal(r.status,200);assert.equal(r.finalUrl,r.url)}
 assert.equal(readCurrentRobots(text(ROBOTS)),MAP)
 const map=readCurrentSitemap(text(MAP),'urlset')
 assert.equal(map.kind,'urlset');assert.equal(map.originalXML,text(MAP));assert.equal(map.lastModifiedIsPublication,false)
 assert.ok(map.links.some(url=>/^https:\/\/careers[.]mastercard[.]com\/us\/en\/job\/R-\d+\//.test(url)))
})

test('Mastercard collector consumes the captured direct urlset before its currently declared query',async()=>{
 const calls=[],boundary=Object.assign(Error('Captured sitemap reached declared query'),{abortRetries:true})
 await assert.rejects(runCurrentNative({now:()=>fixture.observedAt,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(url===QUERY)throw boundary
  const r=receipt(url);assert.ok(r,'Unexpected unbound URL '+url)
  return Object.defineProperties(new Response(Buffer.from(r.rawBodyBase64,'base64'),{status:r.status,headers:r.headers}),{url:{value:r.finalUrl},redirected:{value:r.redirected}})
 }}),error=>error===boundary)
 assert.deepEqual(calls,[HOME,ROBOTS,MAP,QUERY])
})

for(const changed of ['https://other-employer.example/us/en/sitemap.xml',HOME+'unreviewed.xml',MAP+'?publisher=other'])test('Mastercard robots does not authorize an unreviewed sitemap '+changed,()=>{
 assert.throws(()=>readCurrentRobots(text(ROBOTS).replace(MAP,changed)),/native|publisher|sitemap/i)
})

test('Mastercard direct urlset cannot masquerade as a sitemap index or redefine XML entities',()=>{
 assert.throws(()=>readCurrentSitemap(text(MAP),'sitemapindex'),/native|sitemap/i)
 assert.throws(()=>readCurrentSitemap('<!DOCTYPE urlset [<!ENTITY x "bad">]>'+text(MAP),'urlset'),/native|XML|bound/i)
})

const publication=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-publication-20261206.json.gz',import.meta.url))))
async function replayCurrentPublication(change){
 const counts=new Map(),calls=[];let harnessError
 const jobs=await runCurrentNative({now:()=>publication.observedAt,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  try{
   assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
   const n=counts.get(url)??0;counts.set(url,n+1)
   const r=publication.responses.filter(r=>r.url===url)[n];assert.ok(r,'Uncaptured request '+url+' #'+n)
   const body=Buffer.from(r.rawBodyBase64,'base64');assert.equal(createHash('sha256').update(body).digest('hex'),r.sha256)
   const changed=change?.({url,n,body:body.toString('utf8')})??body
   calls.push(url)
   return Object.defineProperties(new Response(changed,{status:r.status,headers:r.headers}),{url:{value:r.finalUrl},redirected:{value:r.redirected}})
  }catch(error){harnessError=error;throw error}
 }})
 if(harnessError)throw harnessError
 return {jobs,calls}
}

test('Mastercard current direct-sitemap publication returns nine independently paired India roles with inventory holds',async()=>{
 const {jobs,calls}=await replayCurrentPublication()
 assert.equal(jobs.length,9);assert.equal(calls.length,26)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.nativeEmployerDisplayName,'Mastercard');assert.equal(job.sourceDetailComplete,true);assert.ok(job.jobDescription.length>4000);assert.equal(job.sourceNativeRoleVersions.length,2);assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.equal(job.backendApplicationActivationVerified,false)}
 assert.equal(jobs.nativeCollectionEvidence.originalOpeningPublication.declaration.kind,'urlset')
})

test('Mastercard current closing direct-sitemap withdrawal still holds the affected role',async()=>{
 const role=publication.responses.find(r=>r.url.includes('/job/')).url
 const {jobs}=await replayCurrentPublication(({url,n,body})=>url===MAP&&n===1?body.replaceAll(role,HOME+'withdrawn-role'):body)
 assert.equal(jobs.length,8);assert.ok(!jobs.some(job=>job.sourceUrl===role));assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
