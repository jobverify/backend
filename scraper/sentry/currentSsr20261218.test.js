import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-ssr-20261218.json.gz',import.meta.url))))
async function replay(change=()=>{},options={}){
 const packets=structuredClone(original.packets).map(p=>({...p,body:Buffer.from(p.bodyBase64,'base64').toString()}))
 change(packets)
 const calls=[],audits=[],groups=new Map()
 for(const p of packets){const g=groups.get(p.requestedUrl)??[];g.push(p);groups.set(p.requestedUrl,g)}
 try{
  const jobs=await run({now:original.capturedAt,requestTimeoutMs:2000,totalBudgetMs:10000,onAudit:a=>audits.push(a),fetchImpl:async(input,init)=>{
   const url=String(input);calls.push(url)
   const packet=groups.get(url)?.shift();assert.ok(packet,'Uncaptured request: '+url)
   assert.equal(init.method??'GET','GET');assert.equal(init.redirect,'manual')
   return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseUrl})
  },...options})
  return{jobs,calls,audits,remaining:[...groups.values()].flat()}
 }catch(error){return{error,calls,audits,remaining:[...groups.values()].flat()}}
}
test('current genuine SSR inventory reconciles all 38 native records without a zero or scope claim',async()=>{
 for(const p of original.packets)assert.equal(createHash('sha256').update(Buffer.from(p.bodyBase64,'base64')).digest('hex'),p.bodySha256)
 const result=await replay();assert.ifError(result.error)
 assert.equal(result.calls.length,10);assert.equal(result.remaining.length,0)
 assert.equal(result.jobs.length,0)
 assert.equal(readSourceObservationEvidence(result.jobs,'sentry').observedRecordCount,38)
 assert.equal(readInventoryEvidence(result.jobs).status,'discovery-only')
 assert.equal(sourceLifecycleCleanupForbidden(result.jobs),true)
 const audit=result.jobs.nativeCollectionEvidence
 assert.equal(audit.sourceScopeComplete,false)
 assert.equal(audit.closingInventoryAndCriteriaMatch,true)
 assert.deepEqual(audit.nativeRecords,JSON.parse(Buffer.from(original.packets[4].bodyBase64,'base64')).jobs)
 assert.deepEqual(audit.opening.binding.employmentType,{authored:'Full time',native:'FullTime'})
 assert.deepEqual(audit.closing.binding.employmentType,{authored:'Full time',native:'FullTime'})
 assert.ok(audit.unresolvedCountryRoleIds.length>=1)
 assert.equal(result.audits.length,1)
})

for(const[name,authored,native]of[
 ['stable contradictory authored employment type','Contract','FullTime'],
 ['unknown authored employment type','Unreviewed engagement','FullTime'],
 ['unknown native employment type','Full time','UnreviewedEngagement'],
 ['matching but unreviewed employment type','Contract','Contract'],
])test('current SSR rejects '+name,async()=>{
 const result=await replay(p=>{
  for(const i of[3,5]){
   const before=p[i].body
   p[i].body=p[i].body.replace('Full time',authored)
   if(authored!=='Full time')assert.notEqual(p[i].body,before,'Mutation must hit the actual authored employment label')
  }
  for(const i of[4,9]){
   const payload=JSON.parse(p[i].body)
   const roleId=new URL(p[3].requestedUrl).pathname.split('/').filter(Boolean).at(-1)
   const record=payload.jobs.find(r=>r.id===roleId)
   assert.ok(record,'The native mutation must target the actual observed own-role identity')
   assert.equal(record.employmentType,'FullTime')
   record.employmentType=native;p[i].body=JSON.stringify(payload)
  }
 })
 assert.match(result.error?.message??'',/employment type/i)
 assert.equal(result.jobs,undefined)
 assert.equal(result.audits.length,0,'Contradictory or unreviewed criteria must not publish a success audit')
})

