import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {currentFlightDocument} from './currentFlight20261206.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const live=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-closing-20261206.json.gz',import.meta.url))))
const latestHome=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-home-20261206.json.gz',import.meta.url))))
const latestHomeHTML=Buffer.from(latestHome.responses.find(row=>row.url==='https://zeoncharging.com/').rawBodyBase64,'base64').toString('utf8')
const latestRoute=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-route-20261206.json.gz',import.meta.url))))
const CIVIL='https://zeoncharging.com/careers/ev-charging-infrastructure-engineer-civil-186005'
const replay=(change,recording=fixture)=>{
 const counts=new Map()
 return {counts,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const round=(counts.get(url)??0)+1;counts.set(url,round)
  const matches=recording.responses.filter(row=>row.url===url),receipt=matches[Math.min(round-1,matches.length-1)]
  assert.ok(receipt,'Uncaptured network forbidden: '+url)
  let body=Buffer.from(receipt.rawBodyBase64,'base64').toString('utf8')
  body=change?.(body,url,round)??body
  const response=new Response(body,{status:receipt.status,headers:receipt.headers})
  Object.defineProperty(response,'url',{value:receipt.finalUrl})
  return response
 }}
}
const schemaChange=(body,change)=>{
 let changed=0
 const result=body.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,(whole,start,json,end)=>{
  const value=JSON.parse(json),postings=[value].flat().filter(row=>row['@type']==='JobPosting')
  if(!postings.length)return whole
  for(const posting of postings){change(posting);changed++}
  return start+JSON.stringify(value)+end
 })
 assert.equal(changed,1,'Mutation must affect the actual captured JobPosting')
 return result
}

test('current separately declared detail pages recover all three native India roles without inventing expiry or city',async()=>{
 const io=replay(),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.deepEqual(jobs.map(row=>row.jobId),['186005','186006','186003'])
 assert.equal([...io.counts.values()].reduce((a,b)=>a+b,0),32)
 for(const row of jobs){
  assert.equal(row.country,'India');assert.equal(row.company,'Zeon Electric Pvt Ltd')
  assert.equal(row.jobDescription,row.nativeJobPosting.description)
  assert.equal(row.closingDate??null,null)
  assert.equal(row.sourceApplicationQualified,false)
  assert.ok(row.sourceUrl.includes('/careers/'))
 }
 assert.equal(jobs[0].city??null,null)
 assert.deepEqual(jobs[0].nativeJobPosting.jobLocation.map(row=>row.address.addressRegion),['Tamil Nadu','Kerala','Karnataka','Telangana'])
 assert.equal(jobs[2].city,'Tiruppur')
 assert.equal(jobs.nativeCollectionEvidence.nativeOpeningModel.details.length,3)
 assert.equal(jobs.nativeCollectionEvidence.closingFullNativeModelsMatch,true)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs).reportedTotal,3)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,3)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
})

test('current role with a mixed native country array remains held independently',async()=>{
 const io=replay((body,url)=>url===CIVIL?schemaChange(body,value=>{value.jobLocation[1].address.addressCountry='US'}):body)
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.deepEqual(jobs.map(row=>row.jobId),['186006','186003'])
 assert.equal(jobs.nativeCollectionEvidence.heldRecords[0].nativeId,'186005')
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].holdReason,/country/)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('an additional native recruitment frame prevents public inventory completion',async()=>{
 const io=replay((body,url)=>url==='https://zeoncharging.com/careers'?body.replace('</body>','<iframe src="https://jobs.example.invalid/board"></iframe></body>'):body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/frame|scope/i)
})

test('a separate public recruitment handoff prevents public inventory completion',async()=>{
 const io=replay((body,url)=>url==='https://zeoncharging.com/careers'?body.replace('</body>','<a href="https://jobs.example.invalid/board">Other current jobs</a></body>'):body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/handoff|scope/i)
})

