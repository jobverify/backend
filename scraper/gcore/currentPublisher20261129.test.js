import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,readGcoreEvidence,CAREERS_URL} from './script.js'
import {API_URL} from './native.js'
import {verifyCurrentDocumentActivation} from './currentPublisher.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-publisher-20261129.json.gz',import.meta.url)))),packets=fixture.packets
const text=p=>Buffer.from(p.bodyBase64,'base64').toString(),sha=v=>createHash('sha256').update(v).digest('hex'),hash=v=>sha(JSON.stringify(v))
const failure=async p=>{try{await p}catch(e){return e}assert.fail('Expected native contract failure')}
const execute=async(change=()=>{},options={})=>{
 const calls=[],visits=new Map();let audit
 const read=async(url,kind)=>{
  assert.notEqual(url,'https://careers.smartrecruiters.com/Gcore','The current native graph does not declare the legacy board')
  const p=packets.find(p=>p.url===url);assert.ok(p,'Only the exact complete current native graph: '+url)
  const visit=(visits.get(url)||0)+1;visits.set(url,visit);calls.push(url)
  const value={status:p.status,url:p.finalUrl,contentType:p.contentType,body:text(p)};change(value,url,visit)
  return kind==='page'?value:kind==='json'?JSON.parse(value.body):value.body
 }
 const jobs=await run({fetchText:url=>read(url,'text'),fetchPage:url=>read(url,'page'),fetchJson:url=>read(url,'json'),onAudit:a=>{audit=a},...options})
 return{jobs,audit,calls,visits,evidence:readGcoreEvidence(jobs),inventory:readInventoryEvidence(jobs)}
}
const mutateJSON=(response,operation)=>{const payload=JSON.parse(response.body);operation(payload);response.body=JSON.stringify(payload)}
const firstId=JSON.parse(text(packets.find(p=>p.url===API_URL+'?limit=100'))).content[0].id

test('the current native prefix fixture contains only twenty-nine genuine complete original HTTP200s',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.publisherJavaScriptExecuted,false);assert.equal(fixture.liveClosingSnapshotIncluded,false);assert.equal(packets.length,29)
 for(const p of packets){const body=Buffer.from(p.bodyBase64,'base64');assert.equal(body.length,p.bodyBytes);assert.equal(sha(body),p.bodySHA256);assert.equal(p.status,200);assert.equal(p.bodyOriginalRetained,true)}
 assert.equal(packets.filter(p=>p.url.endsWith('.js')).length,11)
})

test('both complete current documents accept only the reviewed coherent November29 activation class',()=>{
 for(const p of packets.filter(p=>[CAREERS_URL,'https://gcore.com/open-positions'].includes(p.url)))assert.match(verifyCurrentDocumentActivation(text(p),p.url),/^[a-f0-9]{64}$/)
})

