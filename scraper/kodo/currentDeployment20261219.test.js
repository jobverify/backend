import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {setImmediate as turn} from 'node:timers/promises'
import {createKodoScraper, run} from './currentNative.js'
import {run as publicRun} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog, createCatalogScraper} from '../../scraper-support/providers/index.js'

const hash=value=>createHash('sha256').update(value).digest('hex')
const compressed=readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))
assert.equal(hash(compressed),'d84df43f06a4a7f260cb0faa06e66089a11071e641e78609c177481b52fbc18f')
const fixture=JSON.parse(gunzipSync(compressed)),now=fixture.observedAt
const provider=getScraperCatalog().find(row=>row.source==='kodo')
globalThis.fetch=async()=>{throw Error('Uncaptured network forbidden during Kodo offline tests')}
const clock=async(t,operation)=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.parse(now)})
 const perf=t.mock.method(performance,'now',()=>Date.now())
 let done=false,value,failure,failed=false
 Promise.resolve().then(operation).then(result=>{done=true;value=result},error=>{done=true;failed=true;failure=error})
 try{for(let i=0;!done&&i<5000;i++){await turn();t.mock.timers.tick(25)}assert.ok(done,'Finite replay must settle');if(failed)throw failure;return value}
 finally{perf.mock.restore();t.mock.timers.reset()}
}
const replay=(mutate=(_url,entity)=>entity)=>{
 const calls=[],audits=[],uses=new Map()
 return{calls,audits,options:{now:()=>now,onAudit:audit=>{audits.push(audit)},fetchImpl:async(url,init)=>{
  const address=String(url),packet=fixture.packets.find(packet=>packet.url===address),occurrence=uses.get(address)??0
  uses.set(address,occurrence+1);assert.ok(packet,'Only genuine captured URLs: '+address);assert.ok(occurrence<2)
  assert.equal(init.method,'GET');assert.equal(init.body,undefined);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(hash(bytes),packet.sha256)
  calls.push({url:address,occurrence,independentClosingAcquisition:false})
  const entity=await mutate(address,{bytes,status:packet.status,url:packet.finalURL,redirected:packet.redirected,headers:packet.headers,occurrence})
  const response=new Response(entity.bytes,{status:entity.status,headers:entity.headers})
  Object.defineProperties(response,{url:{value:entity.url},redirected:{value:entity.redirected}});return response
 }}}
}
const caught=async operation=>{try{await operation()}catch(error){return error}assert.fail('Expected held result')}
const editJSON=(entity,edit)=>{const model=JSON.parse(entity.bytes);edit(model);return{...entity,bytes:Buffer.from(JSON.stringify(model))}}
const detailURL=id=>'https://api.pyjamahr.com/api/career/jobs/'+id+'/?company_uuid=FC3BF22FD8&is_careers_page=false'

test('all24 current discovery originals remain complete and no repeated fixture claims fresh closing',()=>{
 assert.equal(fixture.packets.length,24);assert.equal(fixture.synthetic,false);assert.equal(fixture.closingObserved,false);assert.equal(fixture.protocolRepeatIsNotFreshClosing,true)
 for(const packet of fixture.packets){assert.equal(packet.status,200);assert.equal(packet.bodyComplete,true);assert.equal(hash(Buffer.from(packet.bodyBase64,'base64')),packet.sha256)}
})
for(const[name,start]of [['factory',options=>createKodoScraper().run(options)],['public',publicRun],['registered',options=>createCatalogScraper(provider).run(options)]])test(name+' preserves two current native roles and independently holds expired/incomplete/country-unknown records',async t=>{
 const r=replay(),jobs=await clock(t,()=>start(r.options)),audit=r.audits[0]
 assert.deepEqual(jobs.map(job=>job.jobId),['432751','429015']);assert.equal(r.calls.length,48);assert.equal(r.audits.length,1)
 assert.equal(audit.observedRecordCount,17);assert.equal(audit.pairedNativeDetailCount,14);assert.equal(audit.pairedPublicRoleCount,2);assert.equal(audit.unhydratedNativeRecordCount,3)
 assert.equal(audit.exclusions.filter(row=>row.reason==='explicit-native-valid-through-expired').length,12)
 assert.equal(audit.observations.find(row=>row.id===432818).qualified,false)
 for(const id of [257395,150023]){const row=audit.observations.find(row=>row.id===id);assert.equal(row.qualified,false);assert.equal(row.opening.criteriaComplete,false);assert.equal(row.opening.expired,true);assert.ok(row.opening.qualificationIssue)}
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.postingDate,null);assert.equal(job.postedAt,null);assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceRenderedCriteriaComplete,false);assert.equal(job.sourceApplicationQualificationComplete,false);assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.deepEqual(job.sourceNativeSSR.props.pageProps.job,job.sourceNativeRecord)}
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
})

test('changed current corporate bytes fail before any listing read',async t=>{
 const r=replay((url,entity)=>url===fixture.packets[0].url?{...entity,bytes:Buffer.concat([entity.bytes,Buffer.from('<script>changed()</script>')])}:entity)
 const error=await caught(()=>clock(t,()=>run(r.options)));assert.match(error.message,/whole original/);assert.equal(r.calls.length,1)
})

