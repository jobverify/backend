import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {getScraperCatalog} from '../providers/index.js'
import {recoverEmptyOnlyRecruitment} from '../utils/emptyOnlyRecruitmentRecovery.js'
import {createVerifiedRecruitmentScraper} from '../utils/verifiedRecruitment.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/chargebee-origin-stop-20261206.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(p=>p.source==='chargebee')
const denied=fixture.packets.find(p=>p.status===429)
test.beforeEach(t=>t.mock.method(globalThis,'fetch',()=>assert.fail('Origin-stop regressions forbid live HTTP')))
const replay=async({status=429,body,headers={}}={})=>{
 const calls=[]
 const jobs=await recoverEmptyOnlyRecruitment([],provider,{emptyOnlyRecovery:{now:()=>new Date(fixture.observedAt),maxRequests:16,maxPages:6,
  fetchImpl:async(url,init)=>{
   calls.push(url);assert.equal(init.method||'GET','GET')
   const row=fixture.packets.find(p=>p.url===url);assert.ok(row,'Only captured current public requests are admitted: '+url)
   const isDenied=url===denied.url
   const response=new Response(isDenied?body??row.body:row.body,{status:isDenied?status:row.status,headers:{...row.headers,...(isDenied?headers:{})}})
   Object.defineProperty(response,'url',{value:row.responseURL});return response
  }}})
 return {jobs,calls,audit:jobs.emptyOnlyRecruitmentRecovery}
}

test('captured Chargebee429 stops later same-origin discovery without weakening its inventory hold',async()=>{
 const {jobs,calls,audit}=await replay()
 assert.deepEqual(calls.filter(url=>new URL(url).origin==='https://www.linkedin.com'),fixture.packets.filter(p=>p.url.includes('linkedin.com')).slice(0,2).map(p=>p.url))
 assert.equal(audit.requestCount,5);assert.equal(audit.receipts.length,5)
 assert.equal(audit.receipts.at(-1).status,429);assert.equal(audit.receipts.at(-1).bodySHA256,denied.bodySHA256)
 assert.equal(audit.failures[0].status,429)
 assert.equal(audit.nativeRecords,0);assert.equal(jobs.length,0)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const status of [401,403,451])test('HTTP'+status+' stops later reads on the denied public origin',async()=>{
 const {calls,audit}=await replay({status})
 assert.equal(calls.filter(url=>new URL(url).origin==='https://www.linkedin.com').length,2)
 assert.equal(audit.receipts.at(-1).status,status)
 assert.equal(audit.failures[0].status,status)
})
for(const kind of ['header','document'])test('a current '+kind+' access challenge stops the public origin even with HTTP200',async()=>{
 const {calls,audit}=await replay({status:200,body:'<html><head><title>Just a moment...</title></head><body>Verify you are human</body></html>',
  headers:kind==='header'?{'cf-mitigated':'challenge'}:{}})
 assert.equal(calls.filter(url=>new URL(url).origin==='https://www.linkedin.com').length,2)
 assert.match(audit.failures[0].message,/access challenge/i)
 assert.equal(audit.receipts.at(-1).status,200)
})
test('a server error alone does not invent an access challenge or block independent declared paths',async()=>{
 const {calls,audit}=await replay({status:503,body:'Temporarily unavailable'})
 assert.equal(calls.filter(url=>new URL(url).origin==='https://www.linkedin.com').length,3)
 assert.equal(audit.failures[0].status,503)
 assert.notEqual(audit.failures[0].accessChallenge,true)
})
test('a denied origin does not suppress an independently bound different public origin',async()=>{
 const calls=[]
 await assert.rejects(createVerifiedRecruitmentScraper({source:'originstopfixture',companyName:'Example',
  companyCareerPage:'https://careers.example.test/',officialHomepageUrl:'https://www.example.test/'}).run({maxRequests:4,
  fetchPage:async url=>{calls.push(url);return {url,status:url.includes('careers.')?403:503,html:'Unavailable'}}}),error=>{
  assert.deepEqual(error.recruitmentObservations.receipts.map(r=>r.status),[403,503]);return true
 })
 assert.equal(calls.length,2)
})
test('an injected page reader rejection with HTTP403 also stops later same-origin reads',async()=>{
 const calls=[]
 await assert.rejects(createVerifiedRecruitmentScraper({source:'originstopfixture',companyName:'Example',
  companyCareerPage:'https://www.example.test/careers/',officialHomepageUrl:'https://www.example.test/'}).run({maxRequests:4,
  fetchPage:async url=>{calls.push(url);throw Object.assign(new Error('Denied'),{status:403})}}),error=>{
  assert.equal(error.recruitmentObservations.requestCount,1);assert.equal(error.recruitmentObservations.failures[0].status,403);return true
 })
 assert.equal(calls.length,1)
})
test('after a stop, automatic redirects cannot send a new request back to a stopped origin',async()=>{
 const calls=[],redirects=[]
 await assert.rejects(createVerifiedRecruitmentScraper({source:'originstopfixture',companyName:'Example',
  companyCareerPage:'https://careers.example.test/',officialHomepageUrl:'https://www.example.test/'}).run({maxRequests:4,fetchImpl:async(url,init)=>{
   calls.push(url);redirects.push(init.redirect)
   let status=403,final=url,headers={'content-type':'text/html'}
   if(url==='https://www.example.test/'){
    if(init.redirect==='follow'){calls.push('https://careers.example.test/other');final=calls.at(-1)}
    else{status=302;headers.location='https://careers.example.test/other'}
   }
   const response=new Response('Unavailable',{status,headers});Object.defineProperty(response,'url',{value:final});return response
  }}))
 assert.deepEqual(calls,['https://careers.example.test/','https://www.example.test/'])
 assert.deepEqual(redirects,['follow','manual'])
})
