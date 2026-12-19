import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/atomsai-public-20261218.json.gz',import.meta.url))))
const copy=()=>structuredClone(fixture)
const replay=async(edit=()=>{},options={})=>{
 const pages=copy();edit(pages);let audit
 const jobs=await run({fetchText:async url=>{throw Error('Unexpected legacy text-only request '+url)},fetchPage:async url=>{const p=pages.find(p=>p.url===url);assert.ok(p,'Unexpected public request '+url);return{...p,headers:p.location?{location:p.location}:{}}},onAudit:a=>{audit=a},...options})
 return{jobs,audit,evidence:readInventoryEvidence(jobs)}
}
test('rebranded publisher returns twelve current India roles and excludes its same-tenant unlisted thirteenth role',async()=>{
 const {jobs,audit,evidence}=await replay()
 assert.equal(jobs.length,12)
 assert.deepEqual(jobs.map(j=>j.jobId).sort(),['40097','49943','50506','51924','52215','54931','62681','64104','64343','66959','69140','70574'])
 assert.ok(jobs.every(j=>j.source==='saaslabs'&&j.company==='AtomsAI'&&j.country==='India'&&j.sourceNativeAccountId===1364&&j.jobDescription.length>300&&j.sourceDetailComplete))
 assert.ok(jobs.every(j=>j.sourceUrl.startsWith('https://careers.kula.ai/atomsai/')&&j.sourceScopeComplete))
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.reportedTotal,12)
 assert.equal(audit.corporateExclusions[0].id,'66967');assert.equal(audit.corporateExclusions[0].listed,false)
 assert.equal(audit.closingInventoryMatches,true)
})
for(const [name,edit] of [
 ['missing rebrand identity',p=>{const x=p.find(x=>x.url.includes('atomsai.com/company'));x.html=x.html.replaceAll('SaaS Labs','Other Company')}],
 ['foreign corporate account',p=>{const x=p.find(x=>x.url.includes('atomsai.com/company'));x.html=x.html.replaceAll('careers.kula.ai/atomsai/49943','careers.kula.ai/other/49943')}],
 ['foreign API account',p=>{const x=p.find(x=>x.url.includes('/api/internal/'));const a=JSON.parse(x.html);a.data[0].account_id=999;x.html=JSON.stringify(a)}],
 ['unknown country',p=>{const x=p.find(x=>x.url.includes('/api/internal/'));const a=JSON.parse(x.html);a.data[0].ats_job.offices[0].country_code=null;x.html=JSON.stringify(a)}],
 ['truncated API inventory',p=>{const x=p.find(x=>x.url.includes('/api/internal/'));const a=JSON.parse(x.html);a.data.pop();x.html=JSON.stringify(a)}],
 ['blocked board',p=>{const x=p.find(x=>x.url==='https://careers.kula.ai/atomsai?jobs=true');x.status=403}],
 ['changed unlisted renderer',p=>{const x=p.find(x=>x.url.includes('7327-'));x.html+='changed'}],
 ['additional ATS iframe',p=>{const x=p.find(x=>x.url.includes('atomsai.com/company'));x.html=x.html.replace('</main>','<iframe src="https://jobs.lever.co/other"></iframe></main>')}],
 ['additional application form',p=>{const x=p.find(x=>x.url.includes('atomsai.com/company'));x.html=x.html.replace('</main>','<form action="https://example.org/apply"><button>Apply for jobs</button></form></main>')}],
 ['recruiting button event',p=>{const x=p.find(x=>x.url.includes('atomsai.com/company'));x.html=x.html.replace('</main>','<button onclick="location.href=\'/apply\'">More careers</button></main>')}],
 ['additional recruiting script',p=>{const x=p.find(x=>x.url.includes('atomsai.com/company'));x.html=x.html.replace('</main>','<script>window.open("https://jobs.lever.co/other")</script></main>')}],
 ['recruiting inventory in redirect query',p=>{const x=p.find(x=>x.url.includes('atomsai.com/company'));x.html=x.html.replace('</main>','<a href="https://example.org/redirect?destination=https%3A%2F%2Fjobs.example%2Fcurrent">Open</a></main>')}],
 ['additional native board iframe',p=>{const x=p.find(x=>x.url==='https://careers.kula.ai/atomsai?jobs=true');x.html=x.html.replace('</body>','<iframe src="https://other.workable.com/"></iframe></body>')}],
 ['additional native board role channel',p=>{const x=p.find(x=>x.url==='https://careers.kula.ai/atomsai?jobs=true');x.html=x.html.replace('</body>','<a href="https://jobs.lever.co/other">Other roles</a></body>')}],
 ['unlisted href-only application route',p=>{const x=p.find(x=>x.url.includes('66967-software-'));x.html=x.html.replace('</body>','<a href="https://example.org/apply/66967">Continue</a></body>')}],
])test('does not certify '+name,async()=>{await assert.rejects(replay(edit))})
test('closing removal cannot certify old membership',async()=>{
 const pages=copy();let api=0
 const {jobs,evidence}=await replay(()=>{},{fetchPage:async url=>{const page=structuredClone(pages.find(p=>p.url===url));assert.ok(page,'Unexpected '+url);if(url.includes('/api/internal/')&&++api===2){const a=JSON.parse(page.html);a.data.pop();a.meta.count--;page.html=JSON.stringify(a)}return{...page,headers:page.location?{location:page.location}:{}}}})
 assert.equal(evidence.listingComplete,false);assert.ok(jobs.every(j=>!j.lifecycleCleanupAllowed))
 assert.ok(!jobs.some(job=>job.jobId==='70574'),'removed closing role must not remain publishable')
})
test('cap zero retains incomplete nonempty source evidence',async()=>{const {jobs,evidence}=await replay(()=>{},{maxJobs:0});assert.equal(jobs.length,0);assert.equal(evidence.listingComplete,false);assert.notEqual(evidence.status,'verified-empty')})
test('caller abort bounds an injected transport that never settles',async()=>{
 const controller=new AbortController(),reason=Error('cancel migration read')
 const promise=run({signal:controller.signal,fetchPage:()=>new Promise(()=>{})})
 setTimeout(()=>controller.abort(reason),10)
 await assert.rejects(Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('transport outlived cancellation')),100))]),error=>error===reason)
})
