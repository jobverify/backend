import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {readHexNativeDeclaration,qualifyHexNativeInventory,runCompleteHexInventory} from './currentCompleteInventory20261206.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261206.json.gz',import.meta.url))))
const text=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const programmes=fixture.programs.map(p=>({url:p.url,text:text(p)})),own=fixture.projectionAudit.observations.at(-1)
const boardHtml=text(fixture.native[0]),feedText=text(fixture.native[1])
const qualify=(html=boardHtml,feed=feedText)=>qualifyHexNativeInventory({boardHtml:html,feedText:feed,own,observedAt:fixture.sourceNow})

test('Current declared module import resolves the native Hex account without executing the programs',()=>{
 const proof=readHexNativeDeclaration(programmes)
 assert.equal(proof.boardURL,'https://jobs.ashbyhq.com/hex')
 assert.equal(proof.feedURL,'https://api.ashbyhq.com/posting-api/job-board/hex')
 assert.equal(proof.executed,false)
})

test('Native inventory reconciles all 45 current corporate role identities and explicit foreign locations',()=>{
 const proof=qualify()
 assert.equal(proof.roles.length,45)
 assert.ok(proof.roles.every(role=>role.countries.length&&role.countries.every(country=>country==='United States')))
 assert.ok(proof.roles.every(role=>role.nativeRecord.descriptionHtml.length>=100))
 assert.equal(proof.organization.name,'Hex')
})

for(const [label,change] of [
 ['missing native row',feed=>feed.jobs.pop()],
 ['duplicate native identity',feed=>feed.jobs[1].id=feed.jobs[0].id],
 ['different native title',feed=>feed.jobs[0].title='Another role'],
 ['India primary country',feed=>feed.jobs[0].address.postalAddress.addressCountry='India'],
 ['India secondary workplace',feed=>feed.jobs[0].secondaryLocations.push({location:'Bengaluru India',address:{postalAddress:{addressCountry:'India'}}})],
 ['unknown country',feed=>feed.jobs[0].address.postalAddress.addressCountry='Unknown'],
 ['foreign tenant application',feed=>feed.jobs[0].applyUrl=feed.jobs[0].applyUrl.replace('/hex/','/other/')],
 ['unlisted posting',feed=>feed.jobs[0].isListed=false],
 ['changed publication date',feed=>feed.jobs[0].publishedAt='2026-01-01T00:00:00Z'],
 ['omitted full native criteria',feed=>feed.jobs[0].descriptionHtml='<p>Missing criteria</p>'],
 ['explicit India criterion',feed=>feed.jobs[0].descriptionHtml+='<p>Location: Bengaluru India</p>'],
])test('Complete native reconciliation rejects '+label,()=>{
 const feed=JSON.parse(feedText);change(feed)
 assert.throws(()=>qualify(boardHtml,JSON.stringify(feed)),error=>error.nativeContradiction===true)
})

test('A different exported account cannot qualify the current declared board',()=>{
 const changed=programmes.map(p=>({...p,text:p.text.replace('"f",0,"hex"','"f",0,"other"')}))
 assert.notEqual(JSON.stringify(changed),JSON.stringify(programmes))
 assert.throws(()=>readHexNativeDeclaration(changed),error=>error.nativeContradiction===true)
})

test('A contradictory country in the native board record cannot borrow the feed country',()=>{
 const script=readNativeDocument(boardHtml).nodes(n=>n.tag==='script'&&!n.attrs.src&&(n.raw??'').includes('window.__appData ='))[0]
 const assignment=parse(script.raw,{ecmaVersion:'latest'}).body.find(n=>n.expression?.left?.property?.name==='__appData').expression
 const model=JSON.parse(script.raw.slice(assignment.right.start,assignment.right.end))
 model.jobBoard.jobPostings[0].country='India'
 const replaced=script.raw.slice(0,assignment.right.start)+JSON.stringify(model).replaceAll('<','\\u003c')+script.raw.slice(assignment.right.end)
 assert.notEqual(replaced,script.raw)
 assert.throws(()=>qualify(boardHtml.replace(script.raw,()=>replaced)),error=>error.nativeContradiction===true)
})

