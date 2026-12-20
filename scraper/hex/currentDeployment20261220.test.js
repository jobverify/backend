import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {readCurrentHexInventory} from './currentPublished20261120.js'
globalThis.fetch=async()=>{throw Error('Uncaptured network forbidden')}
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261220.json.gz',import.meta.url)))),provider=getScraperCatalog().find(row=>row.source==='hex')
const text=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8'),feed='https://api.ashbyhq.com/posting-api/job-board/hex'
function transport(change=()=>{}){
 const calls=[],counts=new Map();let mutations=0
 return{calls,get mutations(){return mutations},async fetchImpl(url,init){
  const packet=fixture.packets[calls.length];assert(packet,'No extra acquisition');assert.equal(url,packet.url);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers},packet.request);assert.equal(init.body,undefined)
  const count=(counts.get(url)??0)+1;counts.set(url,count);calls.push(url)
  const changed=change(packet,url,count);if(changed)mutations++
  const body=changed?.text??text(packet),status=changed?.status??packet.status,headers=changed?.headers??packet.headers
  return Object.defineProperties(new Response(Buffer.from(body),{status,headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 }}
}
const options=io=>({fetchImpl:io.fetchImpl,requestIntervalMs:0,now:fixture.sourceNow})
test('fresh Hex packets preserve complete genuine bytes and current advertised membership',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,95)
 for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}
 const current=readCurrentHexInventory(text(fixture.packets[0]),{observedAt:fixture.sourceNow})
 assert.equal(current.total,41);assert.equal(current.cards.length,41)
 const encodedRole=current.cards.filter(row=>row.url==='https://hex.tech/careers/engineering-director-agent-%26-analytics/')
 assert.equal(encodedRole.length,1)
 assert.deepEqual({title:encodedRole[0].title,location:encodedRole[0].location,href:encodedRole[0].originalAttributes.href},{title:'Engineering Director, Agent & Analytics',location:'San Francisco',href:'/careers/engineering-director-agent-%26-analytics/'})
})
test('registered Hex current capture reconciles complete configured public inventory before India-zero assessment',async()=>{
 const io=transport(),jobs=await createCatalogScraper(provider).run(options(io)),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(io.calls.length,95);assert.equal(io.mutations,0);assert.equal(jobs.length,0)
 assert.equal(audit.observedListingCount,41);assert.equal(audit.nativeSnapshots.length,2);assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.sourceCompanyWideScopeComplete,false);assert.equal(audit.finalInventoryReadAfterDetails,true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(inventory.status,'verified-empty');assert.equal(inventory.indiaFacetCount,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(assessment.runnerOutcome.success,true);assert.equal(assessment.zeroJobEvidence,'verified-empty')
})
for(const phase of ['closing-feed-membership','final-feed-country','closing-programme'])test('current configured zero rejects '+phase,async()=>{
 const io=transport((packet,url,count)=>{
  if(phase==='closing-feed-membership'&&url===feed&&count===2){const model=JSON.parse(text(packet));model.jobs.pop();return{text:JSON.stringify(model)}}
  if(phase==='final-feed-country'&&url===feed&&count===3){const model=JSON.parse(text(packet));model.jobs[0].address.postalAddress.addressCountry='India';return{text:JSON.stringify(model)}}
  if(phase==='closing-programme'&&url.includes('/_next/static/immutable/chunks/')&&count===2)return{text:text(packet)+'\n/* controlled closing drift */'}
 })
 await assert.rejects(createCatalogScraper(provider).run(options(io)),error=>error?.nativeContradiction===true)
 assert.equal(io.mutations,1)
})
test('native board denial stops the configured path before any native feed query',async()=>{
 const io=transport((packet,url)=>url==='https://jobs.ashbyhq.com/hex'?{status:403,text:''}:undefined)
 await assert.rejects(createCatalogScraper(provider).run(options(io)),error=>error?.status===403)
 assert.equal(io.mutations,1);assert.equal(io.calls.filter(url=>url==='https://jobs.ashbyhq.com/hex').length,1);assert.equal(io.calls.includes(feed),false)
})
test('caller zero cap remains a coverage gap without acquisitions or zero certification',async()=>{
 const io=transport(),jobs=await createCatalogScraper(provider).run({...options(io),maxJobs:0}),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(io.calls.length,0);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.notEqual(assessment.zeroJobEvidence,'verified-empty');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
