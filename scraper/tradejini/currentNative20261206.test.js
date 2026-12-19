import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const packets=fixture.parts.flatMap(part=>part.packets)
const LIST='https://www.tradejini.com/api/jobs?status=open'
const rows=JSON.parse(packets.find(p=>p.url===LIST).body)
const detailURL=row=>'https://www.tradejini.com/api/jobs/'+row.slug
const PAGE='https://www.tradejini.com/careers',LIST_PAGE=PAGE+'/open-positions'
const LIST_CLIENT=fixture.parts.find(p=>p.label==='declared-clients').packets.find(p=>p.url.includes('/open-positions/')).url
const DETAIL_CLIENT=fixture.parts.find(p=>p.label==='detail-clients').packets.find(p=>p.url.includes('/page-')).url
const CONTACT='https://www.tradejini.com/contactus'
const MAP=fixture.parts.find(p=>p.label==='declared-contact-clients').packets.find(p=>p.url.includes('google.com/maps/embed')).url

function transport(change=body=>body){
 const seen=[]
 const fetchImpl=async(url,options={})=>{
  assert.equal(options.method||'GET','GET','only public GETs are permitted')
  const packet=packets.find(p=>p.url===String(url));assert.ok(packet,'undeclared read: '+url)
  seen.push(String(url));const value=change(packet.body,String(url),seen.filter(u=>u===String(url)).length)
  const response=new Response(typeof value==='string'?value:value.body,{status:typeof value==='string'?200:value.status})
  Object.defineProperty(response,'url',{value:String(url)});return response
 }
 return {seen,fetchImpl}
}
async function replay(change,options={}){
 const request=transport(change),previous=globalThis.fetch;globalThis.fetch=request.fetchImpl
 try{return {jobs:await run({fetchImpl:request.fetchImpl,...options}),seen:request.seen}}finally{globalThis.fetch=previous}
}

test('current declared native inventory recovers three jobs using the exact declared office/map while preserving native country absence and the past walk-in hold',async()=>{
 const {jobs,seen}=await replay()
 assert.equal(jobs.nativeCollectionEvidence?.nativeInventoryCount,4)
 assert.equal(jobs.nativeCollectionEvidence.recoveredRecords.length,4,JSON.stringify(jobs.nativeCollectionEvidence.heldRecords))
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
 assert.equal(jobs.length,3)
 assert.equal(readInventoryEvidence(jobs).status,'discovery-only')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 for(const record of jobs.nativeCollectionEvidence.recoveredRecords){
  assert.equal(record.sourceNativeCountry,null);assert.equal(record.postingDate,null)
  assert.equal(record.country,'India');assert.equal(record.sourceCountryEvidence.inferred,true)
  assert.equal(record.sourceCountryEvidence.mapState,'Karnataka');assert.equal(record.sourceCountryEvidence.postalCode,'560011')
  assert.equal(record.sourceDetailComplete,true);assert.ok(record.description.length>1000)
 }
 assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords[0].conditions,['past-walk-in-date-conflicts-with-native-open-status'])
 assert.equal(seen.filter(url=>url===LIST).length,2)
 assert.ok(rows.every(row=>seen.includes(detailURL(row))))
 assert.equal(seen.filter(url=>url===MAP).length,1)
 for(const job of jobs){assert.equal(job.sourceNativeCountry,null);assert.equal(job.sourceCountryEvidence.kind,'current-employer-office-and-declared-map-city-state-postal-match');assert.equal(job.sourceCountryEvidence.mapURL,MAP)}
})

const withIndia=(body,url)=>{
 if(url===LIST)return JSON.stringify(JSON.parse(body).map(row=>({...row,location:'Bangalore, India'})))
 if(url.startsWith('https://www.tradejini.com/api/jobs/'))return JSON.stringify({...JSON.parse(body),location:'Bangalore, India'})
 return body
}

