import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {readCwsHome,readCwsContract,readCwsPage,readCwsRole} from './currentCws20261206.js'
import {readCurrentModels} from './currentModels20261120.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-cws-20261206.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(p=>p.source==='dxc')
const body=r=>Buffer.from(r.rawBodyBase64,'base64').toString(),search=fixture.responses.find(r=>r.url==='https://careers.dxc.com/job-search-results/'),api=fixture.responses.find(r=>r.url.includes('facet%5B%5D=compliment%3AIndia')),first=readCwsPage(body(api),{india:true}).queryResult[0]
async function replay(change,options={}){
 const queues=new Map(),calls=[];let harnessError
 for(const r of fixture.responses){if(!queues.has(r.url))queues.set(r.url,[]);queues.get(r.url).push(r)}
 const fetchImpl=async(url,init)=>{try{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const r=queues.get(String(url))?.shift();assert.ok(r,'Uncaptured request '+url)
  const response={...r,body:Buffer.from(r.rawBodyBase64,'base64').toString(),headers:{...r.headers}};change?.(response,calls)
  calls.push({url:String(url),status:response.status})
  return Object.defineProperties(new Response(response.body,{status:response.status,headers:response.headers}),{url:{value:response.finalUrl},redirected:{value:false}})
 }catch(error){harnessError=error;throw error}}
 const original=globalThis.fetch;globalThis.fetch=fetchImpl
 try{const jobs=await createCatalogScraper(provider).run({fetchImpl,now:()=>fixture.observedAt,requestIntervalMs:0,...options});if(harnessError)throw harnessError;return{jobs,calls,audit:jobs.nativeCollectionEvidence}}finally{globalThis.fetch=original}
}
test('DXC retained CWS fixtures are original current public responses',()=>{assert.equal(fixture.synthetic,false);for(const r of fixture.responses){const b=Buffer.from(r.rawBodyBase64,'base64');assert.equal(b.length,r.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256)}})
test('registered DXC reads current declared search and returns 208 unique India roles with full native criteria while holding five missing inventory identities',async()=>{
 const {jobs,calls,audit}=await replay();assert.equal(jobs.length,208);assert.equal(new Set(jobs.map(j=>j.jobId)).size,208)
 assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.jobDescription.length>2000&&j.sourceClosingReconciled))
 assert.equal(audit.companyGlobalTotal,1410);assert.equal(audit.companyIndiaTotal,213);assert.equal(audit.uniqueIndiaRecords,208);assert.equal(audit.duplicateIndiaRecords.length,5)
 assert.equal(calls.length,51);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 const assessed=assessSoftFailureAcquisition(provider,jobs);assert.equal(assessed.runnerOutcome.success,true);assert.equal(isCompleteScraperAttempt(assessed.runnerOutcome),false)
 assert.match(readInventoryEvidence(jobs).reason,/duplicate|213.*208/)
 assert.deepEqual(audit.duplicateIndiaRecords.map(r=>r.id).toSorted((a,b)=>a-b),[24054229,24144508,24144618,24145068,24145069])
})
test('current public API criteria match both independently captured own role models and JobPosting descriptions',()=>{
 const rows=fixture.responses.filter(r=>r.url.includes('facet%5B%5D=compliment%3AIndia')).flatMap(r=>readCwsPage(body(r),{india:true,offset:Number(new URL(r.url).searchParams.get('offset'))}).queryResult)
 for(const response of fixture.responses.filter(r=>r.url.startsWith('https://careers.dxc.com/job/'))){const page=readCurrentModels(body(response)),record=rows.find(r=>r.url===response.url);assert.equal(record.description,page.models.current_job.description);assert.equal(record.description,page.schemas[0].description);assert.equal(readCwsRole(record,fixture.observedAt).sourceDetailComplete,true)}
})
for(const[key,value]of[['company_name','Other Employer'],['scout_orgid',2493],['ats_portalid','Other-External'],['primary_country','US'],['compliment','United States'],['hidden','true'],['publish_to_cws','false'],['is_posted','false'],['entity_status','Closed'],['is_internal','InternalJobs'],['isTest',true],['close_date','2020-01-01'],['open_date','2099-01-01'],['clientid','123'],['seo_url','https://other.wd1.myworkdayjobs.com/DXCJobs/job/x/y_51595229/apply']])test('current API role rejects contradictory '+key,()=>assert.throws(()=>readCwsRole({...structuredClone(first),[key]:value},fixture.observedAt)))
for(const text of['<p>This role is closed.</p>','<p>Employer: Other Employer</p>','<p>Country: United States</p>','<p>Application Deadline: 2020-01-01</p>'])test('current API role preserves authored constraint '+text,()=>assert.throws(()=>readCwsRole({...structuredClone(first),description:first.description+text},fixture.observedAt)))
test('native API body accepts only the declared JSONP callback without execution',()=>{assert.throws(()=>readCwsPage(body(api).replace('CWS.jobs.jobCallback','Other.callback')));assert.throws(()=>readCwsPage(body(api)+';globalThis.exfiltrate()'))})
test('missing or boilerplate-only criteria remains partial',()=>{for(const description of['<p>Coming soon</p>','<p>Job Description:</p><p>At DXC Technology, we believe in opportunity.</p>'])assert.equal(readCwsRole({...structuredClone(first),description},fixture.observedAt).sourceDetailComplete,false)})
test('current employer account and actual India facet cannot be replaced',()=>{
 assert.throws(()=>readCwsContract(body(search).replaceAll('2492','2493')))
 assert.throws(()=>readCwsContract(body(search).replaceAll('value="India"','value="Canada"')))
 assert.throws(()=>readCwsHome(body(fixture.responses[0]).replaceAll('/job-search-results/','/candidate-intake/')))
})
test('unreviewed loaded query code stops before requesting its API',async()=>{let apiCalls=0;await assert.rejects(replay(r=>{if(r.url.includes('/cws.jobs.js?'))r.body+='\n/* changed */';if(r.url.includes('m-cloud.io'))apiCalls++}),/query client changed/);assert.equal(apiCalls,0)})
test('HTTP429 at the declared public API stops without retries or alternate routes',async()=>{let count=0;await assert.rejects(replay(r=>{if(r.url.includes('m-cloud.io')){count++;r.status=429;r.headers['cf-mitigated']='challenge';r.body='Blocked'}}),e=>e.httpStatus===429);assert.equal(count,1)})
test('changed closing criteria hold the affected record without discarding other qualified unique jobs',async()=>{
 let pages=0;const {jobs,audit}=await replay(r=>{if(r.url===api.url&&++pages===2){const m=readCwsPage(r.body,{india:true});m.queryResult[0].company_name='Other Employer';r.body='CWS.jobs.jobCallback('+JSON.stringify(m)+');'}})
 assert.equal(jobs.length,207);assert.equal(audit.heldNativeRoles.length,1);assert.ok(!jobs.some(j=>j.nativePublicJobId===String(first.id)));assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('caller cap and zero cap cannot create a complete inventory',async()=>{const limited=await replay(null,{maxJobs:1}),zero=await replay(null,{maxJobs:0});assert.equal(limited.jobs.length,1);assert.equal(readInventoryEvidence(limited.jobs).listingComplete,false);assert.equal(zero.calls.length,0);assert.equal(readInventoryEvidence(zero.jobs).listingComplete,false)})
test('a zero India facet contradicted by an actual global India record cannot verify empty inventory',()=>{
 const global=fixture.responses.find(r=>r.url.includes('m-cloud.io')&&!r.url.includes('compliment%3AIndia')),model=readCwsPage(body(global));model.totalHits-=model.indiaCount;model.aggregations.compliment.buckets=model.aggregations.compliment.buckets.filter(b=>b.key!=='India');model.queryResult[0]=structuredClone(first)
 assert.throws(()=>readCwsPage('CWS.jobs.jobCallback('+JSON.stringify(model)+');'),/facet|country/i)
})
test('registered path accepts a consistent complete global inventory with zero India roles',async()=>{
 // Counterfactual response variant, not evidence of the current 213-role inventory.
 const global=fixture.responses.find(r=>r.url.includes('m-cloud.io')&&!r.url.includes('compliment%3AIndia')),base=readCwsPage(body(global)),nonIndia=base.queryResult.filter(r=>r.compliment!=='India');assert.ok(nonIndia.length)
 const {jobs,calls}=await replay(r=>{if(!r.url.includes('m-cloud.io'))return;const m=readCwsPage(r.body,{india:r.url.includes('compliment%3AIndia')}),rows=r.url.includes('compliment%3AIndia')?[]:nonIndia;m.queryResult=rows;m.totalHits=rows.length;m.aggregations.compliment={doc_count_error_upper_bound:0,sum_other_doc_count:0,buckets:[...new Set(rows.map(v=>v.compliment))].map(key=>({key,doc_count:rows.filter(v=>v.compliment===key).length}))};r.body='CWS.jobs.jobCallback('+JSON.stringify(m)+');'})
 assert.equal(jobs.length,0);assert.equal(calls.length,9);assert.equal(readInventoryEvidence(jobs).status,'verified-empty');assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0);assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider,jobs).runnerOutcome),true)
})
