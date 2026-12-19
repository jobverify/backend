import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import * as source from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {extractionDetailHealth} from '../../scraper-support/utils/extractionDetailHealth.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/native-20261206.json.gz',import.meta.url))))
const packets=fixture.packets,CAREERS=source.CAREERS_URL,HOME=source.HOMEPAGE_URL,CMS='https://amicorp.com/wp-json/wp/v2/pages/3468'
const body=url=>packets.find(p=>p.url===url).body
const DETAIL='https://amicorp.com/careers/client-messaging-whatsapp-lead-mumbai-jd/'
const provider=()=>getScraperCatalog().find(p=>p.source==='amicorp')
function replay(change=()=>{},options={}){
 const calls=[],visits=new Map()
 return{calls,visits,run:()=>createCatalogScraper(provider()).run({...options,fetchText:async url=>{
  calls.push(url);const visit=(visits.get(url)??0)+1;visits.set(url,visit)
  const original=packets.find(p=>p.url===url);assert.ok(original,'No invented native URL: '+url)
  const p={...original};await change(p,url,visit);return p.body
 }})}
}

test('genuine current native cards survive the published role path migration',()=>{
 assert.equal(fixture.synthetic,false)
 for(const p of packets)assert.equal(createHash('sha256').update(p.body).digest('hex'),p.sha256)
 assert.equal(source.extractCareerListings(body(CAREERS)).length,40)
 assert.equal(source.extractCareerListings(body(CAREERS),{preserveDuplicates:true}).length,41)
 assert.equal(source.extractIndiaListings(body(CAREERS)).length,15)
 assert.equal(source.hasOfficialCareersSurface(body(CAREERS)),true)
})

test('current declared public CMS record restores twelve full India roles while native contradictions stay held',async()=>{
 const r=replay(),jobs=await r.run(),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,12);assert.equal(audit.observedNativeCardCount,41);assert.equal(audit.uniqueNativeCardCount,40)
 assert.equal(audit.observedIndiaCardCount,15);assert.equal(audit.closingInventoryMatches,true);assert.equal(audit.finalInventoryReadAfterDetails,true)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.duplicateCardConflicts.length,1)
 const failures=audit.failures.filter(f=>f.stage==='native-detail')
 assert.equal(new Set(failures.map(f=>f.sourceUrl)).size,3)
 assert.equal(new Set(failures.filter(f=>f.failureKind==='identity-mismatch').map(f=>f.sourceUrl)).size,2)
 assert.ok(failures.some(f=>f.failureKind==='native-publication-date-conflict'&&f.listingDate==='2026-02-05'&&f.detailDate==='2025-02-05'))
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true);assert.ok(job.jobDescription.length>150);assert.ok(job.sourceUrl.startsWith('https://amicorp.com/careers/'))}
 assert.equal(r.calls.includes(source.PAGE_SITEMAP_URL),false);assert.equal(r.visits.get(CMS),3)
 assert.equal(r.visits.get(DETAIL),2);assert.equal(r.calls.length,38)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(extractionDetailHealth(jobs).nativeCollections[0].countsReconciled,true)
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider(),jobs).runnerOutcome),false)
})

test('a current native role keeps its canonical identity and all authored criteria after the move',()=>{
 const listing=source.extractIndiaListings(body(CAREERS)).find(j=>j.sourceUrl===DETAIL)
 const job=source.extractJobDetail({listing,html:body(DETAIL)})
 assert.equal(job.jobId,'amicorp-client-messaging-whatsapp-lead-mumbai-jd');assert.equal(job.requisitionId,null)
 assert.equal(job.postingDate,'2026-10-23');assert.ok(job.jobDescription.includes('Additional Information'))
 assert.ok(job.jobDescription.length>9000);assert.equal(job.sourceDetailComplete,true)
})

test('a foreign, unrelated or credential-bearing role link cannot enter the current collection',()=>{
 for(const target of ['https://foreign.invalid/careers/fake/','https://user:secret@amicorp.com/careers/fake/','https://amicorp.com/not-careers/fake/']){
  const html=body(CAREERS).replaceAll(DETAIL,target)
  assert.ok(!source.extractCareerListings(html).some(j=>j.sourceUrl===target))
 }
})

test('an extra role present only in CMS content cannot qualify a complete public card model',async()=>{
 const r=replay((p,url)=>{if(url===CMS){const value=JSON.parse(p.body);value.content.rendered=value.content.rendered.replaceAll(DETAIL,'https://amicorp.com/careers/unadvertised-india-role/');p.body=JSON.stringify(value)}})
 await assert.rejects(r.run(),/CMS.*cards|cards.*CMS/i)
 assert.equal(r.calls.some(u=>u.includes('unadvertised-india-role')),false)
})

