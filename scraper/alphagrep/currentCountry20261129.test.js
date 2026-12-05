import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,HOMEPAGE_URL,CAREERS_HOME_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-country-20261129.json.gz',import.meta.url))))
const sha=value=>createHash('sha256').update(value).digest('hex'),text=p=>Buffer.from(p.bodyBase64,'base64').toString()
const devops='https://www.alpha-grep.com/career-opportunity/?jid=6902979002'
function replay(change=(url,value)=>value){
 const reads=[],audits=[]
 const fetchText=async url=>{reads.push(url);const packet=fixture.packets.find(p=>p.url===url);assert.ok(packet,'Current original declared URL '+url);return change(url,text(packet))}
 return {reads,audits,options:{fetchText,requestIntervalMs:0,now:()=> '2026-11-29T05:00:00.000Z',onNativeAudit:audit=>{audits.push(audit)}}}
}
const observed=async(change,extra={})=>{const r=replay(change);const jobs=await run({...r.options,...extra});return {...r,jobs,audit:r.audits.at(-1)}}

test('AlphaGrep fixture retains18 complete genuine public originals and no fabricated closing or country authority',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.publisherJavaScriptExecuted,false);assert.equal(fixture.companyInventoryQualified,false);assert.equal(fixture.separatelyCapturedClosingSnapshot,false)
 assert.equal(fixture.packets.length,18)
 for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bodyBytes);assert.equal(sha(bytes),p.bodySHA256);assert.equal(p.status,200);assert.equal(p.finalUrl,p.url)}
})

test('AlphaGrep actual current exported default retains all12 native records and cannot manufacture four India vacancies from cities',async()=>{
 const {jobs,audit,reads}=await observed()
 assert.equal(jobs.length,0);assert.equal(audit.observedRecordCount,12);assert.equal(audit.records.length,12)
 assert.equal(audit.unknownCountryObservations,12);assert.equal(audit.countryVerifiedIndiaObservations,0)
 assert.ok(audit.records.every(row=>row.country===null&&row.city===null&&row.sourceCountryScopeUnresolved===true))
 assert.equal(reads.filter(url=>url.includes('/career-opportunity/')).length,12)
 assert.ok(reads.every(url=>!url.includes('/api/')&&!url.includes('greenhouse.io')))
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.companyScopeComplete,false);assert.equal(audit.nativeCurrentClientQualified,false)
})

test('AlphaGrep preserves complete original descriptions and role models while renderer, employer, availability and application scopes remain held',async()=>{
 const {audit}=await observed(),record=audit.records.find(row=>row.jobId==='6902979002')
 assert.equal(record.sourceNativeRecord.url,devops);assert.equal(record.sourceNativeRecord.originalHTML,text(fixture.packets.find(p=>p.url===devops)))
 assert.equal(record.sourceNativeRecord.model.tag,'root');assert.ok(record.sourceNativeRecord.descriptionHTML.includes('About the Company'))
 assert.ok(record.sourceNativeRecord.descriptionHTML.length>3000);assert.equal(record.sourceNativeRecord.title,'Devops Engineer')
 assert.equal(record.sourceDetailComplete,false);assert.equal(record.sourceRenderedCriteriaComplete,false);assert.equal(record.sourceEmployerQualified,false)
 assert.equal(record.sourceAvailabilityVerified,false);assert.equal(record.sourceApplicationQualificationComplete,false)
 assert.equal(record.sourceListingComplete,false);assert.equal(record.lifecycleCleanupAllowed,false)
 assert.equal(audit.generalSubmissionRecords,1);assert.equal(audit.observedVacancyCount,11);assert.equal(audit.recordKind,'mixed')
})

for(const label of ['India','Pan India','Mumbai, India','Indianapolis, IN','Remote','Bangalore'])test('AlphaGrep current literal native workplace country stays bound to its own role: '+label,async()=>{
 const {audit}=await observed((url,value)=>url===devops?value.replace('AlphaGrep - Bangalore','AlphaGrep - '+label):value)
 const record=audit.records.find(row=>row.jobId==='6902979002'),expected=['India','Pan India','Mumbai, India'].includes(label)?'India':null
 assert.equal(record.country,expected);assert.equal(record.sourceCountryScopeUnresolved,expected===null)
 assert.equal(record.sourceApplicationQualificationComplete,false);assert.equal(record.sourceDetailComplete,false)
})

test('AlphaGrep metadata-free controls retain explicit evidence limits and cannot establish a complete company inventory',async()=>{
 const {jobs,audit}=await observed();assert.equal(audit.metadataFreeControl,true)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(readSourceObservationEvidence(jobs,'alphagrep').observedRecordCount,12)
})