test('an explicit native location country qualifies three roles without inventing dates; the past walk-in stays held',async()=>{
 const {jobs}=await replay(withIndia)
 assert.equal(jobs.length,3);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
 for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.sourceNativeCountry,'India');assert.equal(job.postingDate,null);assert.equal(job.closingDate,null);assert.ok(job.sourceDateEvidence.createdAt);assert.equal(job.sourceDateEvidence.meaning,'native storage timestamps; neither is displayed or declared as a posting date')}
 assert.equal(readInventoryEvidence(jobs).status,'discovery-only');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords[0].conditions,['past-walk-in-date-conflicts-with-native-open-status'])
})

test('a fully reconciled explicit India inventory can complete without a posting date',async()=>{
 const {jobs}=await replay((body,url)=>url===LIST?JSON.stringify(JSON.parse(withIndia(body,url)).slice(0,3)):withIndia(body,url))
 assert.equal(jobs.length,3);assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,0)
})

test('only a successful unfiltered empty array and matching closing read qualify zero',async()=>{
 const {jobs,seen}=await replay((body,url)=>url===LIST?'[]':body)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,0)
 assert.equal(readInventoryEvidence(jobs).status,'verified-empty');assert.equal(readInventoryEvidence(jobs).reportedTotal,0)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false);assert.equal(seen.filter(url=>url===LIST).length,2)
})

for(const [label,value] of [['shell','<html>No vacancies open at the moment</html>'],['error object','{"error":"database unavailable"}'],['pagination envelope','{"jobs":[],"nextPage":2}']])test('rejects '+label+' in place of a successful native list',async()=>{
 await assert.rejects(replay((body,url)=>url===LIST?value:body),/native inventory/)
})

test('rejects duplicate native role identities',async()=>{
 await assert.rejects(replay((body,url)=>url===LIST?JSON.stringify([rows[0],rows[0]]):body),/duplicate native/)
})

test('rejects a native record that is not open',async()=>{
 await assert.rejects(replay((body,url)=>url===LIST?JSON.stringify([{...rows[0],status:'closed'}]):body),/open status/)
})

test('changed closing inventory cannot be treated as complete or zero',async()=>{
 await assert.rejects(replay((body,url,count)=>url===LIST&&count===2?'[]':body),/closing native inventory changed/)
})

for(const [label,url] of [['listing',LIST_CLIENT],['detail',DETAIL_CLIENT]])test('changed '+label+' controller stops before later native requests',async()=>{
 const request=transport((body,target)=>target===url?body+'\n// current changed implementation':body)
 await assert.rejects(run({fetchImpl:request.fetchImpl}),/unreviewed.*controller/)
 assert.equal(request.seen.at(-1),url);assert.equal(request.seen.filter(u=>u===url).length,1)
})

for(const status of [403,429])for(const url of [LIST,detailURL(rows[0]),DETAIL_CLIENT,MAP])test('HTTP '+status+' at '+url+' stops all later reads',async()=>{
 const request=transport((body,target)=>target===url?{body:'Access unavailable',status}:body)
 await assert.rejects(run({fetchImpl:request.fetchImpl}),error=>error.status===status&&error.abortRetries===true)
 assert.equal(request.seen.at(-1),url);assert.equal(request.seen.filter(u=>u===url).length,1)
})

test('detail/listing identity mismatch is held while other records remain observable',async()=>{
 const {jobs}=await replay((body,url)=>url===detailURL(rows[0])?JSON.stringify({...JSON.parse(body),title:'Different native role'}):body)
 assert.equal(jobs.nativeCollectionEvidence.recoveredRecords.length,3)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].conditions[0],/identity differs/)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('changed detail status is held and cannot become an active role',async()=>{
 const {jobs}=await replay((body,url)=>url===detailURL(rows[0])?JSON.stringify({...JSON.parse(body),status:'closed'}):body)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].conditions[0],/status or full content differs/)
})

