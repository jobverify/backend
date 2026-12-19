import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {run} from './script.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-positive-20261206.json.gz',import.meta.url))))
const BOARD='https://wellfound.com/company/swym/jobs',DETAIL='https://wellfound.com/jobs/5206335-founder-s-office-product'
const text=p=>Buffer.from(p.bodyBase64,'base64').toString()
const stateEdit=(html,fn)=>{const n=readNativeDocument(html).nodes(n=>n.attrs.id==='__NEXT_DATA__')[0],m=JSON.parse(n.raw);fn(m.props.pageProps.apolloState.data);return html.replace(n.raw,JSON.stringify(m).replace(/</g,'\\u003c'))}
const schemaEdit=(html,fn)=>{const n=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0],m=JSON.parse(n.raw);fn(m);return html.replace(n.raw,JSON.stringify(m).replace(/</g,'\\u003c'))}
async function replay(change){
 const calls=[],counts=new Map();let changes=0
 try{
  const jobs=await run({now:fixture.observedAt,requestIntervalMs:0,fetchImpl:async(url,init)=>{
   assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
   const n=counts.get(url)??0;counts.set(url,n+1)
   const p=fixture.responses.filter(p=>p.requestedUrl===url)[n];assert(p,'Captured declared URL only '+url)
   const original=text(p),body=change?.(original,url,n)??original;if(body!==original)changes++;calls.push(url)
   return Object.defineProperties(new Response(body,{status:p.status,headers:p.headers}),{url:{value:p.url},redirected:{value:false}})
  }})
  return{jobs,calls,audit:jobs.nativeCollectionEvidence}
 }finally{if(change)assert(changes,'mutation applied')}
}
test('current positive fixture retains all twelve original response hashes',()=>{assert.equal(fixture.responses.length,12);for(const p of fixture.responses){const b=Buffer.from(p.bodyBase64,'base64');assert.equal(b.length,p.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256)}})
test('current complete own board and full same-role detail return one explicitly India eligible Swym job',async()=>{const{jobs,calls,audit}=await replay();assert.equal(jobs.length,1);assert.equal(calls.length,12);const j=jobs[0];assert.equal(j.jobId,'5206335');assert.equal(j.company,'Swym');assert.equal(j.country,'India');assert.equal(j.title,'Founder’s Office - Product');assert.equal(j.sourceUrl,DETAIL);assert.equal(j.sourceDetailComplete,true);assert(j.description.includes('Round 6 - HR Call'));assert(j.description.length>9000);assert.equal(audit.configuredBoardCurrentJobs,1);assert.equal(audit.configuredBoardClosingQualified,true);assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.lifecycleCleanupAllowed,true);assert.equal(readInventoryEvidence(jobs).listingComplete,true)})
for(const[name,edit]of[
 ['foreign role employer',c=>{c['JobListing:5206335'].startup.__ref='Startup:7'}],
 ['unpublished role',c=>{c['JobListing:5206335'].public=false}],
 ['country removed',c=>{c['JobListing:5206335'].acceptedRemoteLocationNames=[]}],
 ['different country',c=>{c['JobListing:5206335'].acceptedRemoteLocationNames=['United States']}],
 ['contradictory remote policy',c=>{c['JobListingRemoteConfig:1892947'].kind='ONSITE'}],
 ['unknown additional page',c=>{const t=c['Startup:173721'];t[Object.keys(t).find(k=>k.startsWith('jobListingsConnection(')&&k.includes('after'))].totalPageCount=2}],
 ['inconsistent preview count',c=>{c['Startup:173721']['jobListingsConnection({"first":10})'].totalCount=2}],
 ['hidden premium jobs',c=>{c['Startup:173721'].hasPremiumJobs=true}],
 ['new unknown collection',c=>{c['Startup:173721'].externalJobs=[]}],
])test(name+' refuses positive extraction',async()=>{await assert.rejects(()=>replay((h,u)=>u===BOARD?stateEdit(h,edit):h),e=>e.failureKind==='parser_or_contract_error')})
for(const[name,edit]of[
 ['schema employer differs',m=>{m.hiringOrganization.name='Another Employer'}],
 ['schema native ID differs',m=>{m.identifier.value='999'}],
 ['schema country conflicts',m=>{m.applicantLocationRequirements.name='United States'}],
 ['schema job country missing',m=>{delete m.jobLocation[0].address.addressCountry}],
 ['schema description truncated',m=>{m.description='<p>See full description</p>'}],
 ['schema publication date changed',m=>{m.datePosted='2026-11-01T00:00:00Z'}],
])test(name+' refuses full-detail qualification',async()=>{await assert.rejects(()=>replay((h,u)=>u===DETAIL?schemaEdit(h,edit):h),e=>e.failureKind==='parser_or_contract_error')})
test('hidden rendered description cannot establish a full public role',async()=>{await assert.rejects(()=>replay((h,u)=>u===DETAIL?h.replace('id="job-description"','id="job-description" hidden'):h),e=>e.failureKind==='parser_or_contract_error')})
test('closing complete criteria change is held even when schema and SSR agree',async()=>{await assert.rejects(()=>replay((h,u,n)=>u===DETAIL&&n===1?h.replaceAll('Clarity is the job.','Clarity is the revised job.'):h),e=>e.failureKind==='parser_or_contract_error')})
test('returned full criteria use the scraper row jobDescription contract',async()=>{const{jobs}=await replay();assert.equal(typeof jobs[0].jobDescription,'string');assert.equal(jobs[0].jobDescription,jobs[0].description);assert.equal(jobs[0].sourceNativeCriteria.description,jobs[0].originalNativeJobPosting.description)})

test('the complete configured Swym inventory qualifies the registered source without submitting an application',async()=>{
 const{jobs,audit}=await replay(),e=readInventoryEvidence(jobs)
 assert.equal(e.reportedTotal,1);assert.equal(e.indiaFacetCount,1)
 assert.equal(jobs[0].sourceScopeComplete,true);assert.equal(jobs[0].sourceListingComplete,true)
 assert.equal(audit.publicInventoryComplete,true)
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
 assert.equal(audit.backendApplicationActivationVerified,false);assert.equal(audit.applicationsSubmitted,false)
 verifyCurrentRegisteredCompletion(jobs,'swym',fixture.observedAt,1)
})

for(const surface of ['https://www.getswym.com/','https://www.getswym.com/careers']){
 for(const declaration of ['<a href="/jobs/additional">Other openings</a>',
  '<iframe src="https://example.test/jobs"></iframe>',
  '<button onclick="window.open(\'https://example.test/jobs\')">View jobs</button>']){
  test('a new active corporate recruitment handoff prevents full Swym completion: '+surface+' '+declaration.slice(0,35),async()=>{
   await assert.rejects(()=>replay((html,url)=>url===surface?html+declaration:html),/additional.*recruitment|recruitment.*handoff/i)
  })
 }
}