test('the exact current default dispatch retains native observations without reading an undeclared legacy board',async()=>{
 const {jobs,evidence,calls,inventory}=await execute()
 assert.equal(jobs.length,0);assert.equal(calls.length,43);assert.equal(evidence.observedNativeRecords,15);assert.equal(evidence.observedPublicRecords,15)
 assert.equal(evidence.nativeBoardRead,false);assert.equal(evidence.boardIdsMatchApi,null);assert.equal(evidence.currentUIInventoryQualified,false);assert.equal(evidence.criteriaQualificationComplete,false);assert.equal(evidence.applicationQualificationComplete,false)
 assert.equal(evidence.currentPublisherProof.opening.resources.length,11);assert.equal(evidence.currentPublisherProof.closing.resources.length,11)
 assert.equal(evidence.currentPublisherProof.opening.nativeObservationOnly,true);assert.equal(evidence.currentPublisherProof.opening.nativeBoardDeclared,false)
 assert.equal(evidence.rawNativeListingRecords.length,15);assert.equal(evidence.rawNativeDetailRecords.length,15);assert.equal(evidence.rawClosingNativeListingRecords.length,15)
 assert.equal(evidence.companyGlobalTotal,null);assert.equal(evidence.companyIndiaTotal,null);assert.equal(evidence.sourceScopeComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false)
 assert.equal(inventory.status,'discovery-only');assert.equal(inventory.listingComplete,false);assert.equal(inventory.indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(evidence.explicitIndiaRecords,0);assert.ok(evidence.unknownCountryRecords>0);assert.equal(evidence.publisherJavaScriptExecuted,false);assert.equal(evidence.applicationActions,0)
})

test('complete opening/closing native payloads, details and unknown fields are preserved',async()=>{
 const {evidence}=await execute((response,url)=>{if(url===API_URL+'?limit=100')mutateJSON(response,p=>{p.uninterpretedNativeMetadata={country:'not-an-eligibility-field',nested:[null,false,{a:1}]}})})
 const listing=JSON.parse(text(packets.find(p=>p.url===API_URL+'?limit=100')));listing.uninterpretedNativeMetadata={country:'not-an-eligibility-field',nested:[null,false,{a:1}]}
 assert.equal(hash(evidence.rawOpeningNativePayload),hash(listing));assert.equal(hash(evidence.rawClosingNativePayload),hash(listing))
 for(const detail of evidence.rawNativeDetailRecords){const p=packets.find(p=>p.url===API_URL+'/'+detail.id);assert.equal(hash(detail),hash(JSON.parse(text(p))),'Complete native detail model SHA '+p.url)}
})

test('even an authored fully agreeing native India record cannot qualify current UI output',async()=>{
 const {jobs,evidence}=await execute((response,url)=>{if(!url.startsWith(API_URL))return;mutateJSON(response,p=>{
  const row=Array.isArray(p.content)?p.content.find(r=>r.id===firstId):p.id===firstId?p:null
  if(!row)return;row.location={city:'Pune',region:'Maharashtra',country:'in',fullLocation:'Pune, India',address:'Pune, India',remote:true,hybrid:false}
  for(const f of row.customField||[])if(f.fieldId==='COUNTRY'){f.valueId='IN';f.valueLabel='India'}
 })})
 assert.equal(evidence.explicitIndiaRecords,1);assert.equal(jobs.length,0);assert.equal(evidence.currentUIInventoryQualified,false);assert.equal(evidence.companyIndiaTotal,null)
})

for(const [label,change]of[
 ['detail title',(p)=>{p.name='Unrelated native role'}],
 ['detail country',(p)=>{p.location.country='in'}],
 ['detail tenant',(p)=>{p.company.identifier='AnotherCompany'}],
 ['detail native URL',(p)=>{p.applyUrl='https://foreign.example/'+p.id}],
])test('changed '+label+' remains terminal before any successful native audit',async()=>{
 const e=await failure(execute((response,url)=>{if(url===API_URL+'/'+firstId)mutateJSON(response,change)}));assert.match(e.message,/native.*(?:identity|mismatch|disagree)|detail/i)
})

test('a changed native closing cohort cannot certify a complete or empty inventory',async()=>{
 const e=await failure(execute((response,url,visit)=>{if(url===API_URL+'?limit=100'&&visit===2)mutateJSON(response,p=>{p.content.pop();p.totalFound--})}));assert.match(e.message,/closing.*(?:cohort|identity|changed)|snapshot/i)
})

for(const file of['chunk-3AN6IXSJ.js','chunk-IJ4HZVTD.js'])test('every original byte of the current complete programme remains bound: '+file,async()=>{
 let nativeReads=0
 const e=await failure(execute((response,url)=>{if(url.startsWith(API_URL))nativeReads++;if(url.endsWith('/'+file))response.body+='\n/* changed complete native programme */'}));assert.match(e.message,/unreviewed complete mounted vacancy program/);assert.equal(nativeReads,0)
})

test('a cached hydration change outside the six paired SSR IDs remains unreviewed',async()=>{
 let nativeReads=0
 const e=await failure(execute((response,url)=>{if(url.startsWith(API_URL))nativeReads++;if(url===CAREERS_URL){const old='"pageBuilderActive":false';assert.ok(response.body.includes(old));response.body=response.body.replace(old,'"pageBuilderActive":true')}}));assert.match(e.message,/unreviewed complete document activation/);assert.equal(nativeReads,0)
})

test('a mixed publisher/positions main programme tuple remains rejected',async()=>{
 const e=await failure(execute((response,url)=>{if(url==='https://gcore.com/open-positions')response.body=response.body.replace('/main-RSV6WOBN.js','/main-BEJHN4PW.js')}));assert.match(e.message,/unreviewed complete document activation|deployment tuple/)
})

test('current native audit callback receives an owned complete model',async()=>{
 const {evidence}=await execute(undefined,{onAudit:a=>{a.rawNativeListingRecords.length=0;a.rawOpeningNativePayload.content.length=0}})
 assert.equal(evidence.rawNativeListingRecords.length,15);assert.equal(evidence.rawOpeningNativePayload.content.length,15)
})

test('caller cancellation retains priority over an asynchronous current audit failure',async()=>{
 const controller=new AbortController(),reason=Error('caller cancellation'),callback=Error('audit failure')
 const e=await failure(execute(undefined,{signal:controller.signal,onAudit:async()=>{controller.abort(reason);throw callback}}));assert.equal(e,reason)
})

test('a noncancel current audit callback failure preserves its exact identity',async()=>{
 const reason=Error('audit failure');assert.equal(await failure(execute(undefined,{onAudit:()=>{throw reason}})),reason)
})
