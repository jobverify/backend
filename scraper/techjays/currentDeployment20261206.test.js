import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {run,HOMEPAGE_URL} from './script.js'
import {readCurrentNativeJobs,readCurrentNativeRole} from './currentPublication.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-20261206.json.gz',import.meta.url))))
const applicationFixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-applications-20261207.json.gz',import.meta.url))))
const profile=fixture.reviewedProfile,sha=value=>createHash('sha256').update(value).digest('hex')
const page=row=>({status:row.status,url:row.responseUrl,html:Buffer.from(row.bodyBase64,'base64').toString(),headers:{...row.headers}})
const pages=fixture.responses.slice(0,8).map(page),careers=pages[1]
const transport=(edit=()=>{})=>{
 const calls=[],counts=new Map()
 return{calls,fetchPage:async url=>{
  calls.push(url);const index=counts.get(url)??0;counts.set(url,index+1)
  const original=fixture.responses.filter(row=>row.requestedURL===url)[index]
   ||applicationFixture.responses.filter(row=>row.requestedUrl===url)[index]
  assert.ok(original,'Only separately captured declared public GET '+url+' occurrence '+index)
  const result=page({...original,responseUrl:original.responseUrl??original.url});edit(result,index);return result
 }}
}
const modelMutation=(index,change)=>{
 const before=JSON.stringify(fixture.rawNativeModels),after=structuredClone(fixture.rawNativeModels);change(after[index]);let changed=0
 const html=careers.html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/g,(all,start,source,end)=>{
  if(!source.includes('self.__next_f'))return all
  let next=source
  for(const statement of [...parse(source,{ecmaVersion:'latest'}).body].reverse()){
   const argument=statement.expression?.arguments?.[0];if(!argument)continue
   const packet=JSON.parse(source.slice(argument.start,argument.end))
   if(packet[0]!==1||!packet[1].includes(before))continue
   packet[1]=packet[1].replace(before,JSON.stringify(after));changed++
   next=next.slice(0,argument.start)+JSON.stringify(packet)+next.slice(argument.end)
  }
  return start+next+end
 })
 assert.equal(changed,1);return html
}
const schemaMutation=(role,change)=>{
 let changed=0
 const html=role.html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,(all,start,body,end)=>{
  const schema=JSON.parse(body);if(schema['@type']!=='JobPosting')return all
  change(schema);changed++;return start+JSON.stringify(schema)+end
 })
 assert.equal(changed,1);return{...role,html}
}

test('current originals retain eight independent closing documents and all twenty declared assets',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.nativeJavaScriptExecuted,false)
 assert.equal(fixture.separatelyCapturedClosingDocuments,true);assert.equal(fixture.responses.length,36)
 for(const row of fixture.responses){assert.equal(row.status,200);assert.equal(row.requestedURL,row.responseUrl);assert.equal(sha(Buffer.from(row.bodyBase64,'base64')),row.sha256)}
 for(const expected of profile.documents){const rows=fixture.responses.filter(r=>r.requestedURL===expected.url);assert.equal(rows.length,2);assert.ok(rows.every(r=>r.sha256===expected.sha256))}
})

test('current production reader publishes four explicit India roles and preserves the two incomplete native observations',async()=>{
 const io=transport(),diagnostics=[]
 const jobs=await run({fetchPage:io.fetchPage,onDiagnostic:value=>diagnostics.push(value)})
 assert.deepEqual(jobs.map(job=>job.requisitionId),['22','24','31','32']);assert.equal(io.calls.length,60)
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.city,'Coimbatore');assert.equal(job.remoteStatus,'Hybrid');assert.ok(job.jobDescription.length>500);assert.equal(job.postingDate,'2026-11-30');assert.equal(job.sourcePublicationClosingQualified,true);assert.equal(job.sourceListingComplete,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.equal(job.sourceCountryEvidence.rawCountry,'IN');assert.equal(job.sourceNativeApplication.activationVerified,true);assert.equal(job.sourceDetailComplete,true)}
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.profile,profile.profile);assert.equal(audit.records.length,6);assert.equal(audit.held.length,2)
 assert.equal(audit.boardInventoryComplete,true);assert.equal(audit.completeInventory,false);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.deepEqual(audit.held.map(item=>item.id),['33','34'])
 const unknown=diagnostics[0].unknownJobs;assert.equal(unknown.length,2)
 for(const job of unknown){assert.equal(job.country,null);assert.equal(job.location,null);assert.equal(job.jobDescription,'');assert.equal(job.sourceDescription,null);assert.equal(job.sourceDetailComplete,false)}
 assert.equal(io.calls.filter(url=>url.startsWith('https://hireflow.techjays.com/apply/')).length,12)
})

test('registered default transports the same current original cohort without alternate reads',async t=>{
 const io=transport();t.mock.method(console,'warn',()=>{})
 t.mock.method(globalThis,'fetch',async(url,init)=>{assert.equal(init.method??'GET','GET');assert.equal(init.redirect,'manual');const result=await io.fetchPage(String(url));return{status:result.status,url:result.url,headers:new Headers(result.headers),text:async()=>result.html}})
 const jobs=await createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='techjays')).run()
 assert.equal(jobs.length,4);assert.equal(io.calls.length,60)
})

