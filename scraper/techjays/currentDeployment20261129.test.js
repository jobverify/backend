import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {run,CAREERS_URL} from './script.js'
import {readCurrentNativeJobs,readCurrentNativeRole} from './currentPublication.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-20261129.json.gz',import.meta.url))))
const prior=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-20261121.json.gz',import.meta.url))))
const home='https://www.techjays.com/',slug='director-of-engineering-ai-31',token='-_XqzlxISa-lBr5iUvOFOg'
const role=fixture.pages[2],model=fixture.fullNativeModels[0],css=fixture.assets.find(page=>page.requestedUrl.endsWith('/1uepfrur5ljpv.css'))
const sha=body=>createHash('sha256').update(body).digest('hex')
const transport=(edit=(_page,_index)=>{})=>{
 const calls=[],counts=new Map()
 return{calls,fetchPage:async url=>{
  calls.push(url);const index=counts.get(url)??0;counts.set(url,index+1)
  const original=[...fixture.pages,...fixture.assets].find(page=>page.requestedUrl===url)
  assert.ok(original,'Only independently captured current declared public GET '+url)
  const page=structuredClone(original);edit(page,index);return page
 }}
}
const changeSchema=change=>{
 let changed=0
 const html=role.html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,(all,start,body,end)=>{
  const value=JSON.parse(body);if(value['@type']!=='JobPosting')return all
  change(value);changed++;return start+JSON.stringify(value)+end
 })
 assert.equal(changed,1);assert.notEqual(html,role.html);return{...role,html}
}
const changeModel=change=>{
 const before=JSON.stringify(fixture.rawNativeModels),after=structuredClone(fixture.rawNativeModels);change(after[0]);assert.notEqual(JSON.stringify(after),before)
 let changed=0
 const html=fixture.pages[1].html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/g,(all,start,source,end)=>{
  if(!source.includes('self.__next_f'))return all
  const ast=parse(source,{ecmaVersion:'latest'});let next=source
  for(const statement of [...ast.body].reverse()){
   const call=statement.expression,argument=call?.arguments?.[0]
   if(!argument)continue
   const value=JSON.parse(source.slice(argument.start,argument.end))
   if(value[0]!==1||!value[1].includes(before))continue
   assert.equal(value[1].split(before).length,2);value[1]=value[1].replace(before,JSON.stringify(after));changed++
   next=next.slice(0,argument.start)+JSON.stringify(value)+next.slice(argument.end)
  }
  return start+next+end
 })
 assert.equal(changed,1);return html
}

test('current fixture retains three genuine documents and18 current directly declared original assets without invented closing reads',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.nativeJavaScriptExecuted,false);assert.equal(fixture.separatelyCapturedClosingDocuments,false)
 assert.equal(fixture.pages.length,3);assert.equal(fixture.assets.length,18)
 for(const page of [...fixture.pages,...fixture.assets]){assert.equal(page.status,200);assert.equal(page.url,page.requestedUrl);assert.equal(page.originalUnmodified,true);assert.equal(Buffer.byteLength(page.html),page.bytes);assert.equal(sha(page.html),page.sha256);assert.equal(sha(Buffer.from(page.rawHeadersBase64,'base64')),page.rawHeaderSHA256)}
 assert.equal(fixture.identityMigrationEvidence.allNativeFieldsEqualAfterExactPublicTokenSlugSplit,true)
})

test('registered current default preserves opaque public identity and one complete unknown-country observation after all24 current reads',async t=>{
 const calls=[];t.mock.method(console,'warn',()=>{})
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls.push(String(url));assert.equal(init.method??'GET','GET');assert.equal(init.redirect,'manual')
  const page=[...fixture.pages,...fixture.assets].find(page=>page.requestedUrl===String(url));assert.ok(page,'No unreviewed or alternate recovery '+url)
  return{status:page.status,url:page.url,headers:new Headers(page.headers),text:async()=>page.html}
 })
 await assert.rejects(createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='techjays')).run(),error=>{
  assert.equal(error.code,'incomplete_location_scope');assert.equal(error.softFailureRecruitmentRecovery,undefined)
  const record=error.diagnostic.unknownJobs[0],evidence=error.nativeCollectionEvidence
  assert.equal(error.diagnostic.unknownJobs.length,1);assert.equal(record.jobId,token);assert.equal(record.requisitionId,'31');assert.equal(record.sourceUrl,CAREERS_URL+'/'+slug)
  assert.equal(record.applyUrl,'https://hireflow.techjays.com/apply/'+token);assert.equal(record.country,null);assert.equal(record.city,null)
  assert.equal(record.postingDate,'2026-11-19');assert.equal(record.jobDescription.length,4159);assert.match(record.jobDescription,/14\+ years in software engineering/)
  assert.equal(evidence.profile,'techjays-reviewed-publication-20261129');assert.equal(evidence.boardInventoryComplete,true);assert.equal(evidence.completeInventory,false);assert.equal(evidence.sourceScopeComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false)
  return true
 })
 assert.equal(calls.length,24);assert.equal(calls.filter(url=>url===role.url).length,2);assert.equal(calls.some(url=>url.startsWith('https://hireflow.techjays.com/')),false)
})