function replay(change){
 const calls=[],counts=new Map(),byURL=new Map()
 for(const packet of [...fixture.own,...fixture.programs,...fixture.native]){
  if(!byURL.has(packet.url))byURL.set(packet.url,[])
  byURL.get(packet.url).push(packet)
 }
 let changes=0,harnessError
 return {calls,get changes(){return changes},check(){if(harnessError)throw harnessError},async fetchImpl(url,init){
  try{
   assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
   assert.equal(init.body,undefined)
   const candidates=byURL.get(url);assert.ok(candidates,'No requests outside captured public endpoints')
   const n=counts.get(url)??0;counts.set(url,n+1)
   const packet=candidates[Math.min(n,candidates.length-1)],record={...packet,text:text(packet),headers:{...packet.headers}}
   const before=JSON.stringify(record);change?.(record,url,n)
   if(JSON.stringify(record)!==before)changes++
   calls.push(url)
   return Object.defineProperty(new Response(record.text,{status:record.status,headers:record.headers}),'url',{value:record.url})
  }catch(error){harnessError=error;throw error}
 }}
}
const options=io=>({fetchImpl:io.fetchImpl,now:fixture.sourceNow,requestIntervalMs:0})

test('Registered Hex collector certifies zero only after complete corporate/native and closing reconciliation',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.sourceNow)+1000})
 const io=replay(),provider=getScraperCatalog().find(p=>p.source==='hex')
 const jobs=await createCatalogScraper(provider).run(options(io));io.check()
 assert.equal(io.calls.length,105)
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.sourceCompanyWideScopeComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,45)
 assert.equal(jobs.nativeCollectionEvidence.finalInventoryReadAfterDetails,true)
 assert.equal(jobs.nativeCollectionEvidence.nativeSnapshots.length,2)
 const evidence=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(evidence.status,'verified-empty')
 assert.equal(evidence.indiaFacetCount,0)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(assessment.runnerOutcome.success,true)
 assert.equal(assessment.zeroJobEvidence,'verified-empty')
})

test('Closing feed changes cannot certify zero',async()=>{
 const io=replay((packet,url,n)=>{if(url===fixture.native[1].url&&n===1){const value=JSON.parse(packet.text);value.jobs.pop();packet.text=JSON.stringify(value)}})
 await assert.rejects(runCompleteHexInventory(options(io)),error=>error.nativeContradiction===true)
 io.check();assert.equal(io.changes,1)
})

test('Changed producer bytes at closing cannot certify zero',async()=>{
 const io=replay((packet,url,n)=>{if(url===fixture.programs[0].url&&n===1)packet.text+='\nwindow.changedNativeProducer=true;'} )
 await assert.rejects(runCompleteHexInventory(options(io)),error=>error.nativeContradiction===true)
 io.check();assert.equal(io.changes,1)
})

test('The final feed is rechecked after corporate role and producer reads',async()=>{
 const io=replay((packet,url,n)=>{if(url===fixture.native[1].url&&n===2){const value=JSON.parse(packet.text);value.jobs[0].address.postalAddress.addressCountry='India';packet.text=JSON.stringify(value)}})
 await assert.rejects(runCompleteHexInventory(options(io)),error=>error.nativeContradiction===true)
 io.check();assert.equal(io.changes,1)
})

test('Native access denial stops before another query or zero certification',async()=>{
 const io=replay((packet,url)=>{if(url===fixture.native[0].url)packet.status=403})
 await assert.rejects(runCompleteHexInventory(options(io)))
 io.check();assert.equal(io.changes,1)
 assert.equal(io.calls.filter(url=>url===fixture.native[0].url).length,1)
 assert.equal(io.calls.includes(fixture.native[1].url),false)
})

test('A caller zero cap cannot assert completed inventory',async()=>{
 const io=replay(),jobs=await runCompleteHexInventory({...options(io),maxJobs:0})
 io.check();assert.equal(io.calls.length,0)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Opaque cancellation after final audit survives without publication',async()=>{
 const io=replay(),controller=new AbortController(),reason=Object.freeze({caller:'hex'})
 await assert.rejects(runCompleteHexInventory({...options(io),signal:controller.signal,onAudit:()=>{controller.abort(reason);return new Promise(()=>{})}}),error=>error===reason)
 io.check()
})

test('Catalog completeness is established at runtime, with no cached zero claims',()=>{
 const provider=getScraperCatalog().find(p=>p.source==='hex')
 assert.equal(provider.sourceScopeComplete,null)
 assert.equal(provider.lifecycleCleanupAllowed,null)
 assert.equal(provider.runtimeSourceScopeVerification,true)
})
