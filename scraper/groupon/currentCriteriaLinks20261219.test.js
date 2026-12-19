import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {detail, API} from './nativeModels.js'
import {run} from './script.js'
import {sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-role.json.gz',import.meta.url))))
const originalJob=JSON.parse(Buffer.from(original.bodyBase64,'base64')).job
const prefix=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-declarations.json.gz',import.meta.url))))
const graph=new Map(prefix.responses.map(p=>[p.url,p]))
const keys=['absoluteUrl','departments','firstPublished','id','location','offices','title','updatedAt']
const listed=j=>Object.fromEntries(keys.map(k=>[k,j[k]]))
const job=(extra='')=>({...originalJob,location:'Chennai, India',offices:['Chennai, India'],contentHtml:originalJob.contentHtml+extra})
const attachment=href=>'<p><a href="'+href+'">Additional mandatory job requirements</a></p>'
test('original complete criteria and reviewed whole information blocks remain readable',()=>{
 const j=job(),value=detail(JSON.stringify({job:j}),listed(j),{})
 assert.equal(value.nativeRoleCriteriaReconciled,true)
})
for(const href of ['https://example.invalid/mandatory-requirements.pdf','https://example.invalid/mandatory-requirements%2Epdf',
 'https://example.invalid/mandatory-requirements%252Epdf','https://example.invalid/requirements','/requirements',
 'https://www.groupon.com/articles/about','https://www.groupon.com/articles/about?criteria=true',
 'https://www.groupon.com/articles/about#requirements','https://www.groupon.com/mandatory.docx',
 'data:text/html,mandatory%20requirements','javascript:openRequirements()']){
 test('unread criteria destination holds completeness: '+href,()=>{
  const j=job(attachment(href)),raw=JSON.stringify({job:j}),value=detail(raw,listed(j),{})
  assert.equal(value.country,'India');assert.equal(value.nativeRoleCriteriaReconciled,false)
  assert.equal(value.nativePublication.criteriaReadable,false)
  assert.equal(value.sourceRawNativeResponse,raw);assert.equal(value.nativeSourceRecord.detail.contentHtml,j.contentHtml)
 })
}
for(const[name,change]of[
 ['changed informational anchor label',s=>s.replace('>here</a>','>mandatory requirements</a>')],
 ['changed informational paragraph context',s=>s.replace('To learn more about the world','Mandatory qualifications are published here. To learn more about the world')],
 ['informational anchor download behavior',s=>s.replace('href="https://www.groupon.com/articles/about"','download="requirements" href="https://www.groupon.com/articles/about"')],
 ['informational anchor active behavior',s=>s.replace('href="https://www.groupon.com/articles/about"','onclick="openRequirements()" href="https://www.groupon.com/articles/about"')],
 ['active ancestor behavior',s=>'<div onclick="window.location.href=\'https://example.invalid/mandatory-requirements\'">'+s+'</div>'],
 ['uppercase active ancestor behavior',s=>'<div ONCLICK="openRequirements()">'+s+'</div>'],
 ['active focus handler on an ancestor',s=>'<div onfocus="openRequirements()">'+s+'</div>'],
 ['external CSS criteria media',s=>'<div style="background-image:url(https://example.invalid/requirements.png)">'+s+'</div>'],
 ['unknown ancestor attribute',s=>'<div data-requirements="https://example.invalid/requirements">'+s+'</div>'],
 ['outside-anchor button requirements',s=>s+'<button onclick="openRequirements()">Additional mandatory requirements</button>'],
 ['interactive requirements without inline handler',s=>s+'<button>Additional mandatory requirements</button>'],
 ['unknown custom criteria component',s=>s+'<role-requirements src="/requirements"></role-requirements>'],
 ['SVG criteria image',s=>s+'<svg><image href="https://example.invalid/requirements.png"/></svg>'],
 ['external criteria stylesheet',s=>s+'<link rel="stylesheet" href="https://example.invalid/requirements.css">'],
 ['criteria video',s=>s+'<video src="https://example.invalid/requirements.mp4"></video>'],
])test('information-block qualification includes '+name,()=>{
 const j=job();j.contentHtml=change(j.contentHtml);assert.notEqual(j.contentHtml,originalJob.contentHtml)
 const value=detail(JSON.stringify({job:j}),listed(j),{});assert.equal(value.nativeRoleCriteriaReconciled,false)
})
test('registered paired replay retains an affected raw role and an unaffected complete role without following criteria links',async t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('No live network in synthetic paired criteria control')})
 // Two synthetic India placements over the unchanged genuine full description.
 const affected=job(attachment('https://example.invalid/requirements')),healthy=job()
 healthy.id=originalJob.id+1;healthy.absoluteUrl='https://job-boards.eu.greenhouse.io/groupon/jobs/'+healthy.id
 const models=[affected,healthy],reads=[]
 const jobs=await run({fetchResponse:async(url,init)=>{
  reads.push(url);assert.equal(init.method,'GET');assert.equal(init.body,null)
  let bytes,status=200,headers={},contentType='application/json'
  if(graph.has(url)){const p=graph.get(url);bytes=Buffer.from(p.bodyBase64,'base64');status=p.status;headers=p.headers;contentType=p.contentType}
  else if(url===API)bytes=Buffer.from(JSON.stringify({jobs:models.map(listed)}))
  else {const model=models.find(j=>url===API+'/'+j.id);assert.ok(model,'Only declared listing and role GETs');bytes=Buffer.from(JSON.stringify({job:model}))}
  const at=new Date().toISOString();return{bytes,status,headers,contentType,requestedURL:url,finalURL:url,method:'GET',body:null,startedAt:at,completedAt:at}
 }})
 assert.equal(reads.length,20);assert.equal(jobs.length,2)
 const first=jobs.find(j=>j.jobId===affected.id),second=jobs.find(j=>j.jobId===healthy.id)
 assert.equal(first.nativeRoleCriteriaReconciled,false);assert.equal(first.sourceDetailComplete,false)
 assert.equal(second.nativeRoleCriteriaReconciled,true);assert.equal(second.sourceDetailComplete,true)
 assert.deepEqual(JSON.parse(first.sourceRawNativeResponse).job,affected)
 assert.deepEqual(JSON.parse(first.sourceRawClosingNativeResponse).job,affected)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