test('AlphaGrep real catalog and standard assessment preserve all12 observations with no India jobs or cleanup',async()=>{
 const r=replay(),provider=getScraperCatalog().find(p=>p.source==='alphagrep'),jobs=await createCatalogScraper(provider).run({...r.options,softFailureRecovery:false})
 assert.equal(jobs.length,0);assert.equal(r.audits.at(-1).records.length,12)
 const assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(assessment.indiaJobs,0);assert.equal(assessment.eligibleJobs,0);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.zeroJobEvidence,'coverage-gap');assert.equal(assessment.cleanupOptions.replaceExisting,false)
 assert.equal(readSourceObservationEvidence(jobs,'alphagrep').companyIndiaTotal,null)
})

test('AlphaGrep a foreign current role link is rejected before a public detail request',async()=>{
 const r=replay((url,value)=>url===CAREERS_HOME_URL?value.replace('/career-opportunity/?jid=6902979002','https://foreign.invalid/career-opportunity/?jid=6902979002'):value)
 await assert.rejects(run(r.options),/native.*(?:role|origin|link|URL)/i)
 assert.deepEqual(r.reads,[HOMEPAGE_URL,CAREERS_HOME_URL])
})

test('AlphaGrep unrelated or absent native detail title cannot lend country or criteria to a listed role',async()=>{
 for(const change of [value=>value.replace('class="jobTitle">Devops Engineer','class="jobTitle">Unrelated role'),value=>value.replace('class="jobTitle"','class="unrelated"')]){
  const r=replay((url,value)=>url===devops?change(value):value)
  await assert.rejects(run(r.options),/native.*(?:title|identity)/i)
 }
})

test('AlphaGrep caller cancellation and audit observer errors preserve the exact caller reason',async()=>{
 const reason=Object.freeze(Error('Original caller cancellation')),r=replay()
 await assert.rejects(run({...r.options,signal:AbortSignal.abort(reason)}),error=>error===reason);assert.equal(r.reads.length,0)
 for(const asynchronous of [false,true]){
  const controller=new AbortController(),replacement=Error('Audit replacement'),c=replay()
  await assert.rejects(run({...c.options,signal:controller.signal,onNativeAudit:()=>{controller.abort(reason);if(asynchronous)return Promise.reject(replacement);throw replacement}}),error=>error===reason)
 }
 const failure=Object.freeze(Error('Original observer error')),c=replay()
 await assert.rejects(run({...c.options,onNativeAudit:()=>{throw failure}}),error=>error===failure)
})

test('AlphaGrep exact registered transport consumes14 complete actual HTML originals while every public qualification hold remains',async()=>{
 const reads=[],audits=[]
 const jobs=await run({requestIntervalMs:0,onNativeAudit:value=>{audits.push(value)},fetchImpl:async(url,init)=>{
  reads.push(url);assert.equal(init.method,'GET');assert.equal(init.body,undefined);assert.equal(init.redirect,'manual')
  const packet=fixture.packets.find(p=>p.url===url);assert.ok(packet)
  const raw=Buffer.from(packet.rawHeadersBase64??packet.storedRedactedHeadersBase64,'base64').toString('latin1'),headers=new Headers()
  for(const line of raw.trim().split(/\r?\n\r?\n/).at(-1).split(/\r?\n/).slice(1)){const at=line.indexOf(':');if(at>0&&!/^set-cookie:/i.test(line))headers.append(line.slice(0,at),line.slice(at+1).trim())}
  return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers}),'url',{value:packet.finalUrl})
 }})
 assert.equal(reads.length,14);assert.equal(jobs.length,0);assert.equal(audits[0].metadataFreeControl,false)
 assert.equal(audits[0].retainedResponses.length,14);assert.ok(audits[0].retainedResponses.every(p=>p.status===200))
 assert.equal(readInventoryEvidence(jobs).firstParty,true);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('AlphaGrep known HTTP403 wins over changed final URL and unreadable denial body with no later requests',async()=>{
 const calls=[];let bodyReads=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async(url)=>{
  calls.push(url);return {status:403,url:'https://foreign.invalid/blocked',text:async()=>{bodyReads++;throw Error('No denial body read permitted')}}
 }}),error=>error?.status===403&&error.code==='ALPHAGREP_PUBLIC_HTTP'&&error.abortRetries===true&&error.lifecycleCleanupAllowed===false)
 assert.deepEqual(calls,[HOMEPAGE_URL]);assert.equal(bodyReads,0)
})