test('current literal model retains exact location/department fields and explicitly empty descriptions',()=>{
 const models=readCurrentNativeJobs(careers.html,profile)
 assert.equal(models.length,6);assert.equal(models.filter(model=>model.description==='').length,2)
 assert.equal(models[0].location,'Coimbatore / Hybrid');assert.deepEqual(models[0].department,{name:'Business Development',slug:'business-development'})
 for(let index=0;index<models.length;index++){
  const record=readCurrentNativeRole(pages[index+2],models[index],profile)
  assert.equal(record.country,index<4?'India':null);assert.equal(Boolean(record.sourceDescription),index<4)
 }
})

for(const [name,index,change,expected]of[
 ['invented country carrier',0,job=>{job.location={country:'IN'}},/native country or department/],
 ['changed department',0,job=>{job.department.slug='another-department'},/native country or department/],
 ['missing advertised criteria',0,job=>{job.description=''},/native description/],
 ['invented criteria for empty role',4,job=>{job.description='$1f'},/native description/],
 ['extra eligibility field',0,job=>{job.applicantLocationRequirements='India'},/native job schema/],
])test('current model rejects '+name,()=>assert.throws(()=>readCurrentNativeJobs(modelMutation(index,change),profile),expected))

for(const [name,index,change]of[
 ['foreign role country',0,schema=>{schema.jobLocation.address.addressCountry='US'}],
 ['missing native country',0,schema=>{delete schema.jobLocation}],
 ['invented country for unknown role',4,schema=>{schema.jobLocation={address:{addressCountry:'IN'}}}],
 ['unreviewed applicant eligibility',0,schema=>{schema.applicantLocationRequirements={name:'India'}}],
])test('current role rejects '+name,()=>{
 const model=readCurrentNativeJobs(careers.html,profile)[index]
 assert.throws(()=>readCurrentNativeRole(schemaMutation(pages[index+2],change),model,profile),/native role country or workplace/)
})

test('native location requires the matching role header as well as schema',()=>{
 const model=readCurrentNativeJobs(careers.html,profile)[0],role=pages[2]
 assert.throws(()=>readCurrentNativeRole({...role,html:role.html.replace('>Coimbatore / Hybrid</span>','>Another location</span>')},model,profile),/rendered role location/)
})

test('dash-list criteria preserve every native list item while reconciling semantic HTML',()=>{
 const model=readCurrentNativeJobs(careers.html,profile)[0],role=pages[2]
 assert.ok(model.description.includes('\n- '))
 const result=readCurrentNativeRole(role,model,profile);assert.ok(result.sourceDescription.includes('<li>'))
 assert.throws(()=>readCurrentNativeRole({...role,html:role.html.replace(/<li>[^<]*<\/li>/,'')},model,profile),/native model, JSON-LD and rendered criteria|native criteria list/)
 assert.throws(()=>readCurrentNativeRole(schemaMutation(role,schema=>{schema.description=schema.description.replace('revenue','criteria changed')}),model,profile),/native model, JSON-LD and rendered criteria/)
})

test('inline emphasized criteria retain native punctuation without adding a word boundary',()=>{
 const model=readCurrentNativeJobs(careers.html,profile)[1],role=pages[3],record=readCurrentNativeRole(role,model,profile)
 assert.ok(record.jobDescription.includes('account governance: weekly'))
 assert.ok(record.jobDescription.includes('High organizational awareness: able'))
 const missing=role.html.replace('class="blog-content"','hidden class="blog-content"')
 assert.ok(missing!==role.html)
 assert.throws(()=>readCurrentNativeRole({...role,html:missing},model,profile),/complete active criteria/)
})

for(const [name,url,edit,expected]of[
 ['unreviewed current home',HOMEPAGE_URL,result=>{result.html+='changed'},/unreviewed complete original document/],
 ['changed declared CSS',profile.assets.find(asset=>asset.type==='style').url,result=>{result.html+='\n.careers-job-card{display:none}'},/declared stylesheet\/client/],
 ['denied declared asset',profile.assets[0].url,result=>{result.status=403},/declared stylesheet\/client HTTP 403/],
])test('current cohort rejects '+name+' without empty success',async()=>{
 const io=transport(result=>{if(result.url===url)edit(result)})
 await assert.rejects(run({fetchPage:io.fetchPage,onDiagnostic:()=>assert.fail('No complete cohort')}),expected)
})

test('independent closing role drift prevents publishing previously observed India roles',async()=>{
 const io=transport((result,index)=>{if(result.url===pages[2].url&&index===1)result.html+='changed closing criteria'})
 await assert.rejects(run({fetchPage:io.fetchPage,onDiagnostic:()=>assert.fail('No closing qualification')}),error=>{
  assert.match(error.message,/unreviewed complete original document/);assert.equal(error.nativeCollectionEvidence.records.length,6);assert.equal(error.nativeCollectionEvidence.boardInventoryComplete,false);return true
 })
})
