import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {wholeHeldModel} from './currentModels20261117.js'
import {currentDetailedVacancies,qualifyCurrentDetails} from './currentDetails20261206.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-discovery-20261219.json.gz',import.meta.url))))
const ROOT='https://zeoncharging.com/',BDE=ROOT+'careers/business-development-executive-bde-186007'
const packet=url=>{const p=capture.responses.find(p=>p.url===url);assert.ok(p,'Genuine declared response: '+url);return p}
const page=url=>({url,text:Buffer.from(packet(url).bodyBase64,'base64').toString()})
const prefix=change=>{const calls=[],stop=Error('reached declared current careers after corporate qualification')
 return{calls,stop,fetchImpl:async(url,init)=>{calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');if(url===ROOT+'careers')throw stop;const p=packet(url),text=change?.(page(url).text,url)??page(url).text;return Object.defineProperty(new Response(text,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})}}
}
test('genuine current publisher font/style deployment admits its exact declared corporate prefix',async()=>{
 const io=prefix();await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),error=>error===io.stop)
 assert.deepEqual(io.calls,['https://zeonelectric.in/',ROOT,ROOT+'about_us',ROOT+'contact_us',ROOT+'careers'])
})
test('the new profile programme carriers match their actual original declarations before application identity reads',async()=>{
 const stop=Error('reached next genuinely declared application identity'),calls=[]
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(url===ROOT+'forms/apply_job?job_id=186005')throw stop
  const p=packet(url);return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}),error=>error===stop)
 assert.equal(calls.length,15)
})
test('true inert templates do not declare an additional live corporate inventory',async()=>{
 const io=prefix((html,url)=>url===ROOT?html.replace('</body>','<template><iframe src="https://other.invalid/jobs"></iframe><a href="https://other.invalid/team">Open positions</a></template></body>'):html)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),error=>error===io.stop);assert.equal(io.calls.length,5)
})
for(const[name,change]of[
 ['unknown resource hint',html=>html.replaceAll('0hheapthgnlol.css','unknown-criteria.css')],
 ['hidden foreign frame',html=>html.replace('</body>','<iframe hidden src="https://other.invalid/jobs"></iframe></body>')],
 ['new active handler',html=>html.replace('<body','<body onload="window.extraRecruiting=true"')],
 ['new recruiting handoff',html=>html.replace('</body>','<a href="https://other.invalid/team">Open positions</a></body>')],
])test('new current authority preserves a hold for '+name,async()=>{
 let changed=false;const io=prefix((html,url)=>{if(url!==ROOT)return html;const result=change(html);assert.notEqual(result,html);changed=true;return result})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/corporate|authority|native/);assert.equal(changed,true);assert.equal(io.calls.length,2)
})
async function observedBDE(change){
 const listing=page(ROOT+'careers'),io={read:async url=>page(url)},collected=await currentDetailedVacancies(io,listing),record=structuredClone(collected.records.find(r=>r.sourceUrl===BDE))
 assert.ok(record);change?.(record.originalSchema)
 const formPage=page(record.applyUrl),doc=readNativeDocument(formPage.text),form=doc.nodes(n=>n.tag==='form');assert.equal(form.length,1)
 const model={documents:[wholeHeldModel(page(ROOT+'about_us'))],records:[record],details:[wholeHeldModel(page(BDE))],applications:[{nativeId:record.nativeId,originalApplicationForm:form[0]}]}
 return{...qualifyCurrentDetails(model,structuredClone(model)),record}
}
test('actual new BDE Candidate Requirements retain full criteria and explicit six-state India scope',async()=>{
 const result=await observedBDE();assert.equal(result.jobs.length,1);assert.equal(result.heldRecords.length,0);const job=result.jobs[0]
 assert.equal(job.nativeId,'186007');assert.equal(job.city,null);assert.equal(job.country,'India');assert.equal(job.postingDate,'2026-12-16');assert.equal(job.sourceDescription,job.originalSchema.description)
 assert.match(job.sourceDescription,/<h3>Candidate Requirements<\/h3>/);assert.match(job.sourceDescription,/Willingness to travel: 75%/);assert.equal(job.nativeJobPosting.jobLocation.length,6);assert.equal(job.sourceApplicationQualified,false)
})
for(const[name,change]of[
 ['unknown requirements heading',s=>{s.description=s.description.replace('Candidate Requirements','Information available on request')}],
 ['contradictory country',s=>{s.jobLocation[0].address.addressCountry='US'}],
 ['impossible posting calendar date',s=>{s.datePosted='2026-11-31'}],
])test('new BDE independent qualification holds '+name,async()=>{const result=await observedBDE(change);assert.equal(result.jobs.length,0);assert.equal(result.heldRecords.length,1);assert.equal(result.heldRecords[0].nativeId,'186007')})