for(const[name,change,pattern]of[
 ['foreign canonical employer',p=>{p[0].body=p[0].body.replace(/<link\b(?=[^>]*\brel="canonical")[^>]*>/,tag=>tag.replace('https://sentry.io/careers/','https://other.example/careers/'))},/canonical/i],
 ['hidden native row',p=>{p[0].body=p[0].body.replace('data-job-row','hidden data-job-row')},/hidden|row/i],
 ['a preselected filter',p=>{p[0].body=p[0].body.replace('type="checkbox"','type="checkbox" checked')},/filter/i],
 ['changed complete filter module',p=>{p[1].body+=';location.href="https://other.example/jobs"'},/program/i],
 ['foreign own-role tenant',p=>{p[3].body=p[3].body.replaceAll('jobs.ashbyhq.com/sentry/','jobs.ashbyhq.com/other/')},/handoff|employer/i],
 ['extra own-role authored criteria',p=>{p[3].body=p[3].body.replace('</article>','<p>Additional mandatory qualification</p></article>')},/criteria/i],
 ['changed opening own-role header worksite',p=>{p[3].body=p[3].body.replace('New York City, New York','Bengaluru, India')},/worksite|header/i],
 ['changed closing own-role header worksite',p=>{p[5].body=p[5].body.replace('New York City, New York','Bengaluru, India')},/worksite|header|closing/i],
 ['changed opening own-role sidebar worksite',p=>{p[3].body=p[3].body.replaceAll('New York City, New York','Bengaluru, India')},/worksite|header/i],
 ['visible closed role status outside article',p=>{p[3].body=p[3].body.replace('</article>','</article><p>This position has been filled. We are no longer accepting applications.</p>')},/publication|closed/i],
 ['closing closed role status outside article',p=>{p[5].body=p[5].body.replace('</article>','</article><p>This role is closed.</p>')},/publication|closed/i],
 ['additional corporate recruiting iframe',p=>{p[0].body=p[0].body.replace('</main>','<iframe title="Current openings" src="https://other.example/jobs"></iframe></main>')},/declaration|context|frame/i],
 ['additional closing corporate recruiting iframe',p=>{p[8].body=p[8].body.replace('</main>','<iframe title="Current openings" src="https://other.example/jobs"></iframe></main>')},/declaration|context|frame/i],
 ['additional corporate inline recruiting redirect',p=>{p[0].body=p[0].body.replace('</main>','<script>location.href="https://other.example/jobs"</script></main>')},/program|context|declaration/i],
 ['modified known corporate inline programme',p=>{p[0].body=p[0].body.replace('const EVENT_CLASS_PREFIX', 'location.href="https://other.example/jobs";const EVENT_CLASS_PREFIX')},/program|context|declaration/i],
 ['additional own-role inline recruiting redirect',p=>{p[3].body=p[3].body.replace('</main>','<script>location.href="https://other.example/jobs"</script></main>')},/program|context|declaration/i],
 ['changed declared global programme',p=>{p[0].body=p[0].body.replace('/_astro/page.RsF_SI-d.js','/_astro/page.unreviewed.js')},/program|context|declaration/i],
 ['corporate recruiting meta refresh',p=>{p[0].body=p[0].body.replace('</head>','<meta http-equiv="refresh" content="0;url=https://other.example/jobs"></head>')},/program|context|declaration/i],
 ['corporate inline recruiting handler',p=>{p[0].body=p[0].body.replace('data-teams-filters','onclick="location.href=\'https://other.example/jobs\'" data-teams-filters')},/program|context|declaration/i],
 ['changed closing corporate title',p=>{p[8].body=p[8].body.replace('Senior Technical Customer Success Manager','Different role title')},/role|closing/i],
 ['changed closing native full criteria',p=>{const j=JSON.parse(p[9].body);j.jobs[0].descriptionHtml+='<p>Additional qualification</p>';p[9].body=JSON.stringify(j)},/closing/i],
 ['missing closing native role',p=>{const j=JSON.parse(p[9].body);j.jobs.pop();p[9].body=JSON.stringify(j)},/count|closing/i],
])test('current SSR rejects '+name,async()=>{
 const result=await replay(p=>{const before=p.map(v=>v.body);change(p);assert.ok(p.some((v,i)=>v.body!==before[i]),'Mutation must hit actual publisher bytes')})
 assert.ok(result.error);assert.match(result.error.message,pattern)
 assert.equal(result.audits.length,0,'Rejected evidence must not publish a success audit')
})

test('bounded CSP nonces may independently vary without changing the reviewed declaration context',async()=>{
 const result=await replay(p=>{for(const i of[0,3,5,8])p[i].body=p[i].body.replace(/nonce="[^"]+"/g,`nonce="${'N'.repeat(32)}"`)})
 assert.ifError(result.error);assert.equal(result.calls.length,10);assert.equal(result.remaining.length,0)
 assert.equal(result.jobs.nativeCollectionEvidence.closingInventoryAndCriteriaMatch,true)
})

for(const country of ['ZZ','India'])test('native '+country+' does not turn a foreign corporate worksite into a qualified India job',async()=>{
 let id
 const result=await replay(p=>{for(const index of[4,9]){const j=JSON.parse(p[index].body);id=j.jobs[0].id;j.jobs[0].address.postalAddress.addressCountry=country;p[index].body=JSON.stringify(j)}})
 assert.ifError(result.error);assert.equal(result.jobs.length,0);assert.equal(result.remaining.length,0)
 assert.equal(sourceLifecycleCleanupForbidden(result.jobs),true)
 if(country==='ZZ')assert.ok(result.jobs.nativeCollectionEvidence.unresolvedCountryRoleIds.includes(id))
 else assert.ok(result.jobs.nativeCollectionEvidence.qualificationIssues.some(i=>i.id===id&&i.reason==='corporate-typed-India-worksite-unqualified'))
})

for(const status of[403,429])test('late native '+status+' stops without retry or success evidence',async()=>{
 const result=await replay(p=>{p[9].status=status;p[9].body='Denied'})
 assert.ok(result.error);assert.match(result.error.message,new RegExp(String(status)))
 assert.equal(result.calls.length,10);assert.equal(result.remaining.length,0);assert.equal(result.jobs,undefined)
})

test('caller request cap includes the initial corporate read',async()=>{
 const result=await replay(()=>{},{maxRequests:9})
 assert.match(result.error?.message??'',/request count budget/);assert.equal(result.calls.length,9)
})

test('opaque caller cancellation remains the exact reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'cancelled'})
 const result=await replay(()=>{},{signal:controller.signal,fetchImpl:async()=>{controller.abort(reason);return new Promise(()=>{})}})
 assert.equal(result.error,reason)
})

test('synchronous response work cannot overrun the original total deadline',async()=>{
 let calls=0
 const result=await replay(()=>{},{totalBudgetMs:10,fetchImpl:async()=>{
  calls++;const until=performance.now()+25;while(performance.now()<until){/* Simulate synchronous response work exceeding the caller deadline. */}
  const p=original.packets[0]
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:200,headers:p.headers}),'url',{value:p.responseUrl})
 }})
 assert.equal(result.error?.name,'TimeoutError');assert.equal(calls,1)
})
