import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,readCurrentRevatureHome} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-redirect-20261218.json.gz',import.meta.url))))
function replay(packets=structuredClone(original),extra={}){
 let count=0
 const fetchImpl=async(url,init)=>{const p=packets[count++];assert.ok(p);assert.equal(url,p.requestedUrl);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return{status:p.status,url:p.responseUrl,redirected:p.redirected,headers:new Headers(p.headers),body:new Response(Buffer.from(p.bodyBase64,'base64')).body}}
 return{run:()=>run({fetchImpl,now:()=> '2026-12-18T20:15:00.000Z',...extra}),count:()=>count}
}
test('original www to bare-host canonical redirect recovers the current candidature programme, not vacancies',async()=>{
 const source=replay(),jobs=await source.run()
 assert.equal(source.count(),6);assert.equal(jobs.length,0)
 const audit=jobs.recruitmentObservations
 assert.equal(audit.nativeProgrammeSemanticClosingReconciled,true)
 assert.equal(audit.nativeOpening.home.careersURL,'https://revature.com/revature-technology-trainer-candidature-confirmation-form')
 assert.equal(audit.nativeOpening.navigation[0].status,301)
 assert.equal(audit.nativeProgrammeCount,1)
 assert.equal(audit.observedVacancyCount,0)
 assert.equal(readInventoryEvidence(jobs).pagesFetched,6)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.equal(readInventoryEvidence(jobs).verifiedAt,'2026-12-18T20:15:00.000Z')
})
const home='https://www.revature.com/',canonical='https://revature.com/'
for(const location of ['https://other.example/','http://revature.com/','https://name:secret@revature.com/','https://revature.com/other','https://revature.com/?board=1','https://revature.com/#careers'])test('unreviewed canonical redirect target is rejected: '+location,async()=>{
 const packets=structuredClone(original);packets[0].headers.location=location
 const source=replay(packets)
 await assert.rejects(source.run(),error=>{assert.equal(error.httpStatus,301);assert.equal(error.recruitmentObservations.sourceNativeRequests,1);assert.equal(error.recruitmentObservations.originalResponses[0].headers.location,location);return true})
 assert.equal(source.count(),1)
})
for(const status of [302,307,308])test('only the observed permanent301 navigation is admitted: '+status,async()=>{
 const packets=structuredClone(original);packets[0].status=status
 const source=replay(packets)
 await assert.rejects(source.run(),error=>error.httpStatus===status)
 assert.equal(source.count(),1)
})
test('redirect metadata cannot silently change the response authority',async()=>{
 const packets=structuredClone(original);packets[0].responseUrl=canonical
 const source=replay(packets)
 await assert.rejects(source.run(),error=>error.abortRetries===true&&error.httpStatus===301)
 assert.equal(source.count(),1)
})
test('a second redirect is preserved without following a redirect chain',async()=>{
 const packets=structuredClone(original);packets[1].status=301;packets[1].headers.location=home
 const source=replay(packets)
 await assert.rejects(source.run(),error=>{assert.equal(error.httpStatus,301);assert.equal(error.recruitmentObservations.originalResponses[1].headers.location,home);assert.equal(error.recruitmentObservations.nativeProgrammeCount,0);return true})
 assert.equal(source.count(),2)
})
test('canonical-host denial stays403 before body acquisition',async()=>{
 let count=0,touched=0
 await assert.rejects(run({fetchImpl:async url=>{count++;if(url===home)return{status:301,url,headers:new Headers(original[0].headers),body:null};assert.equal(url,canonical);return{status:403,url,headers:new Headers({'content-type':'text/html'}),body:{cancel:async()=>{},getReader(){touched++;throw Error('unread denial body')}}}}}),error=>{
  assert.equal(error.httpStatus,403);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.recruitmentObservations.sourceNativeRequests,2);assert.equal(error.recruitmentObservations.nativeProgrammeCount,0);assert.equal(error.recruitmentObservations.originalResponses[1].status,403);return true
 })
 assert.equal(count,2);assert.equal(touched,0)
})
test('CSS-hidden careers declarations cannot supply current employer authority',()=>{
 const html=Buffer.from(original[1].bodyBase64,'base64').toString('utf8')
 assert.throws(()=>readCurrentRevatureHome(html.replace('</head>','<style>a#Nav-Careers{display:none}</style></head>'),canonical),/Careers At Revature declaration/)
})
test('closing canonical navigation must reconcile with the opening declaration',async()=>{
 const packets=structuredClone(original);packets[3].headers.location='https://revature.com/?changed=1'
 const source=replay(packets)
 await assert.rejects(source.run(),error=>{assert.equal(error.httpStatus,301);assert.equal(error.recruitmentObservations.nativeProgrammeCount,1);assert.equal(error.recruitmentObservations.nativeProgrammeSemanticClosingReconciled,false);assert.equal(error.recruitmentObservations.originalResponses.length,4);return true})
 assert.equal(source.count(),4)
})
test('caller cancellation on the canonical receipt preserves the exact caller reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'cancel canonical read'});let count=0
 await assert.rejects(run({signal:controller.signal,fetchImpl:async url=>{count++;if(url===home)return{status:301,url,headers:new Headers(original[0].headers),body:null};controller.abort(reason);return{status:200,url,headers:new Headers(original[1].headers),body:new Response(Buffer.from(original[1].bodyBase64,'base64')).body}}}),error=>error===reason)
 assert.equal(count,2)
})