test('an empty criteria heading cannot borrow requirements from the following benefits section',async()=>{
 const truncated='A complete introduction describing the work and responsibilities. '.repeat(12)+'\n### Requirements\n\n### Benefits\n- Extensive benefits and support in the office.\n- Friendly colleagues and generous leave policies.\n- A comfortable and supportive office environment.'
 const change=(body,url)=>{
  if(url===LIST)return JSON.stringify(JSON.parse(body).map((row,index)=>index===0?{...row,jobInfo:truncated}:row))
  if(url===detailURL(rows[0]))return JSON.stringify({...JSON.parse(body),jobInfo:truncated,jobContent:truncated})
  return body
 }
 const {jobs}=await replay(change)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].conditions[0],/criteria are incomplete/)
 assert.equal(jobs.nativeCollectionEvidence.recoveredRecords.length,3)
})

test('missing walk-in date stays unresolved even with explicit India country',async()=>{
 const change=(body,url)=>{
  body=withIndia(body,url)
  if(url===LIST)return JSON.stringify(JSON.parse(body).map(row=>({...row,jobInfo:row.jobInfo.replace('Saturday, 21st November 2026','To be announced')})))
  if(url===detailURL(rows[3])){const d=JSON.parse(body);d.jobInfo=d.jobInfo.replace('Saturday, 21st November 2026','To be announced');d.jobContent=d.jobInfo;return JSON.stringify(d)}
  return body
 }
 const {jobs}=await replay(change);assert.equal(jobs.length,3);assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords[0].conditions,['native-walk-in-date-unqualified'])
})

test('financial footer references to India do not supply native work country',async()=>{
 const {jobs}=await replay((body,url)=>{
  if(url===LIST)return JSON.stringify(JSON.parse(body).map(row=>({...row,location:'Unspecified office'})))
  if(url.startsWith('https://www.tradejini.com/api/jobs/'))return JSON.stringify({...JSON.parse(body),location:'Unspecified office'})
  return url===CONTACT?body.replace('</body>','<p>India regulators and India stock exchanges.</p></body>'):body
 })
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.unknownCountryRecords,4)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,null)
})

test('inert-only corporate identity cannot qualify the current publisher',async()=>{
 await assert.rejects(replay((body,url)=>url===PAGE?body.replaceAll('TRADEJINI','<template>TRADEJINI</template>'):body),/employer identity/)
})

test('inert-only controller declaration cannot qualify native data',async()=>{
 await assert.rejects(replay((body,url)=>url===LIST_PAGE?body.replace(/<script\b[^>]*src="[^"]*open-positions\/page-[^"]+"[^>]*><\/script>/g,match=>'<template>'+match+'</template>'):body),/declared current controller/)
})

test('a new active recruitment iframe requires scope review',async()=>{
 await assert.rejects(replay((body,url)=>url===PAGE?body.replace('</body>','<iframe srcdoc="New jobs"></iframe></body>'):body),/recruitment handoff/)
})

test('a new external recruitment link requires scope review',async()=>{
 await assert.rejects(replay((body,url)=>url===PAGE?body.replace('</body>','<a href="https://example.org/jobs">Other careers</a></body>'):body),/recruitment link/)
})

test('an additional native role URL absent from the successful array cannot be silently omitted',async()=>{
 await assert.rejects(replay((body,url)=>url===LIST_PAGE?body.replace('</body>','<a href="/careers/open-positions/unlisted-native-job">New job</a></body>'):body),/native role link.*inventory/)
})

test('the detail bound fails before any partial inventory is accepted',async()=>{
 await assert.rejects(replay(undefined,{maxDetails:3}),/inventory exceeds detail bound/)
})

test('the request bound stops before a later read',async()=>{
 const request=transport();await assert.rejects(run({fetchImpl:request.fetchImpl,maxRequests:4}),/request bound/)
 assert.equal(request.seen.length,4)
})