for(const[name,payload]of[
 ['unread image','<p><img src="https://other.invalid/mandatory.png" alt="Additional eligibility requirements"></p>'],
 ['unread CSS media','<p style="background-image:url(https://other.invalid/mandatory.png)">Additional eligibility requirements</p>'],
])test('complete new-role criteria hold '+name+' even with a previously recognized heading',async()=>{
 const result=await observedBDE(s=>{s.description=s.description.replace('Candidate Requirements','Requirements')+payload})
 assert.equal(result.jobs.length,0);assert.equal(result.heldRecords.length,1);assert.ok(result.heldRecords[0].originalSchema.description.includes(payload))
})
test('a CSS-hidden current detail article cannot qualify full visible role criteria',async()=>{
 const io={read:async url=>{const result=page(url);if(url===BDE){const changed=result.text.replace('<article','<article style="display:none!important"');assert.notEqual(changed,result.text);result.text=changed}return result}}
 await assert.rejects(currentDetailedVacancies(io,page(ROOT+'careers')),/detail document identity|criteria correspondence/)
})

const registered=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-registered-20261219.json.gz',import.meta.url))))
function fullReplay(change){const rounds=new Map(),calls=[];return{calls,fetchImpl:async(url,init)=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
 const round=(rounds.get(url)??0)+1;rounds.set(url,round);calls.push(url);const rows=registered.packets.filter(p=>p.url===url),p=rows[Math.min(round-1,rows.length-1)];assert.ok(p,'No uncaptured URL '+url)
 const original=Buffer.from(p.bodyBase64,'base64').toString(),text=change?.(original,url,round)??original
 return Object.defineProperty(new Response(text,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
}}}
test('genuine current opening and closing recover all four whole roles and retain 36 original entities',async()=>{
 const io=fullReplay(),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0});assert.equal(io.calls.length,36);assert.deepEqual(jobs.map(j=>j.nativeId),['186007','186005','186006','186003'])
 assert.equal(jobs.nativeCollectionEvidence.observedOriginals.length,36);assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,4);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.jobDescription,job.nativeJobPosting.description);assert.equal(job.applicationSubmitted,false);assert.equal(job.sourceApplicationQualified,false)}
})
for(const[name,payload]of[
 ['hidden original recruiting frame','<iframe hidden src="https://other.invalid/jobs"></iframe>'],
 ['unknown active classic programme','<script>window.otherHiringInventory=true</script>'],
 ['unknown event handler','<img hidden src="x" onerror="window.otherHiringInventory=true">'],
 ['ordinary-url Open roles handoff','<a href="https://other.invalid/team">Open roles</a>'],
])test('new current native surface holds '+name+' before following details',async()=>{
 const io=fullReplay((html,url)=>url===ROOT+'careers'?html.replace('</body>',payload+'</body>'):html)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/native|scope|authority|carrier/);assert.equal(io.calls.length,5)
})
test('a true inert native template preserves the genuine four-role inventory',async()=>{
 const io=fullReplay((html,url)=>url===ROOT+'careers'?html.replace('</body>','<template><iframe src="https://other.invalid/jobs"></iframe><script>window.otherHiringInventory=true</script></template></body>'):html)
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0});assert.equal(jobs.length,4);assert.equal(io.calls.length,36)
})
for(const[name,change]of[
 ['mixed explicit countries',s=>{s.jobLocation[0].address.addressCountry='US'}],
 ['unread criteria image',s=>{s.description+='<p><img src="https://other.invalid/mandatory.png" alt="Additional eligibility requirements"></p>'}],
])test('whole registered collection holds only the affected BDE for '+name,async()=>{
 const io=fullReplay((html,url)=>{if(url!==BDE)return html;let changed=0;const result=html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,(whole,start,json,end)=>{const value=JSON.parse(json);for(const schema of[value].flat())if(schema['@type']==='JobPosting'){change(schema);changed++}return start+JSON.stringify(value)+end});assert.equal(changed,1);return result})
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0});assert.deepEqual(jobs.map(j=>j.nativeId),['186005','186006','186003']);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1);assert.equal(jobs.nativeCollectionEvidence.heldRecords[0].nativeId,'186007')
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(jobs.nativeCollectionEvidence.observedOriginals.length,36)
})
for(const status of[401,403,429])test('late native HTTP '+status+' stops before body acquisition or follow-up reads',async()=>{
 const io=fullReplay();let bodyReads=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const original=await io.fetchImpl(url,init);if(url!==BDE)return original;const response=new Response('Denied',{status,headers:{'content-type':'text/html'}});Object.defineProperties(response,{url:{value:url},body:{value:{getReader(){bodyReads++;throw Error('Denied entity must not be acquired')},cancel:async()=>{}}}});return response}}),error=>error.status===status&&error.failureKind==='blocked_or_access_denied')
 assert.equal(io.calls.length,6);assert.equal(bodyReads,0)
})
test('an opaque frozen caller cancellation wins against non-cooperative native fetch',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'zeon-current-caller'});let calls=0
 const pending=run({signal:caller.signal,requestIntervalMs:0,fetchImpl:()=>{calls++;return new Promise(()=>{})}}),timer=setTimeout(()=>caller.abort(reason),5)
 try{await assert.rejects(pending,error=>error===reason);assert.equal(calls,1)}finally{clearTimeout(timer)}
})
for(const[open,close]of[['<math>','</math>'],['<svg><foreignObject>','</foreignObject></svg>']]){
 test('a foreign-context corporate template is not assumed to be inert HTML: '+open,async()=>{
  const io=prefix((html,url)=>url===ROOT?html.replace('</body>',open+'<template><iframe src="https://other.invalid/jobs"></iframe></template>'+close+'</body>'):html)
  await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),error=>error!==io.stop);assert.equal(io.calls.length,2)
 })
 test('a foreign-context native template must hold original scope: '+open,async()=>{
  const io=fullReplay((html,url)=>url===ROOT+'careers'?html.replace('</body>',open+'<template><iframe src="https://other.invalid/jobs"></iframe></template>'+close+'</body>'):html)
  await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/native|authority|context|carrier/);assert.equal(io.calls.length,5)
 })
}
test('registered current results retain the full native audit while separating board proof from company observations',async()=>{
 const provider=getScraperCatalog().find(p=>p.source==='zeoncharging'),io=fullReplay(),jobs=await createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 const audit=Object.getOwnPropertyDescriptor(jobs,'nativeCollectionEvidence')?.value;assert.ok(audit,'Registry must retain the complete source-owned audit')
 assert.equal(audit.observedOriginals.length,36);assert.equal(audit.observedVacancyCount,4);assert.equal(audit.publicInventoryComplete,true);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.browserEquivalenceComplete,false)
 const observations=readSourceObservationEvidence(jobs,'zeoncharging');assert.equal(observations.observedVacancyCount,4);assert.equal(observations.sourceScopeComplete,false)
 for(const job of jobs){assert.equal(job.publicInventoryComplete,true);assert.equal(job.sourceListingComplete,true);assert.equal(job.sourceScopeComplete,true);assert.equal(job.criteriaBrowserEquivalenceComplete,false)}
 assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
