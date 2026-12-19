import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-contract-20261206.json.gz',import.meta.url))))
const career='https://www.dpr.com/company/careers',root='https://careers.dpr.com/',board=root+'careers',client=root+'gen/js/pcsxPwa.22337689ec41e1e8.js'
const pages=new Map(fixture.pages.map(page=>[page.url,page.payload]))
globalThis.fetch=()=>{throw Error('No live requests during retained current DPR regression tests')}
const replay=(change=(_name,value)=>value)=>{
 const calls=[]
 return {calls,requestIntervalMs:0,fetchImpl:async(url)=>{
  calls.push(url)
  if(url===root){const response=new Response('',{status:302,headers:{location:'/careers'}});Object.defineProperty(response,'url',{value:url});return response}
  const pair=url===career?['careers',fixture.careers]:url===board?['board',fixture.board]:url===client?['client',fixture.client]
   :pages.has(url)?['page',globalThis.structuredClone(pages.get(url))]:url===fixture.countryDetail.apiURL?['detail',globalThis.structuredClone(fixture.countryDetail.api)]
    :url===fixture.countryDetail.roleURL?['rolePage',fixture.countryDetail.rolePage]:null
  assert.ok(pair,'Only the declared current public contract may be read: '+url)
  const [name,value]=pair,body=change(name,value,calls,url),response=new Response(typeof body==='string'?body:JSON.stringify(body),{status:200,headers:{'content-type':name==='client'?'application/javascript':['page','detail'].includes(name)?'application/json':'text/html'}})
  Object.defineProperty(response,'url',{value:url});return response
 }}
}
const failure=async options=>{try{await run(options);assert.fail('Country-incomplete inventory must remain an explicit failure')}catch(error){return error}}

test('DPR extracts all 527 declared native records while retaining the current unlocated Remote country hold',async()=>{
 const options=replay(),error=await failure(options)
 assert.equal(error.code,'CURRENT_NATIVE_SCOPE_UNRESOLVED')
 const audit=error.nativeCollectionEvidence
 assert.equal(audit.nativePublicRecordCount,527)
 assert.equal(audit.records.length,527)
 assert.equal(audit.nativeListingReadComplete,true)
 assert.equal(audit.unknownCountryCount,1)
 assert.equal(audit.publicInventoryComplete,false)
 assert.equal(audit.countryScopeComplete,false)
 assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.currentIndiaRecordCount,null)
 assert.equal(audit.verifiedIndiaRecordCount,0)
 const row=audit.records.find(record=>record.id===1443153475787)
 assert.deepEqual(row.countryEvidence.nativeLocationCountries,['US',null])
 assert.deepEqual(row.countryEvidence.nativeRoleSchemaCountries,['US',null])
 assert.deepEqual(row.nativeLocations,['No City, Texas, United States of America','Remote'])
 assert.equal(row.countryEvidence.nativeRoleCountryComplete,false)
 assert.equal(new Set(options.calls.filter(url=>pages.has(url))).size,53)
 assert.ok(options.calls.every(url=>!url.includes('query=India')&&!url.includes('filter_')))
})

test('DPR preserves all locations and never treats US Indiana or visitor country IN as an India role',async()=>{
 const error=await failure(replay()),rows=error.nativeCollectionEvidence.records
 const indiana=rows.find(row=>row.nativeLocations.some(location=>/Indiana, United States of America/.test(location)))
 assert.ok(indiana)
 assert.ok(indiana.countryEvidence.nativeLocationCountries.every(country=>country==='US'))
 assert.equal(error.nativeCollectionEvidence.verifiedIndiaRecordCount,0)
})

test('DPR rejects truncated pages, changing total and duplicate native identities',async()=>{
 for(const change of [data=>{data.data.positions.pop();return data},data=>{data.data.count++;return data},data=>{data.data.positions[1]=data.data.positions[0];return data}]){
  const error=await failure(replay((name,value,_calls,url)=>name==='page'&&url.includes('start=10&')?change(value):value))
  assert.match(error.message,/count|total|duplicate|page|identit/i)
 }
})

test('DPR an unexpected applied filter or a changed public client cannot qualify the inventory',async()=>{
 for(const change of [(name,value)=>{if(name==='page')value.data.appliedFilters={country:['India']};return value},(name,value)=>name==='client'?value+'\n// changed public client':value]){
  const error=await failure(replay(change));assert.match(error.message,/filter|client|contract/i)
 }
})

test('DPR checks current role identity and all typed countries without replacing an unknown additional location',async()=>{
 for(const change of [(name,value)=>{if(name==='detail')value.data.id=1;return value},(name,value)=>name==='rolePage'?value.replace('"name": "US"','"name": "IN"'):value]){
  const error=await failure(replay(change));assert.match(error.message,/identity|country|location|detail/i)
 }
})

test('DPR refuses new active public navigation and srcdoc inventory frames',async()=>{
 for(const [surface,extra] of [['careers','<button onclick="window.open(\'https://example.com/jobs\')">View jobs</button>'],['board','<iframe srcdoc="&lt;a href=/jobs&gt;Jobs&lt;/a&gt;"></iframe>']]){
  const error=await failure(replay((name,value)=>name===surface?value+extra:value));assert.match(error.message,/frame|navigation|handoff/i)
 }
})

test('DPR a newly published India location cannot be turned into an empty inventory',async()=>{
 const error=await failure(replay((name,value,_calls,url)=>{
  if(name==='page'&&url===fixture.pages[0].url){value.data.positions[0].locations=['Bengaluru, India'];value.data.positions[0].standardizedLocations=['Bengaluru, IN']}
  return value
 }))
 assert.match(error.message,/India.*detail|India.*extraction/i)
 assert.equal(error.nativeCollectionEvidence?.publicInventoryComplete,false)
})

test('DPR closing public count change prevents completed listing evidence',async()=>{
 const first=fixture.pages[0].url,error=await failure(replay((name,value,calls,url)=>{if(name==='page'&&url===first&&calls.filter(item=>item===first).length>1)value.data.count++;return value}))
 assert.match(error.message,/closing|total|count/i)
 assert.equal(error.nativeCollectionEvidence?.nativeListingReadComplete,false)
})

test('DPR a denied current public request stops immediately',async()=>{
 let calls=0
 const error=await failure({requestIntervalMs:0,fetchImpl:async()=>{calls++;return new Response('denied',{status:429,headers:{'content-type':'text/html'}})}})
 assert.equal(error.status,429);assert.equal(calls,1)
})

test('DPR only qualifies zero when a typed country resolves every location and all native pages close consistently',async()=>{
 const resolve=html=>html.replace('"addressCountry": {"@type": "Country", "name": ""}','"addressCountry": {"@type": "Country", "name": "US"}')
 assert.notEqual(resolve(fixture.countryDetail.rolePage),fixture.countryDetail.rolePage)
 const options=replay((name,value)=>name==='rolePage'?resolve(value):value),jobs=await run(options)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,527)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.unknownCountryCount,0)
 for(const url of pages.keys())assert.equal(options.calls.filter(item=>item===url).length,2)
 verifyCurrentRegisteredCompletion(jobs,'dprconstruction',new Date().toISOString(),527)
})
