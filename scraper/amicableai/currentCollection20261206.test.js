import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {nativeScriptPlan} from './currentPublicContract20261206.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/native-20261206.json.gz',import.meta.url))))
const packets=fixture.packets,HOME='https://amicable.io/',CAREERS=HOME+'careers',BOARD='https://app.screenloop.com/careers/amicable'
const CLIENT=packets.find(p=>/\/application-[a-f0-9]+\.js$/.test(p.url)).url
const CSS=packets.find(p=>p.url.includes('f8bb56e2e.min.css')).url
const DETAIL=BOARD+'/job_posts/8921?tab=overview'
const provider=()=>getScraperCatalog().find(p=>p.source==='amicableai')
const props=html=>JSON.parse(readNativeDocument(html).nodes(n=>n.attrs['data-react-class']?.startsWith('applicant_tracking/'))[0].attrs['data-react-props'])
const editModel=(html,change)=>{
 const model=props(html);change(model)
 const encoded=JSON.stringify(model).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll("'",'&#39;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const updated=html.replace(/\bdata-react-props=(["'])([\s\S]*?)\1/,()=>`data-react-props="${encoded}"`)
 assert.notEqual(updated,html);return updated
}
const editStructured=(html,change)=>{
 const node=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0]
 const value=JSON.parse(node.raw);change(value)
 const updated=html.replace(node.raw,JSON.stringify(value));assert.notEqual(updated,html);return updated
}
function replay(change=()=>{},options={}){
 const calls=[],visits=new Map()
 return{calls,visits,run:()=>createCatalogScraper(provider()).run({...options,fetchPage:async url=>{
  calls.push(url);const visit=(visits.get(url)??0)+1;visits.set(url,visit)
  const original=packets.find(p=>p.url===url);assert.ok(original,'No invented or alternate public response: '+url)
  const p={...original};await change(p,url,visit);return p
 }})}
}

test('genuine current configured board resolves all eight UK roles and a complete India zero',async()=>{
 assert.equal(fixture.synthetic,false);assert.equal(packets.length,15)
 for(const p of packets)assert.equal(createHash('sha256').update(p.html).digest('hex'),p.sha256)
 const r=replay(),jobs=await r.run(),audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(evidence.reportedTotal,8);assert.equal(evidence.indiaFacetCount,0)
 assert.equal(evidence.listingComplete,true);assert.equal(evidence.lifecycleCleanupAllowed,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.sourceCompanyWideScopeComplete,false)
 assert.equal(audit.sourceDeclaredBoardScopeComplete,true);assert.equal(audit.sourceLifecycleCleanupVerified,true)
 assert.equal(audit.corporateStylingDeployment,'current-20261206')
 assert.equal(audit.observedDetails.length,8);assert.deepEqual(audit.failures,[])
 assert.equal(audit.finalInventoryReadAfterDetails,true);assert.equal(audit.closingInventoryMatches,true)
 for(const job of audit.observedDetails){
  const native=props(packets.find(p=>p.url===job.sourceUrl).html)
  assert.equal(job.jobDescription,native.jobPostHtmlString);assert.equal(job.country,'United Kingdom')
  const structured=JSON.parse(readNativeDocument(packets.find(p=>p.url===job.sourceUrl).html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0].raw)
  assert.equal(job.sourceDetailComplete,true);assert.equal(job.postingDate,new Date(structured.datePosted).toISOString())
  assert.equal(job.sourcePostingDate,structured.datePosted);assert.equal(job.sourcePostingDateUnavailable,false)
 }
 assert.equal(r.visits.get(BOARD),3);assert.equal(r.visits.get(CLIENT),2);assert.equal(r.calls.at(-1),BOARD)
 for(const p of packets.filter(p=>p.url.includes('/job_posts/')))assert.equal(r.visits.get(p.url),2)
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider(),jobs).runnerOutcome),true)
})

test('unchanged declared frame path rejects a modified current CSS body',async()=>{
 const r=replay((p,url)=>{if(url===CSS)p.html+='\n.iframe-wrapper{display:none!important}'})
 await assert.rejects(r.run(),/CSS visibility contract changed/);assert.equal(r.calls.includes(BOARD),false)
})

