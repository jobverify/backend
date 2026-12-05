import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,extractJobs,CAREERS_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const {packets:[packet]}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261129.json.gz',import.meta.url)))),bytes=Buffer.from(packet.bodyBase64,'base64'),html=bytes.toString('utf8'),sha=b=>createHash('sha256').update(b).digest('hex');assert.equal(sha(bytes),packet.bodySHA256)
function mutate(predicate,transform){const doc=readNativeDocument(html,{sourceRanges:true}),nodes=doc.nodes(predicate);assert.ok(nodes.length,'must mutate genuine native evidence');let result=html;for(const n of nodes.sort((a,b)=>b.sourceStart-a.sourceStart))result=result.slice(0,n.sourceStart)+transform(html.slice(n.sourceStart,n.sourceEnd),n)+result.slice(n.sourceEnd);return result}
function harness(changed=html,changes={}){const calls=[];return{calls,async run(options={}){const previous=globalThis.fetch,serve=async(url,init={})=>{calls.push(String(url));assert.deepEqual(calls,[CAREERS_URL],'No application, third-party or retry request');assert.equal(init.method||'GET','GET');const r=new Response(changed,{status:changes.status??200,headers:{'content-type':'text/html',...changes.headers}});Object.defineProperty(r,'url',{value:changes.finalUrl??packet.finalUrl});return r};globalThis.fetch=serve;try{return await run({fetchImpl:(...args)=>serve(...args),requestIntervalMs:0,...options})}finally{globalThis.fetch=previous}}}}
test('genuine native four-role source retains full criteria with no fabricated country, identity or application authority',async()=>{
 const h=harness();let audit;const jobs=await h.run({onAudit:a=>{audit=a}});assert.equal(jobs.length,4);assert.deepEqual(h.calls,[CAREERS_URL]);assert.ok(jobs.every(j=>j.country===null&&j.location===null&&j.city===null&&j.jobId===null&&j.requisitionId===null&&j.applyUrl===null&&j.link===null));assert.ok(jobs.every(j=>j.jobDescription?.length>500&&j.sourceNativeRoleHtml?.length>1000&&j.sourceDetailComplete===false&&j.lifecycleCleanupAllowed===false));assert.match(jobs[0].jobDescription,/5\+ years/);assert.match(jobs[1].jobDescription,/MAVLink/);assert.match(jobs[2].jobDescription,/ROS\/ROS2/);assert.match(jobs[3].jobDescription,/technical reports/);assert.equal(audit.nativeRoleObservations.length,4);assert.equal(audit.qualifiedIndiaJobs,0);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.applicationURLRead,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(readSourceObservationEvidence(jobs,'aero360dronixtechnologies').observedVacancyCount,4);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('exported extraction retains native complete panel text instead of the old first-paragraph fallback',()=>{
 const jobs=extractJobs(html);assert.equal(jobs.length,4);assert.ok(jobs.every(j=>j.country===null&&j.jobId===null&&!/Apply via the Aero360 careers page/.test(j.jobDescription||'')));assert.match(jobs[0].jobDescription,/Bachelor/);assert.match(jobs[1].jobDescription,/Preferred Skills/);assert.ok(jobs.every(j=>!/(?:Subscribe To Our Newsletter|marketing@aero360)/.test(j.jobDescription||'')))
})
test('the two page-level native targets remain unscoped observations without application reads or per-role promotion',async()=>{
 let audit;const jobs=await harness().run({onAudit:a=>{audit=a}});assert.equal(audit.sourceNativeUnscopedApplicationDeclarations.length,2);assert.match(audit.sourceNativeUnscopedApplicationDeclarations[0].href,/^https:\/\/www\.linkedin\.com\/posts\//);assert.equal(audit.sourceNativeUnscopedApplicationDeclarations[1].href,'https://forms.gle/ChBTXYX7JU1tS6ZW8');assert.ok(jobs.every(j=>j.applyUrl===null&&j.sourceNativeRoleApplicationDeclarations.length===0))
})
test('global company geography cannot become role-specific country or location',async()=>{
 const changed=html.replaceAll('Chennai','Toronto').replace('Copyright','India Canada Copyright'),jobs=await harness(changed).run();assert.equal(jobs.length,4);assert.ok(jobs.every(j=>j.location===null&&j.country===null&&j.city===null))
})
test('new role-scoped geographic statements stay raw and unqualified until reconciled by a native country contract',async()=>{
 const changed=mutate(n=>n.attrs.id==='elementor-tab-content-1461',raw=>raw.replace('>','><p>Location: Singapore</p>')),jobs=await harness(changed).run();assert.match(jobs[0].jobDescription,/Location: Singapore/);assert.equal(jobs[0].country,null);assert.equal(jobs[0].location,null);assert.ok(jobs[0].sourceNativeLocationStatements.some(s=>s.includes('Singapore')))
})
test('inert role items cannot supply a native title, criteria or inventory observation',async()=>{
 const doc=readNativeDocument(html,{sourceRanges:true}),item=doc.nodes(n=>doc.hasClass(n,'elementor-accordion-item'))[0],changed=html.slice(0,item.sourceStart)+'<template>'+html.slice(item.sourceStart,item.sourceEnd)+'</template>'+html.slice(item.sourceEnd),jobs=await harness(changed).run();assert.equal(jobs.length,3);assert.equal(readSourceObservationEvidence(jobs,'aero360dronixtechnologies').observedRecordCount,3);assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
})
test('wrong panel identity, duplicate IDs and missing native title cannot be silently joined or dropped',async()=>{
 const variants=[mutate(n=>n.attrs.id==='elementor-tab-content-1461',raw=>raw.replace('aria-labelledby="elementor-tab-title-1461"','aria-labelledby="elementor-tab-title-1462"')),mutate(n=>n.attrs.id==='elementor-tab-content-1461',raw=>raw+raw),mutate(n=>n.attrs.id==='elementor-tab-title-1461',raw=>raw.replace('Edtech Business Developement',''))]
 for(const changed of variants)await assert.rejects(harness(changed).run(),/Aero360 current native/)
})
test('an empty closed native criteria panel is retained without a generated description',async()=>{
 const changed=mutate(n=>n.attrs.id==='elementor-tab-content-1461',raw=>raw.slice(0,raw.indexOf('>')+1)+'</div>'),jobs=await harness(changed).run();assert.equal(jobs.length,4);assert.equal(jobs[0].jobDescription,null);assert.equal(jobs[0].sourceDetailComplete,false);assert.equal(jobs[0].country,null)
})
test('inert or foreign publisher identity and navigation changes remain fail-closed',async()=>{
 const variants=[mutate(n=>n.tag==='title',raw=>'<template>'+raw+'</template>'),mutate(n=>n.tag==='link'&&n.attrs.rel==='canonical',()=>'<link rel="canonical" href="https://other.example/careers/">'),html.replace('</head>','<base href="https://other.example/"></head>')]
 for(const changed of variants)await assert.rejects(harness(changed).run(),/Aero360 current native/)
})
test('metadata-free legacy controls cannot claim first-party or full inventory authority',async()=>{
 const jobs=await run({fetchText:async()=>html});assert.equal(jobs.length,4);assert.equal(readInventoryEvidence(jobs).firstParty,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.ok(jobs.every(j=>j.country===null&&j.jobId===null));assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a caller cap of zero preserves all four native observations and unknown company totals',async()=>{
 let audit;const jobs=await harness().run({maxJobs:0,onAudit:a=>{audit=a}});assert.equal(jobs.length,0);assert.equal(audit.nativeRoleObservations.length,4);assert.equal(readSourceObservationEvidence(jobs,'aero360dronixtechnologies').observedVacancyCount,4);assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('known denial metadata is retained before any native parsing or additional read',async()=>{
 const h=harness(html,{status:403});await assert.rejects(h.run(),error=>error.status===403&&error.abortRetries===true);assert.equal(h.calls.length,1)
})
test('audit sync throw and async rejection cannot replace caller cancellation',async()=>{
 for(const asynchronous of [false,true]){const h=harness(),caller=new AbortController(),reason=Object.freeze({caller:'Aero audit stop',asynchronous}),observer=Object.freeze({observer:'failure'});await assert.rejects(h.run({signal:caller.signal,onAudit:()=>{caller.abort(reason);if(asynchronous)return Promise.reject(observer);throw observer}}),error=>error===reason);assert.equal(h.calls.length,1)}
})
test('audit failures without cancellation retain identity and audit mutations cannot alter source evidence',async()=>{
 const reason=Object.freeze({observer:'Aero failure'});await assert.rejects(harness().run({onAudit:()=>{throw reason}}),error=>error===reason);const jobs=await harness().run({onAudit:a=>{a.nativeRoleObservations[0].country='India';a.lifecycleCleanupAllowed=true}});assert.equal(jobs[0].country,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