test('one held detail never permits a valid role to inherit its criteria or bypass exact closing',async t=>{
 const r=replay((url,entity)=>url===detailURL(150023)&&entity.occurrence===1?editJSON(entity,job=>{job.description+=' changed held description'}):entity)
 const error=await caught(()=>clock(t,()=>run(r.options)));assert.match(error.message,/Closing complete/);assert.equal(r.audits.length,0)
})

for(const reason of [null,Object.freeze({opaque:'final-cleanup'})])test('final source timer disposal preserves exact caller cancellation '+String(reason),async t=>{
 const r=replay(),controller=new AbortController();let observed=false
 const error=await caught(()=>clock(t,()=>{
  const clear=globalThis.clearTimeout
  t.mock.method(globalThis,'clearTimeout',timer=>{clear(timer);if(observed)controller.abort(reason)})
  return run({...r.options,signal:controller.signal,maxDetails:1,onRecords(){observed=true}})
 }))
 assert.equal(error,reason);assert.equal(r.calls.length,20)
})

test('whole source monotonic deadline is checked after final timer disposal',async t=>{
 const r=replay();let observed=false,disposal=false
 const error=await caught(()=>clock(t,()=>{
  const clear=globalThis.clearTimeout
  t.mock.method(globalThis,'clearTimeout',timer=>{clear(timer);if(observed&&!disposal){disposal=true;t.mock.timers.tick(90001)}})
  return run({...r.options,maxDetails:1,onRecords(){observed=true}})
 }))
 assert.match(error.message,/deadline/);assert.equal(disposal,true);assert.equal(r.calls.length,20)
})

for(const[label,edit]of [
 ['new visibility markup',job=>{job.description+='<p hidden>Mandatory undisclosed requirement</p>'}],
 ['unknown structured criterion',job=>{job.education=[{unknown:'criterion'}]}],
 ['conflicting country',job=>{job.country='United States'}],
 ['future creation',job=>{job.created_at='2027-01-01T00:00:00.000000+05:30'}],
 ['unknown full DTO key',job=>{job.newMandatoryCriterion='unreviewed'}],
])test('record-local '+label+' retains original but never qualifies that role',async t=>{
 const r=replay((url,entity)=>url===detailURL(432751)?editJSON(entity,edit):entity)
 const jobs=await clock(t,()=>run(r.options)),row=r.audits[0].observations.find(row=>row.id===432751)
 assert.deepEqual(jobs.map(job=>job.jobId),['429015']);assert.equal(row.qualified,false);assert.equal(row.opening.criteriaComplete,false);assert.ok(row.opening.qualificationIssue)
 assert.deepEqual(row.opening.originalNativeDetail,row.closing.originalNativeDetail);assert.equal(r.calls.length,46)
})

test('unknown-country listing is accepted only as the exact reviewed held original',async t=>{
 const r=replay((url,entity)=>url===fixture.packets[6].url?editJSON(entity,page=>{page.results[0].country='US'}):entity)
 const error=await caught(()=>clock(t,()=>run(r.options)));assert.match(error.message,/listing country/);assert.equal(r.calls.length,7)
})

test('both expired current public roles cannot produce an authoritative empty result',async t=>{
 const r=replay((url,entity)=>[detailURL(432751),detailURL(429015)].includes(url)?editJSON(entity,job=>{job.valid_through='2026-12-18T00:00:00.000000+05:30'}):entity)
 const error=await caught(()=>clock(t,()=>run(r.options)));assert.match(error.message,/zero inventory remains unverified/)
 assert.equal(error.nativeCollectionEvidence.observedRecordCount,17);assert.equal(error.nativeCollectionEvidence.pairedPublicRoleCount,0);assert.equal(error.lifecycleCleanupAllowed,false);assert.equal(r.calls.length,44)
})

test('current registered maxJobs zero remains explicit suppression without any fallback request',async t=>{
 const r=replay();let fallback=0
 const jobs=await clock(t,()=>createCatalogScraper(provider).run({...r.options,maxJobs:0,softFailureRecovery:{fetchImpl(){fallback++}},emptyOnlyRecovery:{fetchImpl(){fallback++}}}))
 assert.equal(jobs.length,0);assert.equal(fallback,0);assert.equal(r.calls.length,44);assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})

test('unreviewed original current public carrier prevents all staged output',async t=>{
 const role=fixture.proposedDeployment.knownCompletePublicRoleEnvelopes[0].currentRoleURL
 const r=replay((url,entity)=>url===role?{...entity,bytes:Buffer.concat([entity.bytes,Buffer.from('<style>body{display:none}</style>')])}:entity)
 const error=await caught(()=>clock(t,()=>run(r.options)));assert.match(error.message,/original public role envelope/);assert.equal(r.audits.length,0)
})

test('current closing403 preserves opening observations and prevents additional reads',async t=>{
 const r=replay((url,entity)=>url===fixture.packets[0].url&&entity.occurrence===1?{...entity,status:403}:entity)
 const error=await caught(()=>clock(t,()=>run(r.options)));assert.equal(error.status,403);assert.equal(error.failureKind,'blocked_or_access_denied')
 assert.equal(error.nativeCollectionEvidence.observations.length,17);assert.equal(r.calls.length,25);assert.equal(r.audits.length,0)
})