for(const [name,mutate,pattern]of[
 ['new stylesheet',html=>html.replace('</head>','<link rel="stylesheet" href="https://amicable.io/unknown.css"></head>'),/CSS visibility path changed/],
 ['hidden frame',html=>html.replace('class="iframe-wrapper"','class="iframe-wrapper" style="display:none"'),/handoff changed/],
 ['unreviewed current client',html=>html.replace(CLIENT,CLIENT.replace('31e8c7','111111')),/client|script/i],
 ['extra public script',html=>html.replace('</head>','<script src="https://amicable.io/unknown.js"></script></head>'),/client|script/i],
])test(name+' cannot qualify the current declared collection',async()=>{
 const r=replay((p,url)=>{if(url===(name.includes('script')||name.includes('client')?BOARD:CAREERS)){const next=mutate(p.html);assert.notEqual(next,p.html);p.html=next}})
 await assert.rejects(r.run(),pattern);assert.equal(r.calls.some(url=>url.includes('unknown.')),false)
})

test('current public pagination change is rejected before any role detail',async()=>{
 const r=replay((p,url)=>{if(url===CLIENT){const next=p.html.replace('PAGE_SIZE3=10','PAGE_SIZE3=0');assert.notEqual(next,p.html);p.html=next}})
 await assert.rejects(r.run(),/client|pagination|PAGE_SIZE3/i);assert.equal(r.calls.includes(DETAIL),false)
})

for(const [name,change]of[
 ['missing full criteria',m=>{m.jobPostHtmlString=''}],
 ['hidden authored criteria',m=>{m.jobPostHtmlString='<div style="display:none">'+m.jobPostHtmlString+'</div>'}],
 ['unpublished role',m=>{m.previewJobPost.status='draft'}],
 ['conflicting detail country',m=>{m.previewJobPost.locationCountry='India'}],
 ['unknown detail country',m=>{m.previewJobPost.locationCountry='Worldwide'}],
 ['changed native employer',m=>{m.companyInfo.organizationId=475}],
])test(name+' keeps India zero unverified',async()=>{
 const r=replay((p,url)=>{if(url===DETAIL)p.html=editModel(p.html,change)})
 const jobs=await r.run(),evidence=readInventoryEvidence(jobs),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(evidence.listingComplete,false)
 assert.equal(evidence.lifecycleCleanupAllowed,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(audit.sourceScopeComplete,false);assert.ok(audit.failures.length>0)
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider(),jobs).runnerOutcome),false)
})

test('current detail page must declare the qualified public client too',async()=>{
 const r=replay((p,url)=>{if(url===DETAIL)p.html=p.html.replace(CLIENT,CLIENT.replace('31e8c7','111111'))})
 const jobs=await r.run();assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>/client|script/i.test(f.reason)))
})

test('native continuation cannot masquerade as a complete array',async()=>{
 const r=replay((p,url)=>{if(url===BOARD)p.html=editModel(p.html,m=>{m.hasMore=true})})
 await assert.rejects(r.run(),/continuation/);assert.equal(r.calls.includes(DETAIL),false)
})

test('duplicate native post identifiers remain rejected',async()=>{
 const r=replay((p,url)=>{if(url===BOARD)p.html=editModel(p.html,m=>{m.jobPosts.push(m.jobPosts[0])})})
 await assert.rejects(r.run(),/duplicate/)
})