test('AlphaGrep HTTP200 with foreign final identity or nonHTML content is held before parsing or native-role recovery',async()=>{
 for(const [url,type]of [['https://foreign.invalid/','text/html'],[HOMEPAGE_URL,'application/json']]){
  const calls=[];let bodyReads=0
  await assert.rejects(run({requestIntervalMs:0,fetchImpl:async requested=>{
   calls.push(requested);return {status:200,url,headers:new Headers({'content-type':type}),text:async()=>{bodyReads++;return '{}'}}
  }}),/final URL changed|MIME changed/)
  assert.deepEqual(calls,[HOMEPAGE_URL]);assert.equal(bodyReads,0)
 }
})

test('AlphaGrep late public response after caller abort is disposed once without parsing or callback emission',async()=>{
 const controller=new AbortController(),reason=Object.freeze(Error('Caller owns cancellation'));let resolveFetch,cancelled=0,bodyReads=0,audits=0
 const pending=run({signal:controller.signal,requestIntervalMs:0,onNativeAudit:()=>{audits++},fetchImpl:()=>new Promise(resolve=>{resolveFetch=resolve})})
 await new Promise(resolve=>setImmediate(resolve));assert.equal(typeof resolveFetch,'function')
 controller.abort(reason);await assert.rejects(pending,error=>error===reason)
 resolveFetch({status:200,url:HOMEPAGE_URL,body:{cancel:async()=>{cancelled++}},text:async()=>{bodyReads++;return 'unobserved late body'}})
 await new Promise(resolve=>setImmediate(resolve));assert.equal(cancelled,1);assert.equal(bodyReads,0);assert.equal(audits,0)
})

test('AlphaGrep two explicit countries and a hidden India label cannot be collapsed to a single country',async()=>{
 for(const label of ['India, Canada','Mumbai, India, Canada','<span hidden>India</span>Bangalore']){
  const {audit}=await observed((url,value)=>url===devops?value.replace('AlphaGrep - Bangalore','AlphaGrep - '+label):value)
  const row=audit.records.find(r=>r.jobId==='6902979002');assert.equal(row.country,null);assert.equal(row.sourceCountryScopeUnresolved,true)
 }
})

test('AlphaGrep empty or duplicate active native role lists remain unavailable rather than verified empty',async()=>{
 for(const mutate of [value=>value.replace(/(<ul class="result-list">)[\s\S]*?(<\/ul>)/,'$1$2'),value=>value.replace('/career-opportunity/?jid=8452018002','/career-opportunity/?jid=8720225002')]){
  const r=replay((url,value)=>url===CAREERS_HOME_URL?mutate(value):value)
  await assert.rejects(run(r.options),/native.*(?:empty|duplicate)/i);assert.deepEqual(r.reads,[HOMEPAGE_URL,CAREERS_HOME_URL])
 }
})

test('AlphaGrep rejected public metadata disposes each unread body once without reading it',async()=>{
 for(const [status,url,type]of [[403,HOMEPAGE_URL,'text/html'],[200,'https://foreign.invalid/','text/html'],[200,HOMEPAGE_URL,'application/json']]){
  let cancelled=0,bodyReads=0
  await assert.rejects(run({requestIntervalMs:0,fetchImpl:async()=>({status,url,headers:new Headers({'content-type':type}),body:{cancel:async()=>{cancelled++}},text:async()=>{bodyReads++;return 'unread'}})}))
  assert.equal(cancelled,1);assert.equal(bodyReads,0)
 }
})

test('AlphaGrep failed or cancelled body consumption disposes once while preserving the original cause',async()=>{
 for(const cancellation of [false,true]){
  const controller=new AbortController(),reason=Object.freeze(Error('Original body cause'));let cancelled=0
  await assert.rejects(run({signal:controller.signal,requestIntervalMs:0,fetchImpl:async()=>({status:200,url:HOMEPAGE_URL,headers:new Headers({'content-type':'text/html'}),body:{cancel:async()=>{cancelled++}},text:async()=>{if(cancellation)controller.abort(reason);throw reason}})}),error=>error===reason)
  assert.equal(cancelled,1)
 }
})

test('AlphaGrep a second country in either native workplace prevents borrowing a single country from the other surface',async()=>{
 for(const ambiguousListing of [false,true]){
  const {audit}=await observed((url,value)=>{
   if(url===CAREERS_HOME_URL){const changed=value.replace("class='jobLocation'>Bangalore","class='jobLocation'>"+(ambiguousListing?'India, Canada':'India'));assert.notEqual(changed,value);return changed}
   if(url===devops)return value.replace('AlphaGrep - Bangalore','AlphaGrep - '+(ambiguousListing?'India':'India, Canada'))
   return value
  })
  const row=audit.records.find(r=>r.jobId==='6902979002');assert.equal(row.country,null);assert.equal(row.sourceCountryScopeUnresolved,true)
 }
})
