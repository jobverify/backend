import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createAngelOneScraper,run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-20261205.json.gz',import.meta.url))))
const bodyOf=row=>Buffer.from(row.bodyBase64,'base64').toString('utf8')
function harness(mutate=()=>{}){
 const requests=[]
 const fetchImpl=async(url,options={})=>{
  const method=options.method||'GET',body=options.body?JSON.parse(options.body):undefined
  const row=fixture.responses.find(row=>row.requestedUrl===url&&(row.requestMethod||'GET')===method&&JSON.stringify(row.requestBody)===JSON.stringify(body))
  assert.ok(row,'unexpected request '+method+' '+url)
  const state={url,status:row.status,headers:row.headers,body:bodyOf(row),method,requestBody:body,index:requests.length,requests}
  mutate(state);requests.push({url,method,body})
  const response=new Response(state.body,{status:state.status,headers:state.headers});Object.defineProperty(response,'url',{value:state.url});return response
 }
 return{requests,fetchImpl,requestIntervalMs:0}
}
test('registered Angel One collector recovers both actual published India roles with full native criteria',async()=>{
 const h=harness(),result=await createAngelOneScraper(h).collect()
 assert.deepEqual(result.jobs.map(job=>job.jobId),['7403','7399'])
 assert.equal(result.sourceScopeComplete,true)
 assert.equal(result.inventoryEvidence.listingComplete,true)
 for(const job of result.jobs){assert.equal(job.country,'India');assert.equal(job.sourceNativeCountry,null);assert.equal(job.sourceCountryInferredFromCity,true);assert.equal(job.sourceDetailComplete,true);assert.equal(job.postingDate,null);assert.equal(job.closingDate,null);assert.ok(job.jobDescription.length>2000)}
 assert.ok(result.jobs[1].jobDescription.includes('Hadoop'))
 assert.equal(result.finalCensusAfterClosingDetails,true)
 assert.equal(result.companyGlobalTotal,null)
 assert.ok(h.requests.filter(row=>row.method==='POST').every(row=>/\/(?:reqlist\/get|requisition\/object)$/.test(row.url)))
})
test('registered run retains the configured complete inventory evidence',async()=>{
 const jobs=await run(harness());assert.equal(jobs.length,2);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})