test('genuine current opening and closing reconcile complete Flight models despite frame ordering and reference numbering',async()=>{
 const io=replay(undefined,live),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.deepEqual(jobs.map(row=>row.jobId),['186005','186006','186003'])
 assert.equal(jobs.nativeCollectionEvidence.closingFullNativeModelsMatch,false)
 assert.equal(jobs.nativeCollectionEvidence.closingResolvedNativeModelsMatch,true)
 assert.notEqual(jobs.nativeCollectionEvidence.nativeOpeningModel.details[0].fullNativeHTML,jobs.nativeCollectionEvidence.nativeClosingModel.details[0].fullNativeHTML)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

test('changed Flight module content is retained in closing comparison even when visible criteria match',async()=>{
 const io=replay((body,url,round)=>{
  if(url!==CIVIL||round!==2)return body
  const changed=body.replace('BackToTop','BackToElse')
  assert.notEqual(changed,body)
  return changed
 },live)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/closing changed/)
})

test('current native schema identity must match its declared listing card and detail canonical',async()=>{
 const io=replay((body,url)=>url===CIVIL?schemaChange(body,value=>{value.identifier.value='999999'}):body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/detail.*identity|identity.*detail/)
})

test('changed closing detail content invalidates source reconciliation',async()=>{
 const io=replay((body,url,round)=>url===CIVIL&&round===2?body+'<!-- changed closing native detail -->':body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/closing changed/)
})

test('schema-only description changes cannot replace the full visible role criteria',async()=>{
 const io=replay((body,url)=>url===CIVIL?schemaChange(body,value=>{value.description=value.description.replace('Diploma / ITI / B.E. in Civil or related fields.','Unpublished alternative requirements for this role.')}):body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/criteria correspondence/)
})

test('unreviewed corporate executable remains rejected',async()=>{
 const io=replay((body,url)=>url==='https://zeoncharging.com/'?body.replace('</body>','<script>window.newHiringRules=true</script></body>'):body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/corporate profile changed/)
})

test('genuine homepage station-count and rendering updates preserve the same employer and recruitment authority',async()=>{
 const io=replay((body,url,round)=>url==='https://zeoncharging.com/'&&round===2?latestHomeHTML:body)
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.equal(jobs.length,3)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(jobs.nativeCollectionEvidence.nativeClosingModel.documents[0].fullNativeHTML,latestHomeHTML)
})

test('genuine current detail route metadata reconciles the optional native cache token without changing any criteria',async()=>{
 const io=replay(undefined,latestRoute)
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.equal(jobs.length,3)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(jobs.nativeCollectionEvidence.closingResolvedNativeModelsMatch,true)
})

test('an unreviewed route query is not discarded as a native transport cache token',async()=>{
 let changes=0
 const io=replay((body,url,round)=>{
  if(url!==CIVIL||round!==1)return body
  const changed=body.replaceAll('?_rsc=aDWKJYaihTyktDPw','?country=India')
  if(changed!==body)changes++
  return changed
 },latestRoute)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/closing changed/)
 assert.equal(changes,1)
})

for(const [name,change] of [
 ['foreign employer',html=>html.replaceAll('Zeon Electric Private Limited','Unrelated Employer Limited')],
 ['different careers link',html=>html.replaceAll('href="/careers"','href="https://jobs.example.invalid/board"')],
 ['additional recruitment frame',html=>html.replace('</body>','<iframe src="https://jobs.example.invalid/board"></iframe></body>')],
 ['additional native form',html=>html.replace('</body>','<form action="/new-role"><input name="role"></form></body>')],
 ['new executable',html=>html.replace('</body>','<script>window.newHiringRules=true</script></body>')],
 ['changed hydration recruitment path',html=>html.replaceAll('\\"/careers\\"','\\"/careers/other-openings\\"')],
 ['changed hydration programme',html=>html.replaceAll('BackToTop','DifferentProgramme')],
])test('current homepage authority rejects '+name,async()=>{
 const changed=change(latestHomeHTML)
 assert.notEqual(changed,latestHomeHTML)
 const io=replay((body,url)=>url==='https://zeoncharging.com/'?changed:body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/corporate|authority|native/i)
})

test('unreviewed form programme remains rejected',async()=>{
 const io=replay((body,url)=>url.endsWith('/1536snuv20z9y.js')?body+';/* unknown programme */':body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/native programme bytes/)
})

for(const [name,record,error] of [
 ['duplicate identity','0:null\n',/unique bounded Flight records/],
 ['unreferenced extra record','dead:{"extra":"unreviewed"}\n',/includes every native record/],
 ['truncated text record','dead:Tffff,f\n',/complete Flight text bytes/],
])test('complete Flight comparison rejects '+name,()=>{
 const receipt=fixture.responses.find(row=>row.url===CIVIL)
 const html=Buffer.from(receipt.rawBodyBase64,'base64').toString('utf8')
 const end=html.lastIndexOf('</script>')+'</script>'.length
 const changed=html.slice(0,end)+'<script>self.__next_f.push('+JSON.stringify([1,record])+')</script>'+html.slice(end)
 assert.throws(()=>currentFlightDocument(changed),error)
})
