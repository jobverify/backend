import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {qualifyZoopReadProducer,validateZoopCurrentSnapshot,projectZoopNativeCards} from './currentNative20261129.js'
import {run} from './script.js'
import {getScraperCatalog} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-native-20261129.json.gz',import.meta.url))))
const original=new Map(fixture.packets.map(packet=>[packet.url,{...packet,body:Buffer.from(packet.bodyBase64,'base64').toString('utf8')}]))
const profile=fixture.profile,api=JSON.parse(original.get(profile.apiURL).body),program=original.get(profile.careerProgramURL).body
const current=()=>({career:structuredClone(original.get(profile.careerURL)),programs:profile.programs.map(spec=>structuredClone(original.get(spec.url)))})
const digest=body=>createHash('sha256').update(body).digest('hex')
const provider=getScraperCatalog().find(value=>value.source==='zoopplusindia')
const changed=(body,from,to)=>{assert.ok(body.includes(from));return body.replace(from,to)}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked HTTP in ZoopPlus boundary test')}))
const replay=mutate=>{
 const calls=[],counts=new Map()
 return {calls,options:{now:()=>fixture.capturedAt,fetchImpl:async(url,init)=>{
  calls.push({url,method:init.method});const packet=structuredClone(original.get(url));assert.ok(packet,url)
  const count=counts.get(url)??0;counts.set(url,count+1);mutate?.(packet,url,count,init)
  const response=new Response(packet.body,{status:packet.status,headers:packet.headers});Object.defineProperty(response,'url',{value:packet.finalUrl});return response
 }}}
}

test('complete native producer statically binds the current exported component to the original GET and all results',()=>{
 const proof=qualifyZoopReadProducer(program)
 assert.equal(proof.apiURL,profile.apiURL);assert.equal(proof.method,'GET');assert.equal(proof.requestOptionsAbsent,true)
 assert.equal(proof.queryBoundToExportedCareersComponent,true);assert.equal(proof.paginationAdvertised,false)
 assert.equal(validateZoopCurrentSnapshot(current()).applicationQualified,false)
})

for(const [label,from,to] of [
 ['disconnected URL text','fetch("/api/job-positions")','load("/api/job-positions")'],
 ['unbound callback','queryFn:async','unusedQueryFn:async'],
 ['write options','fetch("/api/job-positions")','fetch("/api/job-positions",{method:"POST"})'],
 ['other producer','fetch("/api/job-positions")','fetch("/api/private-jobs")'],
 ['other results','return t.results.map(e=>e.data)','return t.results.map(e=>e.metadata)'],
 ['sliced results','return t.results.map(e=>e.data)','return t.results.slice(0,1).map(e=>e.data)'],
 ['other export','default:function(){return m}','default:function(){return other}'],
 ['paginated renderer','m.map((e,t)=>','m.slice(0,1).map((e,t)=>'],
])test('read qualification rejects '+label+' while retaining other native URL markers',()=>{
 assert.throws(()=>qualifyZoopReadProducer(changed(program,from,to)),error=>error.code==='ZOOPPLUS_CURRENT_CONTRACT')
})

for(const spec of profile.programs)test('whole current programme drift is rejected: '+new URL(spec.url).pathname,()=>{
 const snapshot=current(),packet=snapshot.programs.find(value=>value.url===spec.url)
 packet.body+='\n/* changed complete programme */';packet.sha256=digest(packet.body)
 assert.throws(()=>validateZoopCurrentSnapshot(snapshot),/programme bytes changed/)
})
for(const label of ['missing','duplicate','foreign','inert frame','BOM'])test('current graph rejects '+label,()=>{
 const snapshot=current()
 if(label==='missing')snapshot.programs.pop()
 if(label==='duplicate')snapshot.programs[0]=snapshot.programs[1]
 if(label==='foreign')snapshot.programs[0].url='https://unqualified.example/native.js'
 if(label==='inert frame'){snapshot.career.body='<template>'+snapshot.career.body+'</template>';snapshot.career.sha256=digest(snapshot.career.body)}
 if(label==='BOM')snapshot.programs[0].sha256=digest(Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(snapshot.programs[0].body)]))
 assert.throws(()=>validateZoopCurrentSnapshot(snapshot),error=>error.code==='ZOOPPLUS_CURRENT_CONTRACT')
})

for(const count of [0,1,7,23])test('native card projection handles '+count+' identities without a fixed snapshot total',()=>{
 const payload={results:Array.from({length:count},(_,index)=>({...structuredClone(api.results[index%api.results.length]),id:(index+1).toString(16).padStart(32,'0')}))}
 const jobs=projectZoopNativeCards(payload)
 assert.equal(jobs.length,count);assert.equal(new Set(jobs.map(job=>job.jobId)).size,count)
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.sourceCountryScopeUnresolved,false);assert.equal(job.postingDate,null);assert.equal(job.jobDescription,null);assert.equal(job.sourceDetailComplete,false)}
})

