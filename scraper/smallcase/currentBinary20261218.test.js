import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {descendants,literalFlight,flightDocument} from './binaryFlight20261218.js'
import {currentReader} from './currentRead20261120.js'

const originals=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-binary-20261218.json.gz',import.meta.url))))
const now=()=> '2026-12-18T20:00:00.000Z'
function replay(packets=structuredClone(originals),extra={}){
 let cursor=0
 const fetchImpl=async(url,options)=>{
  const p=packets[cursor++]
  assert.ok(p,'unexpected request '+url)
  assert.equal(url,p.requestedUrl)
  assert.equal(options.method,'GET')
  assert.equal(options.redirect,'manual')
  assert.equal(options.credentials,'omit')
  extra.onFetch?.(url,cursor)
  const response=new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers})
  Object.defineProperties(response,{url:{value:p.responseUrl},redirected:{value:p.redirected??false}})
  return extra.onResponse?.(response,p,cursor)??response
 }
 const {onFetch:_onFetch,onResponse:_onResponse,...options}=extra
 return{run:()=>run({fetchImpl,requestIntervalMs:0,now,...options}),count:()=>cursor}
}
function html(packets,index,change){
 const p=packets[index],old=Buffer.from(p.bodyBase64,'base64').toString(),value=change(old)
 assert.notEqual(value,old,'mutation must alter its original')
 p.bodyBase64=Buffer.from(value).toString('base64')
}
function replace(value,from,to){assert.ok(value.includes(from),'mutation target exists: '+from);return value.replaceAll(from,to)}
function flight(packets,index,change){html(packets,index,old=>{
 const nodes=descendants(readNativeDocument(old).nodes(n=>n.tag==='root')[0]).filter(n=>n.tag==='script'&&(n.raw??'').includes('self.__next_f'))
 const stream=nodes.flatMap(n=>literalFlight(n.raw)).join(''),next=change(stream)
 assert.notEqual(next,stream)
 let result=old
 for(const [i,n] of nodes.entries())result=result.replace('<script>'+n.raw+'</script>',i===0?'<script>self.__next_f.push('+JSON.stringify([1,next])+')</script>':'')
 return result
})}
function schema(packets,index,change){html(packets,index,old=>{
 const nodes=descendants(readNativeDocument(old).nodes(n=>n.tag==='root')[0]).filter(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')
 const node=nodes.find(n=>JSON.parse(n.raw)['@type']==='JobPosting'),data=JSON.parse(node.raw);change(data)
 return old.replace(node.raw,JSON.stringify(data))
})}
function ownRoleChange(packets,index,{module,media}){html(packets,index,original=>{
 const f=flightDocument(original),boundary=f.elements.find(e=>f.imports.get(e[1].slice(2))?.[0]===660678)
 const nodes=f.nodes.filter(n=>n.tag==='script'&&(n.raw??'').includes('self.__next_f'))
 let stream=nodes.flatMap(n=>literalFlight(n.raw)).join(''),result=original
 if(module){
  const element=f.elements.find(e=>f.imports.get(e[1].slice(2))?.[0]===module)
  const parent=module===236281?f.elements.find(e=>f.imports.get(e[1].slice(2))?.[0]===854235)[3].children[3]:element[3]
  const token=JSON.stringify(parent.children)
  assert.ok(stream.includes('"children":'+token),'The exact actual rendered children edge must exist')
  stream=stream.replace('"children":'+token,'"ignoredChildren":'+token)
 }else{
  const data=f.resolve(boundary[3].state).queries[0].state.data,reference=boundary[3].state.queries[0].state.data.description
  assert.match(reference,/^\$[a-f0-9]+$/)
  const marker=reference.slice(1)+':T',start=stream.indexOf(marker),comma=stream.indexOf(',',start)
  assert.ok(start>=0)
  const length=parseInt(stream.slice(start+marker.length,comma),16),bytes=Buffer.from(stream),prefix=Buffer.byteLength(stream.slice(0,comma+1))
  const before=bytes.subarray(prefix,prefix+length).toString(),next=before+media
  assert.equal(before,data.description)
  stream=Buffer.concat([Buffer.from(stream.slice(0,start)+marker+Buffer.byteLength(next).toString(16)+','),Buffer.from(next),bytes.subarray(prefix+length)]).toString()
  const node=f.nodes.find(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&JSON.parse(n.raw)['@type']==='JobPosting')
  const model=JSON.parse(node.raw);model.description=next;result=result.replace(node.raw,JSON.stringify(model))
 }
 for(const[i,node]of nodes.entries())result=result.replace('<script>'+node.raw+'</script>',i===0?'<script>self.__next_f.push('+JSON.stringify([1,stream])+')</script>':'')
 return result
})}

test('current own Binary migration returns fifteen reconciled full roles and excludes the talent community',async()=>{
 const source=replay(),jobs=await source.run()
 assert.equal(jobs.length,15,JSON.stringify(jobs.nativeCollectionEvidence.heldRoles))
 assert.equal(source.count(),originals.length)
 assert.equal(jobs.some(j=>j.jobId==='ygqkNcZ'),false)
 for(const job of jobs){
  assert.equal(job.country,'India')
  assert.equal(job.sourceNativeCountry,null)
  assert.equal(job.sourceCountryInferredFromCity,true)
  assert.equal(job.sourceDetailComplete,true)
  assert.equal(job.nativeRoleClosingReconciled,true)
  assert.ok(job.jobDescription.length>500)
  assert.ok(job.postingDate)
  assert.equal(job.lifecycleCleanupAllowed,false)
 }
 const evidence=readInventoryEvidence(jobs)
 assert.equal(evidence.listingComplete,false)
 assert.equal(evidence.lifecycleCleanupAllowed,false)
 assert.deepEqual(readSourceObservationEvidence(jobs,'smallcase'),{source:'smallcase',recordKind:'mixed',observedRecordCount:16,observedVacancyCount:15,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
})

for(const[label,index,css]of[
 ['stylesheet-hidden corporate careers anchor',0,'a[href="https://binary.so/case"]{display:none}'],
 ['stylesheet-hidden corporate ancestor',0,'body{opacity:0}'],
 ['stylesheet-hidden closing careers anchor',39,'a[href="https://binary.so/case"]{visibility:hidden}'],
])test('rejects '+label+' without success evidence',async()=>{
 const packets=structuredClone(originals)
 html(packets,index,s=>replace(s,'</head>','<style>'+css+'</style></head>'))
 let audits=0
 const source=replay(packets,{onAudit:()=>{audits++}})
 await assert.rejects(source.run())
 assert.equal(source.count(),index+1);assert.equal(audits,0)
})

for(const partial of[false,true])test('unreadable denied native body retains original status and '+(partial?'consumed bytes':'absence of body bytes'),async()=>{
 const packets=structuredClone(originals);packets[5].status=403
 const original=Buffer.from(packets[5].bodyBase64,'base64'),bodyFailure=Error('Denied response body unreadable')
 let acquisitions=0,reads=0,audits=0
 const source=replay(packets,{onAudit:()=>{audits++},onResponse:(response,_p,count)=>{
  if(count!==6)return response
  Object.defineProperty(response,'body',{value:{getReader(){
   acquisitions++
   if(!partial)throw bodyFailure
   return{async read(){if(reads++===0)return{done:false,value:original.subarray(0,16)};throw bodyFailure},async cancel(){},releaseLock(){}}
  },async cancel(){}}})
  return response
 }})
 await assert.rejects(source.run(),error=>{
  assert.equal(error.status,403);assert.equal(error.abortRetries,true);assert.equal(error.cause,bodyFailure)
  const receipt=error.nativeEvidence.originalResponses.at(-1)
  assert.equal(receipt.url,packets[5].responseUrl);assert.equal(receipt.status,403);assert.equal(receipt.redirected,false)
  assert.deepEqual(receipt.headers,Object.fromEntries(new Headers(packets[5].headers)))
  assert.equal(receipt.bodyComplete,false);assert.equal(receipt.bodyReadError,bodyFailure.message)
  if(partial){assert.equal(receipt.bytes,16);assert.equal(receipt.bodyBase64,original.subarray(0,16).toString('base64'));assert.equal(receipt.sha256,createHash('sha256').update(original.subarray(0,16)).digest('hex'))}
  else for(const key of['bytes','bodyBase64','sha256'])assert.equal(Object.hasOwn(receipt,key),false,'Unread bytes must not become fabricated empty body evidence')
  return true
 })
 assert.equal(source.count(),6);assert.equal(acquisitions,1);assert.equal(audits,0)
})

test('readable denied body retains its actual complete original bytes',async()=>{
 const packets=structuredClone(originals);packets[5].status=403
 const source=replay(packets)
 await assert.rejects(source.run(),error=>{
  assert.equal(error.status,403)
  const receipt=error.nativeEvidence.originalResponses.at(-1),bytes=Buffer.from(packets[5].bodyBase64,'base64')
  assert.equal(receipt.bodyComplete,true);assert.equal(receipt.bodyBase64,packets[5].bodyBase64)
  assert.equal(receipt.bytes,bytes.length);assert.equal(receipt.sha256,createHash('sha256').update(bytes).digest('hex'))
  return true
 })
 assert.equal(source.count(),6)
})

test('previously denied origin retains actual 403 status and makes no later request',async()=>{
 const url=originals[5].requestedUrl;let calls=0
 const io=currentReader([url],['https://binary.so'],{requestIntervalMs:0,fetchImpl:async()=>{calls++;return{url,redirected:false,status:403,headers:new Headers(originals[5].headers),body:{getReader(){throw Error('Denied response body unreadable')},async cancel(){}}}}})
 try{
  await assert.rejects(io.read(url),e=>e.status===403)
  await assert.rejects(io.read(url),e=>e.status===403)
  assert.equal(calls,1);assert.equal(io.receipts.length,1)
 }finally{io.close()}
})

test('opaque cancellation during denied body acquisition retains the exact caller reason',async()=>{
 const packets=structuredClone(originals);packets[5].status=403
 const controller=new AbortController(),reason=Object.freeze({kind:'cancel during known denial'})
 const source=replay(packets,{signal:controller.signal,onResponse:(response,_p,count)=>{
  if(count===6)Object.defineProperty(response,'body',{value:{getReader(){controller.abort(reason);throw reason},async cancel(){}}})
  return response
 }})
 await assert.rejects(source.run(),e=>e===reason)
 assert.equal(source.count(),6)
})

for(const module of[660678,854235,236281])test('holds native role disconnected from the actual '+module+' rendered children edge',async()=>{
 const packets=structuredClone(originals)
 for(const i of[4,20])ownRoleChange(packets,i,{module})
 const source=replay(packets),jobs=await source.run()
 assert.equal(source.count(),40);assert.equal(jobs.length,14)
 assert.equal(jobs.some(j=>j.jobId==='5Sa8ery'),false)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.sourceScopeComplete,false)
 assert.equal(audit.heldRoles.filter(h=>h.id==='5Sa8ery').length,2)
 for(const i of[4,20])assert.equal(audit.originalResponses[i].bodyBase64,packets[i].bodyBase64)
})

for(const[label,media]of[
 ['criteria image','<p><img src="https://other.example/mandatory-eligibility.png" alt="Additional mandatory eligibility requirements"></p>'],
 ['criteria audio','<p><audio src="https://other.example/mandatory-eligibility.mp3"></audio></p>'],
 ['criteria attachment','<p><a href="https://other.example/mandatory-eligibility.pdf">Additional mandatory eligibility requirements</a></p>'],
 ['criteria CSS image','<p style="background-image:url(https://other.example/mandatory-eligibility.png);height:600px">Additional mandatory eligibility requirements</p>'],
 ['criteria escaped CSS image',String.raw`<p style="background-image:\75rl(https://other.example/mandatory-eligibility.png)">Additional mandatory eligibility requirements</p>`],
 ['criteria image class','<p class="[background-image:url(https://other.example/mandatory-eligibility.png)]">Additional mandatory eligibility requirements</p>'],
 ['criteria media attribute reference','<p data-eligibility-image="https://other.example/mandatory-eligibility.png">Additional mandatory eligibility requirements</p>'],
 ['criteria image srcset','<p srcset="https://other.example/mandatory-eligibility.png 2x">Additional mandatory eligibility requirements</p>'],
 ['criteria object data','<object data="https://other.example/mandatory-eligibility.pdf">Additional mandatory eligibility requirements</object>'],
])test('holds uninspected '+label+' and retains both original role responses',async()=>{
 const packets=structuredClone(originals)
 for(const i of[4,20])ownRoleChange(packets,i,{media})
 const source=replay(packets),jobs=await source.run()
 assert.equal(source.count(),40);assert.equal(jobs.length,14);assert.equal(jobs.some(j=>j.jobId==='5Sa8ery'),false)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.heldRoles.filter(h=>h.id==='5Sa8ery'&&/criteria|media|markup/i.test(h.reason)).length,2)
 for(const i of[4,20])assert.equal(audit.originalResponses[i].bodyBase64,packets[i].bodyBase64)
})

for(const [label,change] of [
 ['foreign board handoff',s=>replace(s,'https://binary.so/case','https://binary.so/other')],
 ['hidden own career link',s=>replace(s,'href="https://binary.so/case"','hidden href="https://binary.so/case"')],
 ['extra inline navigation',s=>s+'<script>location.href="https://other.example/jobs"</script>'],
 ['extra recruiting frame',s=>s+'<iframe src="https://other.example/jobs"></iframe>'],
])test('rejects '+label+' before native requests',async()=>{
 const packets=structuredClone(originals);html(packets,0,change)
 const source=replay(packets)
 await assert.rejects(source.run())
 assert.equal(source.count(),1)
})

for(const [label,index,change] of [
 ['foreign native employer',1,s=>replace(s,'"pageName":"CASE Platforms"','"pageName":"Other Employer"')],
 ['authenticated native board',1,s=>replace(s,'"isTokenExist":false','"isTokenExist":true')],
 ['changed final board title',38,s=>replace(s,'"title":"Senior Brand Designer"','"title":"Other Brand Designer"')],
])test('rejects '+label,async()=>{
 const packets=structuredClone(originals);flight(packets,index,change)
 await assert.rejects(replay(packets).run())
})

for(const [label,change] of [
 ['closed native status',s=>replace(s,'"status":"PUBLISHED"','"status":"CLOSED"')],
 ['wrong page owner',s=>replace(s,'"pageHandle":"case"','"pageHandle":"other"')],
 ['foreign workplace',s=>replace(s,'"locations":["Bengaluru","Hybrid"]','"locations":["Singapore","Hybrid"]')],
 ['unbound query',s=>replace(s,'getFormFillingDetails','unrelatedQuery')],
 ['unpublished form',s=>replace(s,'"showOnPublicPage":true','"showOnPublicPage":false')],
])test('holds only the role with '+label,async()=>{
 const packets=structuredClone(originals)
 for(const index of [4,20])flight(packets,index,change)
 const jobs=await replay(packets).run()
 assert.equal(jobs.length,14)
 assert.equal(jobs.some(j=>j.jobId==='5Sa8ery'),false)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
})

test('holds a changed closing full description even when both closing native representations agree',async()=>{
 const packets=structuredClone(originals)
 html(packets,20,s=>replace(s,'capital markets','digital markets'))
 const jobs=await replay(packets).run()
 assert.equal(jobs.length,14)
 assert.ok(jobs.nativeCollectionEvidence.heldRoles.some(h=>h.id==='5Sa8ery'&&h.reason.includes('closing')))
})
test('holds foreign streamed country even with unchanged Bengaluru and publisher country',async()=>{
 const packets=structuredClone(originals)
 for(const i of [4,20])schema(packets,i,s=>{s.jobLocation[0].address.addressCountry='US'})
 assert.equal((await replay(packets).run()).length,14)
})
test('holds an expired streamed closing date',async()=>{
 const packets=structuredClone(originals)
 for(const i of [4,20])schema(packets,i,s=>{s.validThrough='2026-01-01T00:00:00Z'})
 assert.equal((await replay(packets).run()).length,14)
})
test('holds a visible page-wide closed publication banner',async()=>{
 const packets=structuredClone(originals)
 for(const i of [4,20])html(packets,i,s=>s+'<p>This job is closed and no longer accepting applications.</p>')
 assert.equal((await replay(packets).run()).length,14)
})
test('changed owning program bytes reject before role requests',async()=>{
 const packets=structuredClone(originals);html(packets,2,s=>s+'\n/* changed */')
 const source=replay(packets);await assert.rejects(source.run(),/program changed/);assert.equal(source.count(),3)
})
test('closing business-program change rejects successful inventory audit',async()=>{
 const packets=structuredClone(originals);html(packets,36,s=>s+'\n/* changed */')
 let audit=false;const source=replay(packets,{onAudit:()=>{audit=true}})
 await assert.rejects(source.run(),/program changed/);assert.equal(audit,false)
})
for(const status of [403,429])test('stops at original native '+status+' and never claims a zero',async()=>{
 const packets=structuredClone(originals);packets[5].status=status
 const source=replay(packets);await assert.rejects(source.run(),new RegExp('HTTP '+status));assert.equal(source.count(),6)
})
test('finite request cap includes the original corporate read',async()=>{
 const source=replay(undefined,{maxRequests:3});await assert.rejects(source.run(),/budget exhausted/);assert.equal(source.count(),3)
})
test('caller zero cap makes no requests and cannot certify an empty board',async()=>{
 const source=replay(undefined,{maxJobs:0}),jobs=await source.run()
 assert.equal(source.count(),0);assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('caller result cap retains full native observation counts',async()=>{
 const jobs=await replay(undefined,{maxJobs:2}).run()
 assert.equal(jobs.length,2);assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,16)
 assert.ok(jobs.nativeCollectionEvidence.heldRoles.some(h=>h.reason==='caller result cap'))
})
test('exact frozen caller cancellation reason survives final audit',async()=>{
 const controller=new AbortController(),reason=Object.freeze({kind:'caller cancellation'})
 const source=replay(undefined,{signal:controller.signal,onAudit:()=>controller.abort(reason)})
 await assert.rejects(source.run(),error=>error===reason)
})
test('monotonic source deadline detects a fetch that blocks timer delivery',async()=>{
 let audited=false
 const source=replay(undefined,{sourceTimeoutMs:30,onFetch:()=>{const until=performance.now()+60;while(performance.now()<until){/* Simulate synchronous fetch work. */}},onAudit:()=>{audited=true}})
 await assert.rejects(source.run(),e=>e.name==='TimeoutError');assert.ok(source.count()<=1);assert.equal(audited,false)
})
