import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/native-public-20261218.json.gz',import.meta.url))))
const replay=async(edit=()=>{},options={})=>{
 const pages=structuredClone(fixture);edit(pages);let audit;const calls=[]
 const jobs=await run({now:()=> '2026-12-18T18:00:00.000Z',fetchText:async()=>pages.find(p=>p.url==='https://www.chargebee.com/company/careers/join-us/').html,fetchPage:async(url,init)=>{
  calls.push(url);const page=pages.find(page=>page.url===url);assert.ok(page,'Unexpected public request '+url);return{...page,url:page.responseUrl??page.url}
 },onAudit:value=>{audit=value},...options})
 return{jobs,audit,calls,evidence:readInventoryEvidence(jobs)}
}
test('retains four genuine public India roles while exposing the native429 and unclosed17-role scope',async()=>{
 const{jobs,audit,calls,evidence}=await replay()
 assert.equal(jobs.length,4);assert.equal(evidence.listingComplete,false);assert.equal(evidence.status,'coverage-gap');assert.equal(evidence.reportedTotal,17)
 assert.deepEqual(jobs.map(job=>job.jobId),['4498707197','4493740644','4495164312','4499309273'])
 assert.ok(jobs.every(job=>job.source==='chargebee'&&job.company==='Chargebee'&&job.country==='India'&&job.sourceDetailComplete&&job.jobDescription.length>300&&!job.sourceScopeComplete&&!job.lifecycleCleanupAllowed))
 assert.equal(audit.failures.at(-1).status,429);assert.equal(audit.originStopped,true);assert.equal(audit.rawNativeDetails.length,4)
 assert.equal(calls.at(-1),fixture.find(p=>p.status===429).url)
})
for(const[name,edit]of[
 ['foreign company handoff',p=>{const page=p.find(p=>p.url==='https://www.chargebee.com/company/careers/join-us/');page.html=page.html.replaceAll('/company/chargebee/jobs','/company/foreign/jobs')}],
 ['foreign native company filter',p=>{const page=p.find(p=>p.url==='https://in.linkedin.com/company/chargebee/jobs/');page.html=page.html.replaceAll('f_C=2277385','f_C=999')}],
 ['unknown role country',p=>{const page=p.find(p=>p.url.includes('/senior-solution-engineer-at-'));assert.match(page.html,/"addressCountry"\s*:\s*"IN"/);page.html=page.html.replaceAll(/("addressCountry"\s*:\s*)"IN"/g,'$1"ZZ"')}],
 ['known structured country contradicting visible India',p=>{const page=p.find(p=>p.url.includes('/senior-solution-engineer-at-'));page.html=page.html.replaceAll(/("addressCountry"\s*:\s*)"IN"/g,'$1"US"')}],
 ['comment-only corporate delegation',p=>{const page=p.find(p=>p.url==='https://www.chargebee.com/company/careers/join-us/');page.html=page.html.replaceAll(/<a\b[^>]*href="https:\/\/(?:www|in)\.linkedin\.com\/company\/chargebee\/jobs\/[^"]*"[^>]*>[\s\S]*?<\/a>/g,link=>'<!--'+link+'-->')}],
 ['additional corporate ATS iframe',p=>{const page=p.find(p=>p.url==='https://www.chargebee.com/company/careers/join-us/');page.html=page.html.replace('</body>','<iframe src="https://other.workable.com/"></iframe></body>')}],
 ['additional corporate recruiting event',p=>{const page=p.find(p=>p.url==='https://www.chargebee.com/company/careers/join-us/');page.html=page.html.replace('</body>','<button onclick="window.open(\'https://jobs.example.org\')">Open jobs</button></body>')}],
 ['homepage open positions branch',p=>{const page=p.find(p=>p.url==='https://www.chargebee.com/');page.html=page.html.replace('</body>','<a href="https://example.org/team">Open positions</a></body>')}],
 ['career subpage additional inventory',p=>{const page=p.find(p=>p.url.endsWith('/how-we-work/'));page.html=page.html.replace('</body>','<a href="https://www.chargebee.com/other-careers/">Other jobs</a></body>')}],
])test('does not trust '+name,async()=>{await assert.rejects(replay(edit))})
test('a native429 before any qualified detail remains a blocked error',async()=>{
 await assert.rejects(replay(p=>{p.find(p=>p.url.includes('/senior-solution-engineer-at-')).status=429}),error=>error.httpStatus===429&&error.nativeCollectionEvidence.originStopped===true)
})
test('an inventory access block marks the native origin stopped and cannot declare zero',async()=>{
 await assert.rejects(replay(p=>{p.find(p=>p.url.includes('/jobs/chargebee-jobs-worldwide?')).status=429}),error=>error.httpStatus===429&&error.nativeCollectionEvidence.originStopped===true&&error.lifecycleCleanupAllowed===false)
})

for(const[selector,label]of[['.show-more-less-html__markup','criteria'],['[class~="show-more-less-html__markup"]','attribute-selected criteria'],['h1','title'],['.topcard__org-name-link','employer'],['.topcard__flavor','worksite'],['#topbar-apply','application control'],['main','criterion ancestor']])test('CSS hidden '+label+' cannot qualify visible role evidence',async()=>{
 await assert.rejects(replay(p=>{for(const page of p.filter(p=>p.status===200&&p.url.includes('/jobs/view/')))page.html=page.html.replace('</head>','<style>'+selector+'{display:none!important}</style></head>')}))
})
for(const[url,selector,label]of[['https://www.chargebee.com/company/careers/join-us/','a','publisher delegation'],['https://in.linkedin.com/company/chargebee/jobs/','h1','native company identity'],['/jobs/chargebee-jobs-worldwide?','.jobs-search__results-list','native inventory']])test('CSS hidden '+label+' cannot bind the source',async()=>{
 await assert.rejects(replay(p=>{const page=p.find(p=>p.url.includes(url));assert.ok(page);page.html=page.html.replace('</head>','<style>'+selector+'{display:none!important}</style></head>')}))
})

test('frozen opaque caller abort reason is preserved exactly',async()=>{
 const controller=new AbortController(),reason=Object.freeze({cancelled:true,status:403})
 const promise=run({signal:controller.signal,fetchPage:()=>new Promise(()=>{})});setTimeout(()=>controller.abort(reason),10)
 await assert.rejects(promise,error=>error===reason)
})

// Counterfactual contract branch: subset genuine captured cards and details,
// explicitly change native total to4; this is not a live inventory claim.
const fourCards=html=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),cards=doc.nodes(n=>(n.attrs.class||'').split(/\s+/).includes('job-search-card'))
 for(const card of cards.slice(4).reverse()){assert.ok(card.sourceEnd>card.sourceStart);html=html.slice(0,card.sourceStart)+html.slice(card.sourceEnd)}
 return html.replace(/(class="results-context-header__job-count"[^>]*>\s*)17(\s*<)/,'$1'+'4$2')
}
test('complete native contract qualifies only after second publisher, board and full detail observations',async()=>{
 const{jobs,audit,evidence}=await replay(p=>{const page=p.find(p=>p.url.includes('/jobs/chargebee-jobs-worldwide?'));page.html=fourCards(page.html)})
 assert.equal(jobs.length,4);assert.equal(evidence.listingComplete,true);assert.equal(audit.publisherSnapshots.length,2);assert.equal(audit.rawClosingDetails.length,4);assert.ok(jobs.every(job=>job.nativeRoleClosingReconciled))
})
test('closing removed membership withholds same-ID output and keeps raw observations',async()=>{
 let boardReads=0;const pages=structuredClone(fixture);pages.find(p=>p.url.includes('/jobs/chargebee-jobs-worldwide?')).html=fourCards(pages.find(p=>p.url.includes('/jobs/chargebee-jobs-worldwide?')).html)
 const jobs=await run({now:()=> '2026-12-18T18:00:00.000Z',fetchPage:async url=>{const p=structuredClone(pages.find(p=>p.url===url));assert.ok(p);if(url.includes('/jobs/chargebee-jobs-worldwide?')&&++boardReads===2){const d=readNativeDocument(p.html,{sourceRanges:true}),last=d.nodes(n=>(n.attrs.class||'').split(/\s+/).includes('job-search-card')).at(-1);p.html=(p.html.slice(0,last.sourceStart)+p.html.slice(last.sourceEnd)).replace(/(class="results-context-header__job-count"[^>]*>\s*)4(\s*<)/,'$1'+'3$2')}return{...p,url:p.responseUrl??p.url}}})
 assert.equal(jobs.length,3);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(jobs.nativeCollectionEvidence.openingRows.length,4);assert.equal(jobs.nativeCollectionEvidence.closingRows.length,3);assert.equal(jobs.nativeCollectionEvidence.rawNativeDetails.length,4)
})
const changeFirstCard=(html,field)=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),card=doc.nodes(n=>(n.attrs.class||'').split(/\s+/).includes('job-search-card'))[0]
 const target=doc.nodes(n=>field==='title'?n.tag==='h3':field==='worksite'?(n.attrs.class||'').includes('job-search-card__location'):(n.attrs.class||'').includes('base-card__full-link'),card)[0]
 assert.ok(target);const old=html.slice(target.sourceStart,target.sourceEnd),changed=field==='title'?old.replace('Senior Solution Engineer','Changed Senior Solution Engineer'):field==='worksite'?old.replace('Chennai, Tamil Nadu, India','Bengaluru, Karnataka, India'):old.replace('/senior-solution-engineer-at-chargebee-4498707197','/changed-role-at-chargebee-4498707197');assert.notEqual(old,changed)
 return html.slice(0,target.sourceStart)+changed+html.slice(target.sourceEnd)
}
for(const field of['title','worksite','native role path'])test('closing changed '+field+' withholds the contradictory native posting',async()=>{
 let count=0;const pages=structuredClone(fixture),list=pages.find(p=>p.url.includes('/jobs/chargebee-jobs-worldwide?'));list.html=fourCards(list.html)
 const jobs=await run({now:()=> '2026-12-18T18:00:00.000Z',fetchPage:async url=>{const p=structuredClone(pages.find(p=>p.url===url));assert.ok(p);if(url===list.url&&++count===2)p.html=changeFirstCard(p.html,field);return{...p,url:p.responseUrl??p.url}}})
 assert.equal(jobs.length,3);assert.ok(!jobs.some(j=>j.jobId==='4498707197'));assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('caller cancellation settles a noncooperative read',async()=>{
 const controller=new AbortController(),reason=Error('stop Chargebee')
 const promise=run({signal:controller.signal,fetchPage:()=>new Promise(()=>{})});setTimeout(()=>controller.abort(reason),10)
 await assert.rejects(Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('uncancelled Chargebee read')),100))]),error=>error===reason)
})
