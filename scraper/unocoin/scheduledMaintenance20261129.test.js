import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createUnocoinScraper,FIRST_PARTY_ROOT_URL} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
import {canRecoverSoftRecruitmentFailure} from '../../scraper-support/utils/softFailureRecruitmentRecovery.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
const original=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/scheduled-maintenance-20261129.json.gz',import.meta.url)))).packets
const sha=value=>createHash('sha256').update(value).digest('hex')
const body=packet=>Buffer.from(packet.bodyBase64,'base64')
function headers(packet){const block=Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1').trim().split(/\r?\n\r?\n/).at(-1),result=new Headers();for(const line of block.split(/\r?\n/).slice(1)){const at=line.indexOf(':');if(at>0)result.append(line.slice(0,at),line.slice(at+1).trim())}return result}
function response(packet,changes={}){const result=new Response(changes.body??body(packet),{status:changes.status??packet.status,headers:headers(packet)});Object.defineProperty(result,'url',{value:changes.url??packet.finalUrl});return result}
async function run({mutate=packet=>response(packet),registered=false,signal,onResponse}={}){
 let calls=0
 const fetchImpl=async url=>{const packet=original[calls++];assert.ok(packet,'no education, ATS, application or alternate source reads');assert.equal(url,packet.url);onResponse?.(calls);return mutate(packet,calls)}
 const scraper=registered?createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='unocoin')):createUnocoinScraper()
 try{return await scraper.run({fetchImpl,signal})}catch(error){assert.ok(calls<=2);throw error}
}
for(const registered of [false,true])test('complete original scheduled maintenance is typed upstream-unavailable through '+(registered?'catalog':'native')+' dispatch',async()=>{
 for(const packet of original){assert.equal(sha(body(packet)),packet.bodySHA256);assert.equal(sha(Buffer.from(packet.rawHeadersBase64,'base64')),packet.headerSHA256)}
 await assert.rejects(run({registered}),error=>{
  assert.equal(error.upstreamMaintenance,true);assert.equal(error.status,200)
  assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:true,failureKind:'upstream_unavailable'})
  assert.equal(error.retainedResponses.length,2);assert.equal(error.retainedResponses[1].bodySHA256,original[1].bodySHA256)
  assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false)
  assert.equal(error.inventoryEvidence.listingComplete,false);assert.equal(error.inventoryEvidence.reportedTotal,null);assert.equal(error.inventoryEvidence.indiaFacetCount,null)
  assert.equal(canRecoverSoftRecruitmentFailure(error),false);return true
 })
})
for(const [label,transform] of [
 ['different full document',text=>text+'\n'],
 ['changed inline programme',text=>text.replace('self.__next_f','self.__other_f')],
 ['changed publisher title',text=>text.replace('UNOCOIN | Scheduled Maintenance','Other Employer | Scheduled Maintenance')],
 ['inert maintenance copy',text=>text.replace('<body','<body hidden')],
])test('finite maintenance admission rejects '+label,async()=>{
 const text=body(original[1]).toString('utf8'),changed=transform(text);assert.notEqual(changed,text)
 await assert.rejects(run({mutate:(packet,index)=>response(packet,index===2?{body:changed}:{})}),error=>{assert.notEqual(error.upstreamMaintenance,true);return true})
})
test('maintenance bytes cannot override original final URL identity',async()=>{
 await assert.rejects(run({mutate:(packet,index)=>response(packet,index===2?{url:'https://other.example/in'}:{})}),error=>{assert.match(error.message,/final URL changed/);assert.notEqual(error.upstreamMaintenance,true);return true})
})
test('maintenance bytes cannot overwrite an actual denied HTTP status',async()=>{
 await assert.rejects(run({mutate:(packet,index)=>response(packet,index===2?{status:403}:{})}),error=>{assert.equal(error.status,403);assert.notEqual(error.upstreamMaintenance,true);assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied');return true})
})
test('pre-aborted caller prevents every request',async()=>{
 const controller=new AbortController(),reason=Object.freeze(Error('caller stopped'));controller.abort(reason)
 await assert.rejects(createUnocoinScraper().run({signal:controller.signal,fetchImpl:async()=>assert.fail('no requests after caller abort')}),error=>error===reason)
})
test('arriving maintenance response cannot replace exact frozen caller cancellation',async()=>{
 const controller=new AbortController(),reason=Object.freeze(Error('caller stopped while awaiting maintenance'))
 await assert.rejects(run({signal:controller.signal,onResponse:index=>{if(index===2)controller.abort(reason)}}),error=>error===reason)
})
test('registered root remains exact',()=>assert.equal(FIRST_PARTY_ROOT_URL,'https://unocoin.com/in/'))
