import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runNativeAeries} from './nativeRun.js'
import {readAeriesRows, CORPORATE, BOARD, API, CONTROLLER, MAIN, TEMPLATE} from './nativeContract.js'
import {readInventoryEvidence, sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-empty-browser-20261207.json.gz',import.meta.url))))
const requestBody=`{"parameters":'{"intFunctionalArea":0,"intPageIndex":1,"searchKeyword":"","strLocation":"","jobSearch":"","queryString":"","FilterDataSource":[]}'}`
const observed=fixture.responses
const text=packet=>new TextDecoder().decode(Buffer.from(packet.bodyBase64,'base64'))
function scenario(change=()=>{}){
 const calls=[], counts=new Map()
 return {calls, now:fixture.capturedAt, timeoutMs:5000, fetchImpl:async(url,init={})=>{
  const count=(counts.get(url)||0)+1;counts.set(url,count)
  const packet=url===API?observed.filter(r=>r.url===url)[count-1]:observed.find(r=>r.url===url)
  assert.ok(packet,'Unobserved URL or inventory attempt '+url)
  const response={url,status:packet.status,body:text(packet)}
  calls.push({url,init});change(response,{url,count,calls})
  return {url:response.url,status:response.status,text:async()=>response.body}
 }}
}

test('current publisher empty wrapper completes only the stable unfiltered configured board and forbids cleanup',async()=>{
 const options=scenario(),jobs=await runNativeAeries(options),inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0)
 assert.equal(inventory.status,'verified-empty');assert.equal(inventory.listingComplete,true)
 assert.equal(inventory.reportedTotal,0);assert.equal(inventory.indiaFacetCount,0)
 assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.pagesFetched,12)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.deepEqual(options.calls.map(r=>r.url),[CORPORATE,BOARD,CONTROLLER,MAIN,TEMPLATE,API,CORPORATE,BOARD,CONTROLLER,MAIN,TEMPLATE,API])
 for(const call of options.calls.filter(r=>r.url===API))assert.equal(call.init.body,requestBody)
 assert.equal(readSourceObservationEvidence(jobs,'aeriestechnology').companyIndiaTotal,null)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.verifiedEmpty,true);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.nativePublishedTotal,null)
 assert.equal(audit.closingNativeEmptyContractMatches,true)
 assert.equal(audit.nativeOpeningModel.payload.d,'');assert.equal(audit.nativeClosingModel.payload.d,'')
 assert.equal(audit.retainedResponses.length,12)
})

test('unbound empty wrapper remains unknown in the native row reader',()=>assert.throws(()=>readAeriesRows({d:''})))
test('documented empty Jobs arrays cannot override the company lifecycle cleanup hold',async()=>{
 const jobs=await runNativeAeries(scenario(r=>{if(r.url===API)r.body=JSON.stringify({d:JSON.stringify({Jobs:[],JobSuggestion:[]})})}))
 assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const [label,payload]of [
 ['missing d',{}],['null d',{d:null}],['whitespace d',{d:' '}],['array d',{d:[]}],
 ['error envelope',{d:'',Error:'service unavailable'}],['failed envelope',{d:'',Success:false}],
 ['conflicting rows',{d:'',Jobs:[{id:1}]}],['contradictory count',{d:'',total:5}],
])test(label+' cannot become verified zero',async()=>{
 await assert.rejects(runNativeAeries(scenario(r=>{if(r.url===API)r.body=JSON.stringify(payload)})))
})

for(const [label,change]of [
 ['filtered publisher configuration',s=>s.replace('var filterDataSource = [];','var filterDataSource = [{CategoryName:"Location",Filters:["India"]}];')],
 ['missing global filter with local shadow remaining',s=>s.replace('var filterDataSource = [];','')],
 ['inactive configuration program',s=>s.replace(/<script\b[^>]*>(?=\s*\/\/WPC:CareerSearchJobs_Customisation)/,'<script type="application/ld+json">')],
 ['another active filter mutation',s=>s.replace('</body>','<script>filterDataSource.push({CategoryName:"Location",Filters:["India"]})</script></body>')],
])test(label+' rejects the empty contract',async()=>{
 const original=text(observed.find(r=>r.url===BOARD)),changed=change(original);assert.notEqual(changed,original)
 await assert.rejects(runNativeAeries(scenario(r=>{if(r.url===BOARD)r.body=changed})))
})

for(const url of [CORPORATE,BOARD,CONTROLLER,MAIN,TEMPLATE])test('closing authority change rejects for '+new URL(url).pathname,async()=>{
 await assert.rejects(runNativeAeries(scenario((r,ctx)=>{if(ctx.url===url&&ctx.count===2)r.body=url===CORPORATE?r.body.replaceAll('aeriestechnology.talentrecruit.com','other.talentrecruit.com'):url===BOARD?r.body.replaceAll('Aeries Technology','Other Employer'):r.body+'\n// changed current contract'})))
})

test('closing inventory must retain the reviewed empty response kind',async()=>{
 await assert.rejects(runNativeAeries(scenario((r,ctx)=>{if(ctx.url===API&&ctx.count===2)r.body=JSON.stringify({d:JSON.stringify({Jobs:[],JobSuggestion:[]})})})))
})
for(const status of [202,302,403,429,500])test('HTTP '+status+' cannot become empty success',async()=>{
 await assert.rejects(runNativeAeries(scenario(r=>{if(r.url===API)r.status=status})))
})
test('redirected native listing is rejected',async()=>{
 await assert.rejects(runNativeAeries(scenario(r=>{if(r.url===API)r.url='https://other.example/Search/'})))
})
test('abort after closing inventory cannot return a successful zero',async()=>{
 const controller=new AbortController()
 await assert.rejects(runNativeAeries({...scenario((r,ctx)=>{if(ctx.url===API&&ctx.count===2)controller.abort(new Error('caller abort'))}),signal:controller.signal}),/abort/)
})
