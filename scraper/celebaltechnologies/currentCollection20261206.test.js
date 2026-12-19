import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261206/current-native.json.gz',import.meta.url))))
const careers='https://celebaltech.com/careers',office='https://celebaltech.com/about-us/office-locations'
const api='https://celebal-connect-backend-prod-c2d0ghayhbgjhkc6.centralindia-01.azurewebsites.net/api/jobOpenings/'
const listClient='https://celebaltech.com/_next/static/chunks/pages/careers-2c8902cbb0f9d109.js'
const detailClient='https://celebaltech.com/_next/static/chunks/pages/careers/%5Bid%5D-a6c404962d4ee6ed.js'
const packet=url=>{const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'Only captured public URLs: '+url);return p}
const body=url=>{const p=packet(url),bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256);return bytes.toString('utf8')}
const raw=JSON.parse(body(api+'getAllJobs')).data,live=raw.filter(r=>r.status==='live')
function replay(edit=text=>text){
 const calls=[],seen=new Map()
 return{calls,options:{now:()=>fixture.capturedAt,fetchText:async url=>{
  calls.push(url);const count=(seen.get(url)??0)+1;seen.set(url,count)
  return edit(body(url),url,count)
 }}}
}
const changeRow=(text,url,change)=>{
 if(!url.startsWith(api))return text
 const value=JSON.parse(text)
 for(const row of Array.isArray(value.data)?value.data:[value.data])if(row.id==='senior-data-scientist')change(row)
 return JSON.stringify(value)
}
test('current public collection reconciles all 42 records and every one of 21 live India-inclusive roles',async()=>{
 const io=replay(),jobs=await run(io.options),evidence=readInventoryEvidence(jobs),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,21);assert.deepEqual(jobs.map(j=>j.jobId),live.map(r=>r.id))
 assert.equal(audit.rawNativeRecords,42);assert.equal(audit.candidateRoles,21)
 assert.equal(audit.observations.length,42);assert.equal(audit.sourceScopeComplete,true)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.listingComplete,true);assert.equal(evidence.indiaFacetCount,21)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.calls.at(-1),api+'getAllJobs')
 for(const job of jobs){
  const native=live.find(r=>r.id===job.jobId)
  assert.deepEqual(job.sourceNativeRecord,native)
  assert.equal(job.sourceNativeLocation,native.location);assert.equal(job.location,native.location)
  assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceScopeComplete,true)
  assert.ok(io.calls.includes(careers+'/'+job.jobId));assert.ok(io.calls.includes(api+'getJob/'+job.jobId))
  assert.equal(job.postingDate,native.createdAt);assert.equal(job.requisitionId,null)
 }
 assert.equal(jobs[0].sourceNativeRecord.overview,raw[0].overview)
 assert.match(jobs[0].jobDescription,/Azure Machine Learning Pipelines/)
 for(const id of ['data-scientist-fresher','data-engineer-fresher']){
  const j=jobs.find(j=>j.jobId===id)
  assert.equal(j.location,'Houston | Calgary | Jaipur| Bogotá')
  assert.equal(j.sourceCountryEvidence.includesIndia,true);assert.equal(j.sourceCountryEvidence.nativeCountry,null)
  assert.equal(j.sourceCountryEvidence.multipleCountries,true)
 }
 const all=jobs.find(j=>j.jobId==='databricks-solutions-architect')
 assert.equal(all.sourceCountryEvidence.method,'all-current-employer-offices-include-India')
 assert.equal(all.sourceCountryEvidence.multipleCountries,true)
})
test('current default HTTP path is read-only, bounded, and matches the captured text path',async()=>{
 const io=replay(),expected=await run(io.options),calls=[]
 const jobs=await run({now:()=>fixture.capturedAt,requestIntervalMs:0,fetchImpl:async(url,options)=>{
  calls.push(url);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'manual')
  assert.equal(options.body,undefined);const p=packet(url)
  const response=new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers})
  Object.defineProperty(response,'url',{value:p.responseURL});return response
 }})
 assert.deepEqual(jobs,expected);assert.deepEqual(calls,io.calls)
})
test('registered current collector derives completion from native evidence without a stale provider hold',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date(fixture.capturedAt)})
 const provider=getScraperCatalog().find(p=>p.source==='celebaltechnologies'),io=replay()
 assert.equal(provider.sourceScopeComplete,undefined);assert.equal(provider.lifecycleCleanupAllowed,undefined)
 const jobs=await createCatalogScraper(provider).run(io.options),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(jobs.length,21);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true)
 assert.equal(jobs.nativeCollectionEvidence?.sourceScopeComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.rawNativeRecords,42)
 assert.equal(jobs.nativeCollectionEvidence.observations.length,42)
 assert.equal(jobs.nativeCollectionEvidence.finalInventoryReadAfterDetails,true)
})
test('current native detail access denial retains the HTTP failure and does not retry',async()=>{
 const calls=[]
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async(url,options)=>{
  calls.push(url);assert.equal(options.method,'GET')
  const p=packet(url),denied=url===api+'getJob/senior-data-scientist'
  return Object.defineProperty(new Response(denied?'Forbidden':Buffer.from(p.bodyBase64,'base64'),{status:denied?403:200,headers:p.headers}),'url',{value:p.responseURL})
 }}),error=>{assert.equal(error.status??error.httpStatus,403);assert.equal(error.abortRetries,true);return true})
 assert.equal(calls.filter(url=>url===api+'getJob/senior-data-scientist').length,1)
 assert.equal(calls.at(-1),api+'getJob/senior-data-scientist')
})
test('current native detail preserves the original caller cancellation reason',async()=>{
 const reason=Object.freeze({cancel:'test current detail read'}),io=replay((text,url)=>{if(url===api+'getJob/senior-data-scientist')throw reason;return text})
 await assert.rejects(run(io.options),error=>error===reason)
})
test('native optional slugs never replace the declared id-based role URL',async()=>{
 const io=replay((text,url)=>changeRow(text,url,row=>{row.slug='editorial-alias'})),jobs=await run(io.options)
 assert.equal(jobs.length,21);assert.equal(jobs[0].link,careers+'/senior-data-scientist')
 assert.equal(jobs[0].sourceNativeRecord.slug,'editorial-alias')
 assert.equal(io.calls.some(url=>url.endsWith('/editorial-alias')),false)
})
for(const client of [listClient,detailClient])test('current collection rejects changed full client bytes '+client.split('/').at(-1),async()=>{
 const io=replay((text,url)=>url===client?text+';unreviewedOverride()':text)
 await assert.rejects(run(io.options),/client program/)
})
for(const [label,edit]of[
 ['duplicate list',text=>text.replace('</head>','<script src="'+listClient+'"></script></head>')],
 ['data-only list',text=>text.replace('src="/_next/static/chunks/pages/careers-2c8902cbb0f9d109.js"','type="application/json" src="/_next/static/chunks/pages/careers-2c8902cbb0f9d109.js"')],
 ['new inline override',text=>text.replace('</head>','<script>overrideJobs()</script></head>')],
 ['foreign base',text=>text.replace('</head>','<base href="https://foreign.example/"></head>')],
])test('current collection rejects '+label,async()=>{
 const io=replay((text,url)=>url===careers?edit(text):text)
 await assert.rejects(run(io.options),/publisher|declaration|base/)
})
test('every live detail is reconciled with the exact opening row',async()=>{
 const io=replay((text,url)=>url===api+'getJob/senior-data-scientist'?changeRow(text,url,row=>{row.title='Different job'}):text)
 await assert.rejects(run(io.options),/detail.*mismatch/)
})
test('a final inventory change after closing clients and offices invalidates earlier roles',async()=>{
 const io=replay((text,url,count)=>url===api+'getAllJobs'&&count>1?changeRow(text,url,row=>{row.description+=' New requirement.'}):text)
 await assert.rejects(run(io.options),/closing.*inventory|final.*inventory/)
 assert.equal(io.calls.at(-1),api+'getAllJobs')
 assert.equal(io.calls.filter(url=>url===office).length,2)
})
test('a closing office-country change invalidates derived India workplace evidence',async()=>{
 const io=replay((text,url,count)=>url===office&&count===2?text.replace('Ahmedabad, Gujarat - 380009','Ahmedabad, Gujarat - 380010'):text)
 await assert.rejects(run(io.options),/closing.*office/)
})
test('unknown native workplace is retained as a hold, without declaring complete inventory',async()=>{
 const io=replay((text,url)=>changeRow(text,url,row=>{row.location='Remote - undisclosed'})),jobs=await run(io.options)
 assert.equal(jobs.length,20);assert.equal(jobs.some(j=>j.jobId==='senior-data-scientist'),false)
 assert.deepEqual(jobs.nativeCollectionEvidence.unknownCountry.map(r=>r.jobId),['senior-data-scientist'])
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.observations.length,42)
})
test('an unknown native country field requires review instead of being ignored',async()=>{
 const io=replay((text,url)=>changeRow(text,url,row=>{row.country='United States'}))
 await assert.rejects(run(io.options),/native field/)
})
test('current overview metadata is retained but must keep its observed scalar type',async()=>{
 const io=replay((text,url)=>changeRow(text,url,row=>{row.overview={country:'Elsewhere'}}))
 await assert.rejects(run(io.options),/overview|native field/)
})
for(const [label,change]of[
 ['future publication',row=>{row.createdAt='2099-01-01T00:00:00.000Z'}],
 ['impossible publication',row=>{row.createdAt='2026-02-30T00:00:00.000Z'}],
 ['expired live role',row=>{row.jobDetails.closingDate='01-12-2026'}],
 ['missing full criteria',row=>{row.responsibilities=[]}],
])test('current collection holds '+label+' and preserves the raw observation',async()=>{
 const io=replay((text,url)=>changeRow(text,url,change)),jobs=await run(io.options)
 assert.equal(jobs.length,20);assert.equal(jobs.some(j=>j.jobId==='senior-data-scientist'),false)
 assert.equal(jobs.nativeCollectionEvidence.observations.length,42)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('explicit samples never authorize complete source scope or cleanup',async()=>{
 const io=replay(),jobs=await run({...io.options,maxJobs:2})
 assert.equal(jobs.length,2);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.requestedSample,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('registered samples preserve the full native audit alongside the bounded observation summary',async()=>{
 const provider=getScraperCatalog().find(p=>p.source==='celebaltechnologies'),io=replay()
 const jobs=await createCatalogScraper(provider).run({...io.options,maxJobs:2}),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,2);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.rawNativeRecords,42)
 assert.equal(audit.observedRecordCount,42);assert.equal(audit.observedVacancyCount,42)
 assert.equal(audit.candidateRoles,21);assert.equal(audit.observations.length,42);assert.equal(audit.requestedSample,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a genuine empty native API is distinct from a missing or malformed inventory',async()=>{
 const io=replay((text,url)=>url===api+'getAllJobs'?JSON.stringify({data:[]}):text),jobs=await run(io.options)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(io.calls.some(url=>url.startsWith(api+'getJob/')),false)
})
for(const malformed of [{}, {data:[],nextPage:'unreviewed'}, {data:null}])test('missing or paginated inventory never becomes verified empty '+JSON.stringify(malformed),async()=>{
 const io=replay((text,url)=>url===api+'getAllJobs'?JSON.stringify(malformed):text)
 await assert.rejects(run(io.options),/inventory.*envelope|inventory.*pagination/)
})