for(const [label,mutate] of [
 ['duplicate identity',value=>{value.results[1].id=value.results[0].id.toUpperCase()}],
 ['new continuation',value=>{value.nextPage=2}],
 ['native country metadata',value=>{value.results[0].data.country='India'}],
 ['foreign country metadata',value=>{value.results[0].country='United States'}],
 ['other model',value=>{value.results[0].modelId='00000000000000000000000000000000'}],
 ['unpublished role',value=>{value.results[0].published='draft'}],
 ['audience restrictions',value=>{value.results[0].query=['private-audience']}],
 ['variation',value=>{value.results[0].variations={variant:{data:{country:'India'}}}}],
 ['title disagreement',value=>{value.results[0].name='Other role'}],
])test('native projection rejects '+label+' without promoting a role',()=>{
 const payload=structuredClone(api);mutate(payload)
 assert.throws(()=>projectZoopNativeCards(payload),error=>error.code==='ZOOPPLUS_CURRENT_CONTRACT')
})

test('null audience metadata is a typed native contract hold',()=>{
 const payload=structuredClone(api);payload.results[0].query=null
 assert.throws(()=>projectZoopNativeCards(payload),error=>error.code==='ZOOPPLUS_CURRENT_CONTRACT')
})

test('all complete original DTO metadata stays separate from publication and country fields',()=>{
 const jobs=projectZoopNativeCards(api)
 for(const [index,job] of jobs.entries()){
  assert.deepEqual(job.nativeSourceRecord.nativeRecord,api.results[index]);assert.equal(job.nativeSourceRecord.CMSTimestampsUsedAsPostingDate,false)
  assert.equal(job.nativeSourceRecord.nativeAdvertisedApplicationURL,profile.advertisedApplicationURL);assert.equal(job.nativeSourceRecord.applicationQualified,false)
  assert.equal(job.nativeSourceRecord.nativeRecord.firstPublished>0,true);assert.equal(job.postingDate,null)
 }
 const assessed = assessSoftFailureAcquisition(provider,jobs)
 assert.equal(assessed.indiaJobs,jobs.length)
 assert.equal(assessed.eligibleJobs,0)
})

test('closing-only held card metadata changes invalidate the paired observation',()=>{
 const closing=structuredClone(api);closing.results[0].data.experience='New eligibility'
 assert.throws(()=>projectZoopNativeCards(api,{closing}),/changed during closing/)
})

for(const [label,status,headers] of [
 ['ordinary 403',403,{}],['ordinary 429',429,{}],['maintenance 503',503,{}],
 ['explicit 200 Cloudflare challenge',200,{'cf-mitigated':'challenge','server':'cloudflare'}],
 ['explicit 200 AWS challenge',200,{'x-amzn-waf-action':'challenge'}],
])test('native default transport preserves '+label+' as an HTTP hold before JSON or browser work',async()=>{
 const transport=replay(packet=>{packet.status=status;packet.headers={...packet.headers,...headers};packet.body='<html>unavailable</html>'})
 await assert.rejects(run(transport.options),error=>error.status===status&&error.softFailure===true&&error.failureKind===(status===503?'network_or_timeout':'blocked_or_access_denied'))
 assert.equal(transport.calls.length,1)
})

test('native redirect identity drift remains a hard contract failure',async()=>{
 const transport=replay(packet=>{packet.finalUrl='https://unqualified.example/career'})
 await assert.rejects(run(transport.options),error=>error.failureKind==='parser_or_contract_error'&&error.softFailure===false)
 assert.equal(transport.calls.length,1)
})

test('a late closing API change is read and rejected before any result or audit is released',async()=>{
 const audits=[],transport=replay((packet,url,count)=>{if(url===profile.apiURL&&count===1){const payload=JSON.parse(packet.body);payload.results[0].data.team='Changed closing team';packet.body=JSON.stringify(payload)}})
 await assert.rejects(run({...transport.options,onAudit:audit=>audits.push(audit)}),/changed during closing/)
 assert.equal(transport.calls.length,46);assert.equal(audits.length,0)
})

test('a native zero observation stays partial and cannot become an authoritative company zero',async()=>{
 const transport=replay((packet,url)=>{if(url===profile.apiURL)packet.body='{"results":[]}'}),jobs=await run(transport.options)
 assert.equal(jobs.length,0);assert.equal(transport.calls.length,46);assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,0)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 const assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.notEqual(assessment.zeroJobEvidence,'verified-empty');assert.equal(assessment.runnerOutcome.partial,true);assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),false);assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
