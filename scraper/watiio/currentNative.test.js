import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/native-public-20261218.json.gz',import.meta.url))))
const replay=async(edit=()=>{},options={})=>{
 const pages=structuredClone(fixture);edit(pages);let audit
 const jobs=await run({fetchPage:async(url,init={})=>{const page=pages.find(page=>page.url===url&&(page.body??'')===(init.body??''));assert.ok(page,'Unexpected public source URL '+url);return{...page,url:page.responseUrl??page.url}},onAudit:value=>{audit=value},...options})
 return{jobs,audit,evidence:readInventoryEvidence(jobs)}
}
test('official Wati publisher yields seven complete India jobs from its14 native vacancies',async()=>{
 const{jobs,audit,evidence}=await replay()
 assert.equal(jobs.length,7);assert.equal(evidence.reportedTotal,14);assert.equal(evidence.listingComplete,true)
 assert.deepEqual(jobs.map(job=>job.jobId).sort(),['3C535F3D5D','557F99AF6F','683EDF2F25','75C0E2CCD9','7947FC619F','89E979B9A0','F92A9ABAF5'])
 assert.ok(jobs.every(job=>job.source==='watiio'&&job.company==='WATI.io'&&job.country==='India'&&job.sourceDetailComplete&&job.jobDescription.length>300&&job.sourceScopeComplete))
 assert.ok(jobs.find(job=>job.jobId==='683EDF2F25').location.includes('India'))
 assert.equal(audit.opening.records.length,14);assert.equal(audit.opening.widget.jobs.length,23);assert.equal(audit.closingInventoryMatches,true)
 assert.equal(audit.opening.listingPages.length,2);assert.equal(audit.opening.listingPages[0].payload.total,14);assert.ok(audit.opening.listingPages[0].payload.nextPage);assert.ok(JSON.parse(audit.opening.listingPages[1].request.body).token)
})
for(const[name,edit]of[
 ['inactive loader',p=>{const page=p.find(p=>p.url==='https://www.wati.io/career/');const pattern=/<script\b[^>]*>(\s*\(\(\) => \{\s*const key = "el_9f82sj_vf1o";)/;assert.match(page.html,pattern);page.html=page.html.replace(pattern,'<script type="application/json">$1')}],
 ['foreign native account',p=>{const page=p.find(p=>p.url.endsWith('/api/v1/accounts/wati-dot-i-o'));const value=JSON.parse(page.html);value.uid='foreign';page.html=JSON.stringify(value)}],
 ['foreign corporate loader',p=>{const page=p.find(p=>p.url==='https://www.wati.io/career/');page.html=page.html.replaceAll('wati-dot-i-o','foreign')}],
 ['unknown native country',p=>{const page=p.find(p=>p.url.includes('/api/v3/'));const value=JSON.parse(page.html);value.results[0].locations[0].countryCode=null;page.html=JSON.stringify(value)}],
 ['duplicate cursor vacancy',p=>{const pages=p.filter(p=>p.url.includes('/api/v3/'));const value=JSON.parse(pages[1].html),first=JSON.parse(pages[0].html);value.results[0]=first.results[0];pages[1].html=JSON.stringify(value)}],
 ['additional ATS iframe',p=>{const page=p.find(p=>p.url==='https://www.wati.io/career/');page.html=page.html.replace('</body>','<iframe src="https://jobs.lever.co/foreign"></iframe></body>')}],
 ['same-origin recruiting branch',p=>{const page=p.find(p=>p.url==='https://www.wati.io/career/');page.html=page.html.replace('</body>','<a href="https://www.wati.io/other-careers/">Other jobs</a></body>')}],
 ['label-only recruiting branch',p=>{const page=p.find(p=>p.url==='https://www.wati.io/career/');page.html=page.html.replace('</body>','<a href="https://example.org/team">Other jobs</a></body>')}],
 ['label-only open positions branch',p=>{const page=p.find(p=>p.url==='https://www.wati.io/career/');page.html=page.html.replace('</body>','<a href="https://example.org/team">Open positions</a></body>')}],
 ['homepage recruiting branch',p=>{const page=p.find(p=>p.url==='https://www.wati.io/');page.html=page.html.replace('</body>','<a href="https://example.org/team">Open roles</a></body>')}],
 ['blocked native read',p=>{p.find(p=>p.url.includes('/api/v3/')).status=403}],
])test('holds '+name,async()=>{await assert.rejects(replay(edit))})
test('closing changed India criteria are withheld and retain raw source evidence',async()=>{
 const pages=structuredClone(fixture);let detail=0
 const {jobs,audit,evidence}=await replay(()=>{},{fetchPage:async(url,init={})=>{const page=structuredClone(pages.find(p=>p.url===url&&(p.body??'')===(init.body??'')));
  assert.ok(page,'Unexpected '+url);if(url.endsWith('/3C535F3D5D')&&++detail===2){const value=JSON.parse(page.html);value.requirements+='<p>New public requirement at closing.</p>';page.html=JSON.stringify(value)}return{...page,url:page.responseUrl??page.url}}})
 assert.equal(evidence.listingComplete,false);assert.ok(!jobs.some(job=>job.jobId==='3C535F3D5D'));assert.ok(audit.changedRoleIds.includes('3C535F3D5D'));assert.equal(audit.opening.details.length,7)
})
test('caller cancellation bounds injected transports',async()=>{
 const controller=new AbortController(),reason=Error('cancel Wati');const promise=run({signal:controller.signal,fetchPage:()=>new Promise(()=>{})});setTimeout(()=>controller.abort(reason),10)
 await assert.rejects(Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('unbounded source transport')),100))]),error=>error===reason)
})
test('native Headers responses retain a serializable public audit',async()=>{
 const pages=structuredClone(fixture)
 const{jobs,audit}=await replay(()=>{},{fetchPage:async(url,init={})=>{const page=pages.find(page=>page.url===url&&(page.body??'')===(init.body??''));assert.ok(page,'Unexpected '+url);return{...page,headers:new Headers(page.headers)}}})
 assert.equal(jobs.length,7);assert.doesNotThrow(()=>structuredClone(audit));assert.equal(audit.opening.officialPages.length,5)
})
test('frozen caller reasons survive cancellation unchanged',async()=>{
 const controller=new AbortController(),reason=Object.freeze({cancelled:'Wati caller'})
 const promise=run({signal:controller.signal,fetchPage:()=>new Promise(()=>{})});setTimeout(()=>controller.abort(reason),10)
 await assert.rejects(promise,error=>error===reason)
})