test('a caller cap returns coverage evidence instead of claiming the truncated result is complete',async()=>{
 const result=await createAngelOneScraper({...harness(),maxJobs:1}).collect()
 assert.equal(result.jobs.length,1);assert.equal(result.sourceScopeComplete,false);assert.equal(result.inventoryEvidence.indiaFacetCount,null)
 assert.equal(result.failures[0].reason,'caller-result-cap')
})
test('an explicit conflicting native country holds the affected role while preserving its source record',async()=>{
 const h=harness(state=>{if(state.requestBody?.reqId==='7399'){const data=JSON.parse(state.body);data.data.reqDetailsBO.countryCode='US';state.body=JSON.stringify(data)}})
 const result=await createAngelOneScraper(h).collect()
 assert.deepEqual(result.jobs.map(job=>job.jobId),['7403']);assert.equal(result.sourceScopeComplete,false)
 assert.equal(result.failures[0].reason,'native-workplace-or-country-unqualified');assert.equal(result.failures[0].nativeRecord.detail.countryCode,'US')
})
test('unknown, empty and remote-only native workplaces cannot borrow India from company prose',async()=>{
 for(const location of ['Boston','','Remote']){
  const h=harness(state=>{
   if(state.url==='https://www.angelone.in/careers')for(const key of ['location','locationAddress','office','address'])state.body=state.body.replaceAll('\\"'+key+'\\":\\"Bengaluru\\"','\\"'+key+'\\":\\"'+location+'\\"')
   if(state.url.endsWith('/reqlist/get')){const data=JSON.parse(state.body);for(const row of data.reqDetailsBOList){row.location=location;row.locationAddress=location;row.locationList=[{office:location,address:location}]}state.body=JSON.stringify(data)}
   if(state.url.endsWith('/requisition/object')){const data=JSON.parse(state.body);data.data.reqDetailsBO.locationList=[{office:location,address:location}];state.body=JSON.stringify(data)}
  })
  const result=await createAngelOneScraper(h).collect();assert.equal(result.jobs.length,0);assert.equal(result.inventoryEvidence.status,'coverage-gap');assert.equal(result.inventoryEvidence.indiaFacetCount,null);assert.equal(result.failures.length,2)
 }
})
test('explicit native India country fields take precedence over geography inference',async()=>{
 const h=harness(state=>{
  if(state.url==='https://www.angelone.in/careers')state.body=state.body.replaceAll('\\"countryCode\\":null','\\"countryCode\\":\\"IN\\"')
  if(state.url.endsWith('/reqlist/get')){const data=JSON.parse(state.body);for(const row of data.reqDetailsBOList)row.countryCode='IN';state.body=JSON.stringify(data)}
 })
 const result=await createAngelOneScraper(h).collect();assert.equal(result.jobs.length,2)
 for(const job of result.jobs){assert.equal(job.sourceNativeCountry,'India');assert.equal(job.sourceCountryInferredFromCity,false);assert.equal(job.sourceCountryEvidence.publisherCountryExplicit,true)}
})
test('empty own criteria and unequal authored criteria remain held',async()=>{
 for(const change of [()=>'',html=>html+'<p>Additional mandatory qualification: licensed pilot.</p>']){
  const h=harness(state=>{if(state.requestBody?.reqId==='7399'){const data=JSON.parse(state.body);data.data.reqDetailsBO.jdDisplay=change(data.data.reqDetailsBO.jdDisplay);state.body=JSON.stringify(data)}})
  const result=await createAngelOneScraper(h).collect();assert.deepEqual(result.jobs.map(job=>job.jobId),['7403']);assert.equal(result.inventoryEvidence.listingComplete,false);assert.match(result.failures[0].reason,/criteria/)
 }
})
test('a missing or foreign employer tenant cannot authorize a source',async()=>{
 const h=harness(state=>{if(state.url.includes('/details_by_shortname/')){const data=JSON.parse(state.body);data.clientName='Unrelated Employer';state.body=JSON.stringify(data)}})
 await assert.rejects(createAngelOneScraper(h).collect(),/tenant conflict/)
})
test('wrong requisition identity and unpublished own roles fail closed',async()=>{
 for(const change of [row=>{row.reqId=9999},row=>{row.requisitionPublished=false},row=>{row.reqTitle='Another role'}]){
  const h=harness(state=>{if(state.requestBody?.reqId==='7399'){const data=JSON.parse(state.body);change(data.data.reqDetailsBO);state.body=JSON.stringify(data)}})
  await assert.rejects(createAngelOneScraper(h).collect(),/identity\/publication/)
 }
})
test('closing criteria changes cannot be reported as a stable complete inventory',async()=>{
 let seen=0;const h=harness(state=>{if(state.requestBody?.reqId==='7399'&&++seen===2){const data=JSON.parse(state.body);data.data.reqDetailsBO.mandatorySkillList.push('New required skill');state.body=JSON.stringify(data)}})
 await assert.rejects(createAngelOneScraper(h).collect(),/closing full native inventory/)
})
test('the last census runs after both closing detail reads and detects inventory changes',async()=>{
 let seen=0;const h=harness(state=>{if(state.url.endsWith('/reqlist/get')&&++seen===3){const detailReads=state.requests.filter(row=>row.url.endsWith('/requisition/object'));assert.equal(detailReads.length,4);const data=JSON.parse(state.body);data.reqDetailsBOList.pop();state.body=JSON.stringify(data)}})
 await assert.rejects(createAngelOneScraper(h).collect(),/inventory disagree/);assert.equal(seen,3)
})
test('request-specific response metadata is retained without being mistaken for changed vacancy criteria',async()=>{
 const h=harness(state=>{if(state.url.endsWith('/requisition/object')){const data=JSON.parse(state.body);data.requestId=String(state.index);data.ts=state.index;data.data.activeApplicationCount=state.index;state.body=JSON.stringify(data)}})
 const result=await createAngelOneScraper(h).collect();assert.equal(result.jobs.length,2);assert.equal(result.sourceScopeComplete,true)
 assert.equal(new Set(result.responses.filter(row=>row.url.endsWith('/requisition/object')).map(row=>row.parsedBody.requestId)).size,4)
})
test('changed renderer and native endpoint programs are rejected before their data can be trusted',async()=>{
 for(const suffix of ['page-20f2603a3241ea56.js','careers-integration.js','wow-global-classes.js','/careers.js']){
  const h=harness(state=>{if(state.url.endsWith(suffix))state.body=suffix.startsWith('page-')?state.body.replace('/remote/i','/remotes/i'):state.body+'\n// modified native program'})
  await assert.rejects(createAngelOneScraper(h).collect(),/program changed|renderer/)
 }
})
test('unbound or duplicate Flight data is rejected rather than treated as empty',async()=>{
 for(const change of [text=>text.replaceAll('self.__next_f.push','window.fake.push'),text=>text.replaceAll('\\"unavailable\\":false','\\"unavailable\\":true'),text=>text.replaceAll('\\"reqId\\":7403','\\"reqId\\":7399')]){
  const h=harness(state=>{if(state.url==='https://www.angelone.in/careers')state.body=change(state.body)})
  await assert.rejects(createAngelOneScraper(h).collect(),/Flight|unavailable|duplicate/)
 }
})
test('HTTP denial stops the collection without returning zero or trying another route',async()=>{
 const h=harness(state=>{if(state.url.endsWith('/reqlist/get'))state.status=429})
 await assert.rejects(createAngelOneScraper(h).collect(),error=>error.status===429&&error.abortRetries)
 assert.ok(h.requests.at(-1).url.endsWith('/reqlist/get'));assert.equal(h.requests.filter(row=>row.url.endsWith('/reqlist/get')).length,1)
})
test('redirected public data is rejected',async()=>{
 const h=harness(state=>{if(state.url.endsWith('/reqlist/get'))state.url='https://unrelated.example/jobs'})
 await assert.rejects(createAngelOneScraper(h).collect(),/final URL/)
})
export {fixture,harness,bodyOf}
