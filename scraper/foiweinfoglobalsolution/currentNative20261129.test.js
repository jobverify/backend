import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,CAREERS_URL} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261129.json.gz',import.meta.url))))
const packets=fixture.packets,html=p=>Buffer.from(p.bodyBase64,'base64').toString(),sha=b=>createHash('sha256').update(b).digest('hex')
const fail=async promise=>{try{await promise}catch(e){return e}assert.fail('Expected the native contract to reject')}
const control=(mutate=s=>s)=>{
 const calls=[],audits=[]
 return {calls,audits,requestIntervalMs:0,fetchText:async(url,{signal}={})=>{signal?.throwIfAborted();calls.push(url);const p=packets.find(p=>p.url===url);assert.ok(p,'Only current employer-declared URLs');const body=mutate(html(p),url);return p.status===200?body:{html:body,status:p.status,url:p.finalUrl,location:p.location}},onNativeAudit:a=>audits.push(a)}
}
const replaceRoleLocation=(s,value)=>{const needle='<span class="elementor-icon-list-text">Bengaluru, India</span>';assert.ok(s.includes(needle),'Mutate the exact current role-owned location');return s.replace(needle,'<span class="elementor-icon-list-text">'+value+'</span>')}

test('twenty-two genuine complete originals remain byte identified, including the native301',()=>{
 assert.equal(packets.length,22);assert.equal(packets.reduce((n,p)=>n+p.bodyBytes,0),14221029)
 assert.equal(packets.filter(p=>p.status===200).length,21);assert.equal(packets.filter(p=>p.status===301).length,1)
 for(const p of packets){const body=Buffer.from(p.bodyBase64,'base64');assert.equal(p.bodyOriginalRetained,true);assert.equal(sha(body),p.bodySHA256);assert.equal(body.length,p.bodyBytes)}
})

test('current default observer retains every one of the twenty active native panel bindings',async()=>{
 const c=control(),jobs=await run(c),audit=c.audits[0]
 assert.equal(jobs.length,0);assert.ok(audit,'A genuine current transport must produce an audit');assert.equal(audit.records.length,20)
 assert.deepEqual([...c.calls].sort(),packets.map(p=>p.url).sort());assert.equal(audit.records[0].title,'Content Moderator');assert.equal(audit.records.at(-1).title,'Digital Marketing Specialist')
 assert.ok(audit.records.every(r=>r.nativePanelId&&r.sourceNativeListingRecord.headingModel.attrs['aria-controls']===r.nativePanelId))
 assert.equal(audit.records.filter(r=>r.country==='India').length,13);assert.equal(audit.records.filter(r=>r.country===null).length,5)
 assert.deepEqual(audit.records.filter(r=>r.country&&r.country!=='India').map(r=>r.country),['South Korea','Spain'])
 const turkish=audit.records.find(r=>r.title==='Turkish Content Moderator (Trust and Safety professionals)');assert.equal(turkish.location,'Turkey (Remote option is available)');assert.equal(turkish.country,null);assert.equal(turkish.sourceCountryScopeUnresolved,true)
 assert.ok(audit.records.every(r=>r.jobId===null&&r.requisitionId===null&&r.city===null&&r.company===null))
})

test('complete native HTML, DOM, all panel models and twenty whole details survive without inventory authority',async()=>{
 const c=control(),jobs=await run(c),a=c.audits[0]
 assert.ok(a);assert.equal(a.nativeEntryModels.careers.originalHTML,html(packets[0]));assert.equal(a.nativeEntryModels.careers.model.tag,'root')
 assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.sourceScopeComplete,false);assert.equal(a.companyScopeComplete,false);assert.equal(a.lifecycleCleanupAllowed,false);assert.equal(a.verifiedEmpty,false)
 assert.equal(a.publisherJavaScriptExecuted,false);assert.equal(a.applicationActions,0)
 for(const r of a.records){assert.equal(r.sourceDetailComplete,false);assert.equal(r.sourceRenderedCriteriaComplete,false);assert.equal(r.sourceEmployerQualified,false);assert.equal(r.sourceAvailabilityVerified,false);assert.equal(r.sourceApplicationQualificationComplete,false);assert.equal(r.sourceScopeComplete,false);assert.ok(r.sourceNativeListingRecord.originalPanelHTML.length>100);assert.equal(r.sourceNativeListingRecord.panelModel.tag,'div')}
 for(const r of a.records.filter(r=>r.sourceNativeRecord)){const p=packets.find(p=>p.url===r.sourceNativeRecord.url);assert.equal(r.sourceNativeRecord.originalHTML,html(p));assert.equal(r.sourceNativeRecord.model.tag,'root');assert.equal(sha(r.sourceNativeRecord.originalHTML),p.bodySHA256)}
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(readSourceObservationEvidence(jobs,'foiweinfoglobalsolution')?.observedRecordCount,20)
})