test('changed closing full criteria retains a coverage hold',async()=>{
 const addition='<p>A newly changed public responsibility.</p>'
 const r=replay((p,url,visit)=>{if(url===DETAIL&&visit===2){p.html=editModel(p.html,m=>{m.jobPostHtmlString+=addition});p.html=editStructured(p.html,m=>{m.description+=addition})}})
 const jobs=await r.run();assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>f.stage==='detail-closing'));assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('final inventory after all closing details detects a removed role',async()=>{
 const r=replay((p,url,visit)=>{if(url===BOARD&&visit===3)p.html=editModel(p.html,m=>{m.jobPosts=m.jobPosts.slice(1)})})
 const jobs=await r.run();assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.closingInventoryMatches,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('final inventory cannot change the employer public script declaration',async()=>{
 const r=replay((p,url,visit)=>{if(url===BOARD&&visit===3)p.html=p.html.replace(CLIENT,CLIENT.replace('31e8c7','111111'))})
 await assert.rejects(r.run(),/client|script/i)
})

test('current HTTP denial is typed and stops without fallback',async()=>{
 const r=replay((p,url)=>{if(url===DETAIL)p.status=403})
 await assert.rejects(r.run(),error=>error.status===403&&/public HTTP 403/.test(error.message))
 assert.equal(r.calls.at(-1),DETAIL);assert.equal(r.visits.get(DETAIL),1)
})

test('an opaque caller cancellation survives the public detail boundary',async()=>{
 const controller=new AbortController(),stop=Object.freeze({callerStopped:true})
 const r=replay((p,url)=>{if(url===DETAIL){controller.abort(stop);throw stop}},{signal:controller.signal})
 await assert.rejects(r.run(),error=>error===stop);assert.equal(r.calls.at(-1),DETAIL)
})

test('maxJobs zero preserves the existing unbounded native collection convention',async()=>{
 const r=replay(()=>{},{maxJobs:0})
 const jobs=await r.run();assert.equal(jobs.length,0);assert.equal(r.calls.length,31)
 assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(jobs.nativeCollectionEvidence.observedDetails.length,8)
})

for(const[name,change]of[
 ['structured remote country contradicts listing',m=>{m.applicantLocationRequirements.name='IN'}],
 ['structured employer differs',m=>{m.hiringOrganization.name='Another employer'}],
 ['structured title differs',m=>{m.title='Unrelated role'}],
 ['structured criteria differs',m=>{m.description+='<p>Unmatched responsibility.</p>'}],
 ['future posting date',m=>{m.datePosted='2099-01-01T00:00:00Z'}],
 ['invalid calendar date',m=>{m.datePosted='2026-02-30T00:00:00Z'}],
 ['expired role',m=>{m.validThrough='2020-01-01T00:00:00Z'}],
])test(name+' prevents a verified India zero',async()=>{
 const r=replay((p,url)=>{if(url===DETAIL)p.html=editStructured(p.html,change)})
 const jobs=await r.run();assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.ok(jobs.nativeCollectionEvidence.failures.length>0)
})

test('missing authored posting date stays unavailable without inventing a date',async()=>{
 const r=replay((p,url)=>{if(url===DETAIL)p.html=editStructured(p.html,m=>{delete m.datePosted})})
 const jobs=await r.run(),job=jobs.nativeCollectionEvidence.observedDetails.find(j=>j.sourceUrl===DETAIL)
 assert.equal(job.postingDate,null);assert.equal(job.sourcePostingDate,null);assert.equal(job.sourcePostingDateUnavailable,true)
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})

test('only numeric telemetry durations may vary while public executable declarations remain exact',()=>{
 const original=packets.find(p=>p.url===BOARD).html,baseline=nativeScriptPlan(original)
 const changed=original.replace('"applicationTime":44','"applicationTime":999').replace('"queueTime":0','"queueTime":7')
 assert.notEqual(changed,original);assert.deepEqual(nativeScriptPlan(changed),baseline)
 const executable=original.replace('"applicationTime":44','"applicationTime":fetch("/jobs")')
 assert.throws(()=>nativeScriptPlan(executable),/telemetry duration/)
 const alteredAccount=original.replace('"applicationID":"513382978"','"applicationID":"1"')
 assert.notDeepEqual(nativeScriptPlan(alteredAccount),baseline)
 const appended=original.replace('"agent":""}', '"agent":""};window.changedJobs=[];')
 assert.throws(()=>nativeScriptPlan(appended),/telemetry script/)
})

test('registered default transport completes the same configured inventory using bounded credential-free GETs',async()=>{
 const calls=[]
 const jobs=await createCatalogScraper(provider()).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');assert.equal(init.body,undefined)
  const p=packets.find(p=>p.url===url);assert.ok(p,'No alternate reads');calls.push(url)
  return Object.defineProperty(new Response(p.html,{status:p.status,headers:p.headers}),'url',{value:p.url})
 }})
 assert.equal(calls.length,31);assert.equal(calls.at(-1),BOARD)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false);assert.equal(jobs.nativeCollectionEvidence.observedDetails.length,8)
})

for(const [name,status,mime,pattern]of[
 ['denied native CSS',429,'text/css',/public HTTP 429/],
 ['HTML replacing native CSS',200,'text/html',/MIME/],
])test('default transport stops on '+name,async()=>{
 const calls=[]
 await assert.rejects(createCatalogScraper(provider()).run({requestIntervalMs:0,fetchImpl:async(url)=>{
  calls.push(url);const p=packets.find(p=>p.url===url);assert.ok(p)
  return Object.defineProperty(new Response(p.html,{status:url===CSS?status:200,headers:url===CSS?{'content-type':mime}:p.headers}),'url',{value:url})
 }}),pattern)
 assert.deepEqual(calls,[HOME,CAREERS,CSS])
})

test('default transport cancels an oversized response stream before consuming the rest',async()=>{
 let cancelled=false,chunks=0
 const stream=new ReadableStream({pull(controller){chunks++;controller.enqueue(new Uint8Array(1000000))},cancel(){cancelled=true}})
 await assert.rejects(createCatalogScraper(provider()).run({requestIntervalMs:0,fetchImpl:async()=>
  Object.defineProperty(new Response(stream,{status:200,headers:{'content-type':'text/html'}}),'url',{value:HOME})
 }),/body limit exceeded/)
 assert.equal(cancelled,true);assert.ok(chunks<=18)
})