test('the result bound holds omitted qualified records',async()=>{
 const {jobs}=await replay(withIndia,{maxJobs:1});assert.equal(jobs.length,1)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.filter(r=>r.conditions.includes('source-result-bound-reached')).length,2)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('a contradictory employer in the full native description is held',async()=>{
 const change=(body,url)=>{
  body=withIndia(body,url)
  const replace=value=>value.replace('**Company:** Tradejini Financial Services Pvt. Ltd.','**Company:** Another Financial Employer Pvt. Ltd.')
  if(url===LIST)return JSON.stringify(JSON.parse(body).map((row,index)=>index===1?{...row,jobInfo:replace(row.jobInfo)}:row))
  if(url===detailURL(rows[1])){const d=JSON.parse(body);d.jobInfo=replace(d.jobInfo);d.jobContent=d.jobInfo;return JSON.stringify(d)}
  return body
 }
 const {jobs}=await replay(change);assert.equal(jobs.length,2)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.conditions.some(c=>/employer.*contradicts/.test(c))))
})

test('a contradictory office country requires review instead of defaulting to India',async()=>{
 await assert.rejects(replay((body,url)=>url===CONTACT?body.replaceAll('560011','560011, United States'):body),/office country.*review/)
})

test('new active office structured-country evidence requires review',async()=>{
 await assert.rejects(replay((body,url)=>url===CONTACT?body.replace('</head>','<script type="application/ld+json">{"@type":"PostalAddress","addressCountry":"IN"}</script></head>'):body),/office country.*review/)
})

test('the registered adapter preserves inferred-country provenance and the real lifecycle hold',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const request=transport(),previous=globalThis.fetch;globalThis.fetch=request.fetchImpl
 try{
  const provider=getScraperCatalog().find(p=>p.source==='tradejini');assert.equal(provider.authoritativeCurrentPublication,true)
  const jobs=await createCatalogScraper(provider).run()
  assert.equal(jobs.length,3);assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,4)
  assert.equal(readInventoryEvidence(jobs).status,'discovery-only');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  assert.equal(request.seen.filter(url=>url===PAGE).length,1)
  assert.equal(request.seen.length,18)
 }finally{globalThis.fetch=previous}
})

for(const [label,change] of [
 ['place name',body=>body.replaceAll('"Tradejini"','"Different employer"')],
 ['street address',body=>body.replaceAll('75/757','99/999')],
 ['state',body=>body.replaceAll('Karnataka','Another State')],
 ['postal code',body=>body.replaceAll('560011','560010')],
 ['publisher website',body=>body.replaceAll('tradejini.com','other-employer.example')],
])test('declared map '+label+' mismatch cannot corroborate country',async()=>{
 await assert.rejects(replay((body,url)=>url===MAP?change(body):body),/declared map|office.*map/)
})

test('map locale is not used as work-country evidence',async()=>{
 const {jobs}=await replay((body,url)=>url===MAP?body.replace('["en","in"]','["en","us"]'):body)
 assert.equal(jobs.length,3);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceNativeCountry,null)
})

test('a changed employer map declaration cannot be substituted by a guessed place URL',async()=>{
 await assert.rejects(replay((body,url)=>url===CONTACT?body.replaceAll('0xcf9694804d8fdb1c','0x1111111111111111'):body),/declared map/)
})

test('inert-only map data cannot corroborate the employer office',async()=>{
 await assert.rejects(replay((body,url)=>url===MAP?body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,match=>'<template>'+match+'</template>'):body),/declared map/)
})

test('nonliteral map data is rejected without executing publisher code',async()=>{
 delete globalThis.__tradejiniMapProbe
 await assert.rejects(replay((body,url)=>url===MAP?body.replace('initEmbed([','initEmbed(globalThis.__tradejiniMapProbe = ['):body),/declared map/)
 assert.equal(globalThis.__tradejiniMapProbe,undefined)
})