test('metadata preserving genuine injected transport selects the same current observer',async()=>{
 const c=control(),calls=[]
 const jobs=await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.headers['User-Agent'],'Mozilla/5.0 (compatible; Jobverify scraper)');const p=packets.find(p=>p.url===url);assert.ok(p);return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:{'content-type':p.contentType,...(p.location?{location:p.location}:{})}}),'url',{value:p.finalUrl})},onNativeAudit:a=>c.audits.push(a)})
 assert.equal(jobs.length,0);assert.equal(c.audits[0]?.records.length,20);assert.equal(c.audits[0]?.metadataFreeControl,false);assert.equal(c.audits[0]?.retainedResponses.filter(r=>r.status===200).length,21);assert.equal(c.audits[0]?.retainedResponses.filter(r=>r.status===301).length,1);assert.deepEqual([...calls].sort(),packets.map(p=>p.url).sort())
})

test('corporate address and city text cannot supply a missing role country',async()=>{
 const c=control(s=>s.includes('<span class="elementor-icon-list-text">Bengaluru, India</span>')?replaceRoleLocation(s,'Bengaluru'):s);await run(c)
 assert.equal(c.audits[0]?.records.filter(r=>r.country===null&&r.sourceCountryScopeUnresolved===true).length,18);assert.equal(c.audits[0]?.records.filter(r=>r.country==='India').length,0)
})

test('an explicit foreign role country remains foreign while office India is retained elsewhere',async()=>{
 const c=control((s,url)=>url===packets[1].url?replaceRoleLocation(s,'Berlin, Germany'):s);await run(c)
 assert.equal(c.audits[0]?.records.find(r=>r.title==='HR Recruiter').country,'Germany');assert.equal(c.audits[0]?.records.filter(r=>r.country==='India').length,12)
})

for(const [label,mutate]of[
 ['publisher OG URL',s=>s.replace('property="og:url" content="'+CAREERS_URL+'"','property="og:url" content="https://foreign.example/"')],
 ['publisher organization',s=>s.replace(/Foiwe Info Global Solutions/g,'Unrelated Employer')],
 ['panel ARIA ownership',s=>s.replace('aria-controls="elementor-tab-content-7611"','aria-controls="elementor-tab-content-7612"')],
 ['duplicate native panel identity',s=>s.replace('id="elementor-tab-content-7612"','id="elementor-tab-content-7611"')],
 ['foreign role link',s=>s.replace('href="/hr-recruiter/"','href="https://foreign.example/hr-recruiter/"')],
])test('changed '+label+' rejects before any detail reads',async()=>{
 const c=control((s,url)=>url===CAREERS_URL?mutate(s):s),e=await fail(run(c));assert.equal(e.code,'FOIWE_CURRENT_NATIVE_CONTRACT');assert.deepEqual(c.calls,[CAREERS_URL]);assert.equal(c.audits.length,0)
})

test('a conflicting native detail title is retained unqualified and cannot borrow its panel title or country',async()=>{
 const c=control((s,url)=>{if(url!==packets[1].url)return s;const old='class="wpr-post-title">HR Recruiter';assert.ok(s.includes(old));return s.replace(old,'class="wpr-post-title">Other role')});await run(c)
 const row=c.audits[0].records.find(r=>r.title==='HR Recruiter');assert.equal(row.sourceNativeRecord.qualificationError.code,'FOIWE_CURRENT_NATIVE_CONTRACT');assert.equal(row.nativeDetailTitleAgreement,null);assert.equal(row.country,null)
})

test('the genuine differing panel/detail title remains explicitly unresolved with both originals retained',async()=>{
 const c=control();await run(c);const row=c.audits[0]?.records.find(r=>r.title==='Customer Support Executive')
 assert.ok(row);assert.equal(row.nativeDetailTitleAgreement,false);assert.equal(row.sourceNativeRecord.nativeTitle,'Customer Support Executive (Non-Voice)');assert.equal(row.sourceStableJobIdentityQualified,false);assert.equal(row.country,null);assert.equal(row.sourceCountryScopeUnresolved,true)
})

