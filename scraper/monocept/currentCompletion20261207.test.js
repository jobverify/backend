import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {LIST_URL,CAREER_PAGE_URL,BOARD_URL,publicJobURL,sha256} from './nativeContract.js'

const programs=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-inputs/current-programs-20261207.json.gz',import.meta.url))))
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-inputs/current-completion-20261207.json.gz',import.meta.url))))
const byURL=new Map(programs.packets.map(p=>[p.requestedUrl,[p]]))
for(const p of fixture.packets){const group=byURL.get(p.requestedUrl);if(group)group.push(p);else byURL.set(p.requestedUrl,[p])}
const provider=getScraperCatalog().find(p=>p.source==='monocept'),id='623c5b06-410f-4ed3-b06b-b5579c01a152',pdf=fixture.packets.find(p=>p.requestedUrl.endsWith('.pdf'))
const webflow=fixture.packets.find(p=>p.requestedUrl.includes('/js/webflow.4a59'))
test.beforeEach(t=>t.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.capturedAt)+1000}))

async function replay(change=()=>{},options={}){
 const visits=new Map(),calls=[]
 const jobs=await createCatalogScraper(provider).run({...options,now:()=>fixture.capturedAt,requestIntervalMs:0,fetchImpl:async(input,init)=>{
  const url=String(input),visit=(visits.get(url)??0)+1;visits.set(url,visit);calls.push({url,method:init.method})
  let packet
  if(url.endsWith('/api/token/noauth'))packet={body:JSON.stringify({access_token:'synthetic-hermetic-public-session',token_type:'Bearer',expires_in:3600,ShouldRedirect:false}),status:200,headers:{'content-type':'application/json'},url}
  else{
   const group=byURL.get(url);assert.ok(group,'Unrecorded acquisition forbidden: '+url)
   const p=group[Math.min(visit-1,group.length-1)];packet={body:Buffer.from(p.bodyBase64,'base64'),status:p.status,headers:{...p.headers},url:p.responseUrl??p.url}
  }
  assert.equal(init.redirect,'manual');change(packet,url,visit,init)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{jobs,calls,visits,audit:jobs[0]?.nativeCollectionEvidence,evidence:readInventoryEvidence(jobs)}
}

test('Current Monocept completion fixture preserves all original entities and the complete two-page PDF',()=>{
 assert.equal(fixture.originalEntitiesUnmodified,true)
 for(const p of fixture.packets){const b=Buffer.from(p.bodyBase64,'base64');assert.equal(b.length,p.bytes);assert.equal(sha256(b),p.sha256);assert.equal(p.status,200)}
 assert.equal(fixture.pdfExtraction.numPages,2);assert.ok(fixture.pdfExtraction.pageTexts.every(t=>t.length>500))
})

test('Current Monocept configured public inventory includes all seven roles and complete role-owned PDF criteria',async()=>{
 const r=await replay();assert.equal(r.jobs.length,7,JSON.stringify(r.audit?.reasons));assert.equal(r.calls.length,113)
 assert.equal(r.evidence.listingComplete,true);assert.equal(r.evidence.reportedTotal,7)
 assert.equal(r.audit.configuredPublicInventoryComplete,true);assert.equal(r.audit.finalCensusAfterClosingDetails,true);assert.equal(r.audit.closingProgramsReconciled,true)
 assert.equal(r.visits.get(LIST_URL),3);assert.equal(r.visits.get(webflow.requestedUrl),2);assert.equal(r.visits.get(pdf.requestedUrl),2)
 assert.equal(r.audit.sourceScopeComplete,false);assert.equal(sourceLifecycleCleanupForbidden(r.jobs),true)
 const job=r.jobs.find(j=>j.id===id);assert.equal(job.location,'Mumbai / Delhi NCR');assert.equal(job.country,'India')
 assert.ok(job.jobDescription.includes('5+ years'));assert.ok(job.jobDescription.includes('Accidental insurance coverage'))
 assert.equal(job.nativeDescriptionDocument.text,fixture.pdfExtraction.text);assert.equal(job.nativeDescriptionDocument.bodySHA256,pdf.sha256)
 assert.equal(job.nativeDescriptionDocument.ocrUsed,false);assert.equal(job.nativeDescriptionDocument.localModelsUsed,false)
 assert.deepEqual(job.nativeLocationAddresses,['Gurgaon, Haryana, India'])
 assert.equal(job.nativeCountryEvidence.documentLocationLabel,'Mumbai / Delhi NCR')
 assert.ok(job.nativeDescriptionDocument.text.includes('New York'));assert.equal(job.country,'India')
})

test('Current Monocept a changed PDF cannot inherit completeness from its HTML description',async()=>{
 const r=await replay((p,url)=>{if(url===pdf.requestedUrl)p.body=Buffer.concat([p.body,Buffer.from('\nchanged')])})
 assert.equal(r.jobs.length,6);assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.some(s=>s.includes('description PDF entity changed')))
})

for(const badURL of ['https://example.com/description.pdf',pdf.requestedUrl.replace(id,'00000000-0000-0000-0000-000000000000'),pdf.requestedUrl+'?unreviewed=1'])test('Current Monocept rejects unowned or unreviewed document URL '+badURL,async()=>{
 const r=await replay((p,url)=>{if(url===publicJobURL(id)){const v=JSON.parse(p.body);v.JobDescriptionBlobUrl=badURL;p.body=JSON.stringify(v)}})
 assert.equal(r.jobs.length,6);assert.equal(r.evidence.listingComplete,false);assert.equal(r.calls.some(c=>c.url===badURL),false)
})

test('Current Monocept a new video carrier remains unresolved',async()=>{
 const r=await replay((p,url)=>{if(url===publicJobURL(id)){const v=JSON.parse(p.body);v.JobDescriptionVideoUrl='https://example.com/unread.mp4';p.body=JSON.stringify(v)}})
 assert.equal(r.evidence.listingComplete,false);assert.equal(r.jobs.length,6)
})

test('Current Monocept closing Webflow dependency drift is rejected before completion',async()=>{
 const url=fixture.packets.find(p=>p.requestedUrl.includes('webflow.achunk.')).requestedUrl
 await assert.rejects(replay((p,u,visit)=>{if(u===url&&visit===2)p.body=Buffer.concat([p.body,Buffer.from('\nchanged')])}),/corporate program.*entity hash changed/)
})

test('Current Monocept final census detects a late job change',async()=>{
 const r=await replay((p,url,visit)=>{if(url===LIST_URL&&visit===3){const v=JSON.parse(p.body);v.Result[0].JobTitle+=' changed';p.body=JSON.stringify(v)}})
 assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.includes('final-configured-native-inventory-changed'))
})

test('Current Monocept final corporate declaration changes remain held',async()=>{
 const r=await replay((p,url,visit)=>{if(url===CAREER_PAGE_URL&&visit===3)p.body=p.body.toString().replace('</body>','<a href="https://example.com/jobs">Other jobs</a></body>')})
 assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.includes('final-configured-employer-scope-changed'))
})