test('current whole native model preserves exact numericID publicToken canonical-slug and complete criteria split',()=>{
 const jobs=readCurrentNativeJobs(fixture.pages[1].html,fixture.reviewedProfile)
 assert.equal(jobs.length,1);assert.equal(jobs[0].id,31);assert.equal(jobs[0].slug,slug);assert.equal(jobs[0].publicToken,token);assert.equal(jobs[0].department,null);assert.equal(jobs[0].location,null)
 assert.equal(sha(jobs[0].description),sha(model.description))
})

test('independent current role keeps stable public jobID and unknown geography across the canonical URL migration',()=>{
 const record=readCurrentNativeRole(role,model)
 assert.equal(record.jobId,token);assert.equal(record.requisitionId,'31');assert.equal(record.sourceUrl,role.url);assert.equal(record.country,null);assert.equal(record.location,null)
})

test('independent current role rejects a disconnected opaque token even when numericID and visible criteria match',()=>{
 assert.throws(()=>readCurrentNativeRole(role,{...model,publicToken:'another-public-token-31'}),/native application identity/)
})

for(const [name,change,expected]of [
 ['numeric ID',job=>{job.id=32},/native identity tuple/],
 ['canonical slug',job=>{job.slug='another-role-31'},/native identity tuple/],
 ['public token',job=>{job.publicToken='another-public-token-31'},/native identity tuple/],
 ['foreign application',job=>{job.applyUrl='https://foreign.invalid/apply/'+token},/native application identity/],
 ['invented country',job=>{job.location={country:'IN'}},/unreviewed native country/],
 ['new eligibility carrier',job=>{job.applicantLocationRequirements='India'},/native job schema/],
])test('independent current literal native model rejects '+name,()=>{
 assert.throws(()=>readCurrentNativeJobs(changeModel(change),fixture.reviewedProfile),expected)
})

for(const [name,edit]of [
 ['current home with prior board',page=>{if(page.url===CAREERS_URL)Object.assign(page,structuredClone(prior.pages[1]))}],
 ['prior home with current board',page=>{if(page.url===home)Object.assign(page,structuredClone(prior.pages[0]))}],
])test('whole publication cohort cannot mix '+name,async()=>{
 const io=transport(edit);await assert.rejects(run({fetchPage:io.fetchPage,onDiagnostic:()=>assert.fail('No complete cohort')}),/unreviewed complete original document|publication cohort/);assert.equal(io.calls.length,2)
})

for(const [name,edit,expected]of [
 ['changed current CSS',page=>{page.html+='\n.careers-job-card{display:none}'},/declared stylesheet\/client/],
 ['terminal asset403',page=>{page.status=403},/declared stylesheet\/client HTTP 403/],
 ['foreign asset finalURL',page=>{page.url='https://foreign.invalid/style.css'},/declared stylesheet\/client/],
])test('current deployment rejects '+name+' before closing or empty success',async()=>{
 let changed=0;const io=transport(page=>{if(page.requestedUrl===css.requestedUrl){edit(page);changed++}})
 await assert.rejects(run({fetchPage:io.fetchPage,onDiagnostic:()=>assert.fail('No complete inventory')}),expected)
 assert.equal(changed,1);assert.equal(io.calls.filter(url=>url===home).length,1)
})

test('current CSP change is held before a native role or client read',async()=>{
 const io=transport(page=>{if(page.url===home)page.headers['content-security-policy']="default-src 'none'"})
 await assert.rejects(run({fetchPage:io.fetchPage,onDiagnostic:()=>{}}),/response CSP changed/);assert.equal(io.calls.length,2)
})

test('current closing complete role drift retains observation and blocks board completeness',async()=>{
 let changed=0;const io=transport((page,index)=>{if(page.url===role.url&&index===1){page.html=page.html.replace('14+ years in software engineering','15+ years in software engineering');changed++}})
 await assert.rejects(run({fetchPage:io.fetchPage,onDiagnostic:()=>assert.fail('No closing certification')}),error=>{
  assert.match(error.message,/unreviewed complete original document/);assert.equal(error.nativeCollectionEvidence.records.length,1);assert.equal(error.nativeCollectionEvidence.boardInventoryComplete,false);assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false);return true
 });assert.equal(changed,1)
})

test('current role country contradictions cannot borrow unchanged employer or full criteria',()=>{
 assert.throws(()=>readCurrentNativeRole(changeSchema(schema=>{schema.jobLocation={address:{addressCountry:'IN'}}}),model),/unreviewed native role country/)
 const html=role.html.replace('<article','<span>Coimbatore, India</span><article')
 assert.equal(readCurrentNativeRole({...role,html},model).country,null)
})