test('the genuine Technical Lead redirect retains its exact chain while conflicting native metadata stays unqualified',async()=>{
 const c=control();await run(c);const row=c.audits[0]?.records.find(r=>r.title==='Technical Lead (Frontend & Backend)')
 assert.ok(row);assert.equal(row.nativeDetailTitleAgreement,null);assert.equal(row.nativeMetadataURLAgreement,false);assert.equal(row.country,null);assert.equal(row.sourceNativeRecord.qualificationError.code,'FOIWE_CURRENT_NATIVE_CONTRACT');assert.equal(row.sourceNativeRecord.url,'https://www.foiwe.com/technical-lead-frontend-backend/');assert.equal(row.detailUrl,'https://www.foiwe.com/technical-lead-frontend-and-backend/')
 const shopify=c.audits[0].records.find(r=>r.detailUrl.endsWith('/catelog-manager-shopify/'));assert.equal(shopify.nativeMetadataURLAgreement,false);assert.equal(shopify.country,null)
 const receipt=c.audits[0].retainedResponses.find(r=>r.status===301);assert.equal(receipt.location,row.sourceNativeRecord.url);assert.equal(receipt.originalHTML,'');assert.equal(c.calls.filter(u=>u===row.detailUrl).length,1)
})

test('an authored alternate redirect target remains terminal301 without recovery',async()=>{
 const c=control(),redirect=packets.find(p=>p.status===301),calls=[]
 const e=await fail(run({...c,fetchText:async(url,options)=>{calls.push(url);if(url===redirect.url)return{status:301,url,location:'https://foreign.example/',html:''};return c.fetchText(url,options)}}))
 assert.equal(e.status,301);assert.equal(calls.at(-1),redirect.url);assert.equal(calls.filter(u=>u==='https://foreign.example/').length,0)
})

test('a changed detail post model remains held and cannot borrow publisher identity',async()=>{
 const c=control((s,url)=>url===packets[1].url?s.replace('data-elementor-id="23613"','data-elementor-id="99999"'):s);await run(c)
 const row=c.audits[0].records.find(r=>r.title==='HR Recruiter');assert.equal(row.sourceNativeRecord.qualificationError.code,'FOIWE_CURRENT_NATIVE_CONTRACT');assert.equal(row.country,null)
})

for(const mode of['resolve','reject','hang'])test('authored terminal403 preserves status and disposes unread body once: '+mode,{timeout:5000},async()=>{
 let calls=0,reads=0,cancels=0,urls=0
 const e=await fail(run({fetchImpl:async()=>{calls++;return{status:403,get url(){urls++;throw Error('Refused response URL must remain unread')},text(){reads++;throw Error('Refused body must remain unread')},body:{cancel(){cancels++;if(mode==='reject')return Promise.reject(Error('cleanup failure'));if(mode==='hang')return new Promise(()=>{})}}}},requestIntervalMs:0}))
 assert.equal(e.status,403);assert.equal(e.failureKind,'public_access_denied');assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1);assert.equal(urls,0)
})

test('caller already cancelled prevents native reads',async()=>{
 const c=control(),controller=new AbortController(),reason=Error('caller stopped');controller.abort(reason)
 assert.equal(await fail(run({...c,signal:controller.signal})),reason);assert.equal(c.calls.length,0)
})

test('noncooperative injected fetch cannot exceed the bounded source deadline',{timeout:4000},async()=>{
 const e=await fail(run({fetchImpl:()=>new Promise(()=>{}),timeoutMs:20,requestIntervalMs:0}));assert.match(e.message,/deadline/)
})

test('native audit callback receives an owned clone',async()=>{
 const c=control(),jobs=await run({...c,onNativeAudit:a=>{a.records.length=0;a.nativeEntryModels.careers.originalHTML='changed'}})
 assert.equal(jobs.nativeCollectionEvidence.records.length,20);assert.equal(jobs.nativeCollectionEvidence.nativeEntryModels.careers.originalHTML,html(packets[0]))
})

for(const asyncError of[false,true])test('audit cancellation reason takes priority over callback error: '+asyncError,async()=>{
 const c=control(),controller=new AbortController(),reason=Error('caller cancellation'),callbackError=Error('callback failed')
 const e=await fail(run({...c,signal:controller.signal,onNativeAudit:()=>{controller.abort(reason);if(asyncError)return Promise.reject(callbackError);throw callbackError}}));assert.equal(e,reason)
})

test('a noncancel audit callback failure preserves its identity',async()=>{
 const c=control(),reason=Error('observer failed');assert.equal(await fail(run({...c,onNativeAudit:()=>{throw reason}})),reason)
})
