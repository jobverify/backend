import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {currentPublisherSHA} from './currentPublisher20261118.js'
import {decodeDiscoveryFeed,decodeNativeAccount,decodeNativeRole,validateCurrentPublisher} from './nativeCurrentWorkable.js'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261206/native-capture.json.gz',import.meta.url))))
const pages=fixture.responses.filter(row=>row.requestedUrl==='https://leena.ai/careers')
const client=fixture.responses.find(row=>row.requestedUrl.includes('/careers-'))
const fingerprint='5f1441736b54759d2642726ddcc96c675f10bc1d71d41fc0e0c9b41efddbb684'
const hash=value=>createHash('sha256').update(value).digest('hex')
const native=()=>{
 const feed=JSON.parse(fixture.responses.find(row=>row.requestedUrl==='https://bots.leena.ai/api/website/careers/jobs').body)
 const account=decodeNativeAccount(JSON.parse(fixture.responses.find(row=>row.requestedUrl==='https://apply.workable.com/api/v1/accounts/leena-ai').body))
 const proxy=decodeDiscoveryFeed(feed).india.find(row=>row.shortcode==='34C41A27A6')
 const detail=JSON.parse(fixture.responses.find(row=>row.requestedUrl.endsWith('/jobs/34C41A27A6')).body)
 return {proxy,account,detail}
}

test('current genuine Leena publisher and unchanged career factory retain their complete reviewed frames',()=>{
 assert.equal(fixture.synthetic,false)
 assert.equal(fixture.responses.length,14)
 for(const row of fixture.responses){assert.equal(row.status,200);assert.equal(hash(row.body),row.sha256)}
 assert.equal(pages.length,2)
 for(const page of pages){const proof=validateCurrentPublisher(page.body,client.body);assert.equal(proof.corporateProfileSHA256,fingerprint);assert.equal(proof.browserEquivalenceClaimed,false)}
})

test('current Leena run extracts all three own typed India details and qualifies the configured public feed',async()=>{
 let next=0;const counts=new Map()
 const jobs=await run({fetchImpl:async(input,init)=>{
  const url=String(input),index=counts.get(url)||0;counts.set(url,index+1);next++
  const packet=fixture.responses.filter(r=>r.requestedUrl===url)[index]
  assert.ok(packet,'no unrecorded requests')
  assert.equal(String(input),packet.requestedUrl)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 assert.equal(next,14)
 assert.deepEqual(jobs.map(job=>job.jobId),['34C41A27A6','6DB727B53E','5C7CA928D2'])
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceNativeModel.location.countryCode==='IN'&&job.sourceDetailComplete===true))
 assert.match(jobs[0].jobDescription,/9:00 PM- 6:00 AM \(IST\)/)
 assert.match(jobs[0].sourceNativeCriteria.requirements,/<a href="https:\/\/www.google.com\/search\?/)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.selectedTypedIndiaCount,3)
 assert.equal(jobs.nativeCollectionEvidence.heldCount,0)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.inventoryCleanupAllowed,true)
})

for(const [label,change] of [
 ['an unknown application client',html=>html.replace('_app-acfe1024782f9e41','_app-acfe1024782f9e42')],
 ['an altered marketing destination',html=>html.replace('hellobar-gartner-dec26','hellobar-gartner-dec27')],
 ['additional executable content',html=>html+'<script>window.unreviewed=true</script>'],
])test('current Leena profile still rejects '+label,()=>{assert.throws(()=>currentPublisherSHA(change(pages[0].body)),error=>error.failureKind==='parser_or_contract_error')})

for(const [label,change] of [
 ['linked requirements text',html=>html.replace('class="external"></a>','class="external">Additional required experience</a>')],
 ['a visibility attribute',html=>html.replace('<a href=','<a hidden href=')],
 ['a different link authority',html=>html.replace('https://www.google.com/search?','https://unreviewed.example/search?')],
 ['an executable URL',html=>html.replace(/href="[^"]+"/,'href="javascript:unreviewed()"')],
])test('Leena does not discard '+label+' as an empty reviewed search link',()=>{
 const {detail,proxy,account}=native();detail.requirements=change(detail.requirements)
 assert.throws(()=>decodeNativeRole(detail,proxy,account,new Date().toISOString()),/requirements unreviewed authored carrier/)
})

test('the new Leena public profile cannot substitute a city for explicit native India country',()=>{
 const {detail,proxy,account}=native();detail.location.country='United States';detail.location.countryCode='US'
 assert.throws(()=>decodeNativeRole(detail,proxy,account,new Date().toISOString()),/detail\/discovery country contradiction/)
})