test('Current Monocept changed corporate script queries cannot borrow the reviewed entity URL',async()=>{
 const r=await replay((p,url)=>{if(url===CAREER_PAGE_URL)p.body=p.body.toString().replace(webflow.requestedUrl,webflow.requestedUrl+'?unreviewed=1')})
 assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.includes('additional-unreviewed-corporate-client'))
 assert.equal(r.calls.some(c=>c.url===webflow.requestedUrl+'?unreviewed=1'),false)
})

test('Current Monocept caller cap cannot qualify a complete inventory',async()=>{
 const r=await replay(undefined,{maxJobs:1});assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,false)
})

test('Current Monocept PDF acquisition omits credentials and preserves opaque cancellation',async()=>{
 const controller=new AbortController(),reason=Object.freeze({cancelled:'role PDF'})
 await assert.rejects(replay((_p,url,_visit,init)=>{if(url===pdf.requestedUrl){assert.equal(init.credentials,'omit');assert.equal(new Headers(init.headers).has('authorization'),false);controller.abort(reason)}},{signal:controller.signal}),error=>error===reason)
})

for(const status of [403,429])test('Current Monocept PDF HTTP '+status+' stops without retry or alternate document',async()=>{
 let reads=0
 await assert.rejects(replay((p,url)=>{if(url===pdf.requestedUrl){reads++;p.status=status;p.body='denied'}}),error=>error.status===status)
 assert.equal(reads,1)
})

test('Current Monocept hidden corporate delegation remains rejected',async()=>{
 await assert.rejects(replay((p,url)=>{if(url===CAREER_PAGE_URL)p.body=p.body.toString().replaceAll('href="'+BOARD_URL+'"','hidden href="'+BOARD_URL+'"')}),/visible official careers delegation/)
})
