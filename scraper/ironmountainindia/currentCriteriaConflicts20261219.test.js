import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
globalThis.fetch=async()=>{throw Error('Iron Mountain criteria correction has no network')}
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js'),{assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs'),{captureCurrentOptions}=await import('./currentRead20261219.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url)))),packets=new Map(fixture.responses.map(p=>[p.url,p])),detailURL=fixture.responses[13].url,target='5A1F396977E146999645E805A0AEDFE2',provider=getScraperCatalog().find(p=>p.source==='ironmountainindia'),sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
async function acquire(append){let calls=0;const changed=[];const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,now:()=> '2026-12-19T08:35:00.000Z',fetchImpl:async(url,init)=>{calls++;assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');const p=packets.get(url);assert.ok(p);let bytes=Buffer.from(p.bodyBase64,'base64');if(url===detailURL&&append){const dto=JSON.parse(bytes);dto.html_description+=append;bytes=Buffer.from(JSON.stringify(dto));changed.push({dto,bodyBase64:bytes.toString('base64')})}return Object.defineProperties(new Response(bytes,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})}});return{jobs,calls,changed,assessment:assessSoftFailureAcquisition(provider,jobs)}}
let genuine
test('genuine six native roles and four eligible remain exact controls',async()=>{genuine=await acquire(null);assert.equal(genuine.jobs.length,6);assert.equal(genuine.assessment.eligibleJobs,4);assert.equal(genuine.calls,48)})
const conflicts=[
 ['closed-applications','Applications for this role are closed.','closed'],
 ['closed-applications-order','Applications are closed for this position.','closed'],
 ['closed-role-longer-open','This role is no longer open for applications.','closed'],
 ['sole-foreign-worksite','Work location: London, U.K. This position is based only in the United Kingdom and is not available in India.','worksite'],
 ['sole-foreign-worksite-without-exclusion','This position is based exclusively in the United Kingdom.','worksite'],
 ['India-worksite-excluded','This role is not available in India.','worksite'],
 ['foreign-eligibility','Eligibility requirement: applicants must currently reside in the United Kingdom. Applications from residents of India are not accepted.','eligibility'],
 ['India-applicants-excluded','Applicants residing in India are not eligible for this role.','eligibility'],
 ['sole-foreign-residence','Candidates must currently reside in the United Kingdom.','eligibility'],
]
for(const[name,paragraph,reason]of conflicts)test('hold only target for explicit '+name,async()=>{
 const result=await acquire('<p>'+paragraph+'</p>');assert.equal(result.jobs.length,5);assert.equal(result.assessment.eligibleJobs,3);assert.equal(result.calls,48);assert.deepEqual(result.jobs.map(j=>j.jobId),genuine.jobs.filter(j=>j.jobId!==target).map(j=>j.jobId))
 for(const job of result.jobs)assert.equal(sha(job),sha(genuine.jobs.find(j=>j.jobId===job.jobId)))
 const audit=result.jobs.nativeCollectionEvidence,observation=audit.observations.find(o=>o.id===target);assert.equal(audit.observations.length,14);assert.equal(audit.qualifiedRecordCount,5);assert.equal(audit.heldRecordCount,9);assert.equal(observation.qualified,false);assert.match(observation.reason,new RegExp(reason));assert.equal(result.changed.length,2)
 for(const[phase,index]of[['opening',0],['closing',1]])assert.equal(sha(audit[phase].details.find(d=>d.guid===target).nativeDetail),sha(result.changed[index].dto))
 assert.equal(sha(observation.sourceNativeDetail),sha(result.changed[0].dto));assert.equal(sha(observation.sourceNativeListingRecord),sha(genuine.jobs.find(j=>j.jobId===target).sourceNativeListingRecord));const raw=audit.rawPages.filter(r=>r.url===detailURL);assert.equal(raw.length,2);for(const[r,i]of raw.map((r,i)=>[r,i]))assert.equal(r.bodyBase64,result.changed[i].bodyBase64)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.lifecycleCleanupAllowed,false);assert.equal(result.assessment.cleanupOptions.replaceExisting,false)
})
for(const paragraph of[
 'This team supports customers in the United Kingdom, the United States and India.',
 'Experience working with clients in London, U.K. is preferred.',
 'Candidates residing in the United Kingdom may apply; applications from India are accepted.',
 'Applicants must have experience supporting United Kingdom customers.',
 'Applications for other roles are closed. Applications for this role remain open.',
 'Applications for this role are not closed.',
 'Applications for this role are closed to applicants who do not meet the qualifications.',
 'Applications for this role are closed to candidates outside India.',
 'This position can be based in the United Kingdom or India.',
 'Candidates must currently reside in the United Kingdom or India.',
 'Candidates must currently reside in India.',
 'Applicants residing in India are not excluded from consideration.',
 'This role is available in India and is not restricted to the United Kingdom.',
 'Candidates must currently reside in Japan Nagar, India.',
 'Candidates must currently reside in UK Nagar, India.',
])test('incidental/negated/India-permitting criteria remain qualified: '+paragraph,async()=>{const r=await acquire('<p>'+paragraph+'</p>');assert.equal(r.jobs.length,6);assert.equal(r.assessment.eligibleJobs,4);assert.ok(r.jobs.find(j=>j.jobId===target));assert.equal(r.jobs.nativeCollectionEvidence.sourceScopeComplete,false)})
for(const budget of['sourceTimeoutMs','sourceBudgetMs'])test(budget+' stops expired capture before later option getters',async t=>{let clock=0,later=0,calls=0;t.mock.method(performance,'now',()=>clock);await assert.rejects(createCatalogScraper(provider).run({get[budget](){clock=150;return 100},get now(){later++;throw Error('secondary option must not run')},fetchImpl(){calls++;throw Error('no transport')}}),e=>e.name==='TimeoutError');assert.equal(later,0);assert.equal(calls,0)})
for(const primary of[undefined,null])test('alias is effective for nullish primary '+String(primary),t=>{let clock=0,later=0;t.mock.method(performance,'now',()=>clock);assert.throws(()=>captureCurrentOptions({}, {sourceTimeoutMs:primary,get sourceBudgetMs(){clock=150;return 100},get now(){later++;throw Error('secondary')}}),e=>e.name==='TimeoutError');assert.equal(later,0)})
for(const reason of[null,0,false,Object.freeze({owner:'alias-caller'})])test('alias capture preserves exact caller reason '+String(reason),t=>{let clock=0,later=0;const caller=new AbortController();t.mock.method(performance,'now',()=>clock);assert.throws(()=>captureCurrentOptions({}, {signal:caller.signal,get sourceBudgetMs(){clock=150;caller.abort(reason);return 0},get now(){later++;return undefined}}),e=>e===reason);assert.equal(later,0)})
for(const primary of[200,500])test('explicit primary budget outranks smaller expired alias '+primary,t=>{let clock=0,later=0;t.mock.method(performance,'now',()=>clock);const context=captureCurrentOptions({}, {sourceTimeoutMs:primary,get sourceBudgetMs(){clock=150;return 100},get now(){later++;return 'not executed'}});assert.equal(later,1);assert.equal(context.options.sourceTimeoutMs,primary);assert.equal(context.options.sourceBudgetMs,100)})
for(const alias of[0,-1,120001,'100',NaN])test('invalid effective alias rejected before later option '+String(alias),t=>{let later=0;t.mock.method(performance,'now',()=>0);assert.throws(()=>captureCurrentOptions({}, {sourceBudgetMs:alias,get now(){later++;return undefined}}),/invalid reduced/);assert.equal(later,0)})