test('a protected or unpublished CMS record cannot authorize public inventory',async()=>{
 for(const change of [m=>{m.status='draft'},m=>{m.content.protected=true},m=>{m.link='https://foreign.invalid/careers/'}]){
  const r=replay((p,url)=>{if(url===CMS){const model=JSON.parse(p.body);change(model);p.body=JSON.stringify(model)}})
  await assert.rejects(r.run(),/CMS|publication/i);assert.equal(r.calls.includes(DETAIL),false)
 }
})

test('closing full native criteria changes exclude the affected role',async()=>{
 const r=replay((p,url,visit)=>{if(url===DETAIL&&visit===2){const changed=p.body.replace('Additional Information','Updated Additional Information');assert.notEqual(changed,p.body);p.body=changed}})
 const jobs=await r.run();assert.equal(jobs.length,11);assert.equal(jobs.some(j=>j.sourceUrl===DETAIL),false)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>f.failureKind==='native-closing-detail-changed'))
})

test('a final advertised-role removal cannot survive earlier matching cards and details',async()=>{
 const r=replay((p,url,visit)=>{if(visit===3&&url===CAREERS)p.body=p.body.replaceAll(DETAIL,'https://amicorp.com/careers/changed-current-role/');if(visit===3&&url===CMS){const m=JSON.parse(p.body);m.content.rendered=m.content.rendered.replaceAll(DETAIL,'https://amicorp.com/careers/changed-current-role/');p.body=JSON.stringify(m)}})
 const jobs=await r.run();assert.equal(jobs.some(j=>j.sourceUrl===DETAIL),false)
 assert.equal(jobs.nativeCollectionEvidence.closingInventoryMatches,false)
})

test('the current parser does not treat a comment-only employer identity as active',async()=>{
 const r=replay((p,url)=>{if(url===HOME)p.body=p.body.replace(/(<title>[\s\S]*?<\/title>)/,'<!--$1-->')})
 await assert.rejects(r.run(),/homepage|employer/i)
})

test('a changed public CMS declaration cannot authorize an unrelated origin',async()=>{
 const r=replay((p,url)=>{if(url===CAREERS)p.body=p.body.replaceAll(CMS,'https://foreign.invalid/wp-json/wp/v2/pages/3468')})
 await assert.rejects(r.run(),/CMS/i);assert.equal(r.calls.some(url=>url.startsWith('https://foreign.invalid/')),false)
})

test('a bounded sample cannot clear the source coverage hold',async()=>{
 const r=replay(()=>{},{maxJobs:2}),jobs=await r.run()
 assert.equal(jobs.length,1);assert.equal(jobs[0].sourceUrl,DETAIL)
 assert.equal(jobs.nativeCollectionEvidence.limited,true);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('a native HTTP denial stops before any alternate channel or closing retry',async()=>{
 const stop=Object.assign(Error('HTTP 403 for current public role'),{status:403})
 const r=replay((_p,url)=>{if(url===DETAIL)throw stop})
 await assert.rejects(r.run(),error=>error===stop);assert.equal(r.calls.at(-1),DETAIL);assert.equal(r.visits.get(DETAIL),1)
})

test('opaque caller cancellation survives current inventory acquisition',async()=>{
 const controller=new AbortController(),stop=Object.freeze({stopCurrentAmicorp:true})
 const r=replay((_p,url)=>{if(url===CMS){controller.abort(stop);return new Promise(()=>{})}},{signal:controller.signal})
 await assert.rejects(r.run(),error=>error===stop);assert.equal(r.calls.at(-1),CMS)
})

test('registered default transport preserves a current CMS rejection without alternate acquisition',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual')
  const p=packets.find(p=>p.url===url);assert.ok(p,'No alternate route')
  let text=p.body
  if(url===CMS){const model=JSON.parse(text);model.status='draft';text=JSON.stringify(model)}
  return Object.defineProperty(new Response(text,{status:200,headers:p.headers}),'url',{value:p.finalUrl})
 })
 assert.equal(provider().authoritativeCurrentPublication,true)
 await assert.rejects(createCatalogScraper(provider()).run({signal:AbortSignal.timeout(15000)}),/CMS employer page publication/)
 assert.deepEqual(calls,[CAREERS,HOME,CMS])
})

test('registered native HTTP denial stays typed and starts no fallback',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url)=>{
  calls.push(url);const p=packets.find(p=>p.url===url);assert.ok(p)
  return Object.defineProperty(new Response(url===CMS?'Access denied':p.body,{status:url===CMS?403:200,headers:p.headers}),'url',{value:p.finalUrl})
 })
 await assert.rejects(createCatalogScraper(provider()).run({signal:AbortSignal.timeout(15000)}),error=>error.status===403)
 assert.deepEqual(calls,[CAREERS,HOME,CMS])
})
