import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-official-20261206.json.gz',import.meta.url))))
const LIST='https://careers.renew.com/search/?createNewAlert=false&q=&locationsearch='
const FIRST='https://careers.renew.com/job/Junior-Engineer-Wind-O-&-M/59119444/'
const fixedNow=()=>fixture.startedAt
const replay=(edit=packet=>packet.body)=>{
  const reads=[],uses=new Map()
  const fetchImpl=async(url,options={})=>{
    const n=uses.get(url)||0,packets=fixture.packets.filter(packet=>packet.url===url)
    // Unit replay only: reuse the retained closing census for the new final
    // census. Fresh registered verification must capture every request itself.
    const packet=packets[n]||(n===2&&!url.includes('/job/')?packets.at(-1):null)
    assert.ok(packet,'Only captured first-party read routes: '+url)
    assert.equal(options.method||'GET','GET');assert.equal(options.body,undefined)
    uses.set(url,n+1);reads.push(url)
    const body=edit(packet),response=new Response(body,{status:packet.status,headers:packet.headers})
    Object.defineProperty(response,'url',{value:packet.responseURL});return response
  }
  return{reads,options:{fetchImpl,now:fixedNow,requestIntervalMs:0,timeoutMs:90000,collectionBudgetMs:90000}}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked ReNew network')}))

test('current official ReNew inventory returns own criteria and explicit India evidence with coverage holds',async t=>{
  const {reads,options}=replay();t.mock.method(globalThis,'fetch',options.fetchImpl)
  const jobs=await run(options),audit=jobs.nativeCollectionEvidence
  assert.equal(audit.observedListingCount,67)
  assert.ok(jobs.length>0)
  assert.equal(jobs.length+(audit.exclusions?.length||0)+(audit.failures?.length||0),67)
  const job=jobs.find(job=>job.jobId==='59119444')
  assert.equal(job.title,'Junior Engineer - Wind O & M');assert.equal(job.country,'India')
  assert.match(job.jobDescription,/Key Responsibilities/);assert.match(job.jobDescription,/Support site audits/)
  assert.match(job.jobDescription,/We demonstrate equality and integrity/)
  assert.equal(job.postingDate,'2026-12-05T02:00:00.000Z')
  assert.equal(job.nativePublicationDateProvenance.raw,'Sat Dec 05 02:00:00 UTC 2026')
  assert.equal(audit.listingPaginationComplete,true);assert.equal(audit.closingFullNativeInventoryMatch,true)
  assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
  for(const job of jobs){assert.equal(job.sourceScopeComplete,false);assert.equal(job.sourceListingComplete,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.equal(job.applicationVisited,false)}
  assert.equal(reads.length,167)
  assert.ok(reads.every(url=>!url.includes('linkedin.com')))
  const brief=jobs.find(job=>job.jobId==='62102344')
  assert.match(brief.jobDescription,/Multi-state sales leadership/)
  assert.match(jobs.find(job=>job.jobId==='56795044').jobDescription,/risk management and internal audit function/)
  assert.ok(audit.failures.some(row=>row.id==='57064644'&&row.reason==='native-role-criteria-unavailable'))
  assert.ok(!jobs.some(job=>job.jobId==='57064644'))
  assert.equal(jobs.find(job=>job.jobId==='50250144').closingDate,null)
})

for(const [name,match,edit,pattern] of [
  ['missing employer delegation',p=>p.url==='https://www.renew.com/growth-opportunities',body=>body.replaceAll('https://careers.renew.com','https://foreign.example'),/corporate.*handoff/i],
  ['unknown pagination client',p=>p.url.includes('j2w.searchResults.min.js'),body=>body+';window.changed=true;',/pagination.*program|client/i],
  ['missing paginated rows',p=>p.url.endsWith('startrow=10'),()=>'',/page.*count|pagination|row count/i],
  ['foreign canonical',p=>p.url===FIRST,body=>body.replace(/<link\b(?=[^>]*rel="canonical")[^>]*>/,'<link rel="canonical" href="https://foreign.example/job/59119444/">'),/canonical|identity/i],
  ['different role employer',p=>p.url===FIRST,body=>body.replace('itemprop="hiringOrganization" content="ReNew"','itemprop="hiringOrganization" content="Other Company"'),/employer/i],
  ['inactive full criteria',p=>p.url===FIRST,body=>body.replace('itemprop="description" class="jobdescription"','itemprop="description" class="jobdescription" hidden'),/description|criteria/i],
  ['closing criteria drift',p=>p.url===FIRST&&p.phase==='closing',body=>body.replace('Support site audits','Support revised site audits'),/closing/i],
  ['closing listing count drift',p=>p.url===LIST&&p.phase==='closing',body=>body.replace('jobRecordsFound: parseInt("67")','jobRecordsFound: parseInt("68")'),/count|closing/i],
])test('current official feed rejects '+name,async()=>{
  let changed=0
  const {options}=replay(packet=>{if(!match(packet))return packet.body;const body=edit(packet.body);assert.notEqual(body,packet.body,'mutation reaches a genuine current element');changed++;return body})
  await assert.rejects(run(options),pattern);assert.ok(changed>0)
})

const replaceCountry=(body,country)=>{
  const doc=readNativeDocument(body,{sourceRanges:true})
  for(const node of doc.nodes(node=>node.attrs.id?.endsWith('section-country-value')).reverse()){
    body=body.slice(0,node.sourceOpenEnd)+country+body.slice(node.sourceCloseStart)
  }
  return body
}

test('unknown native countries stay held and never become an artificial empty inventory',async()=>{
  const {options}=replay(packet=>packet.url===LIST||packet.url.includes('/tile-search-results/')?replaceCountry(packet.body,'ZZ'):packet.body)
  await assert.rejects(run(options),error=>{
    assert.match(error.message,/no qualified current India rows/)
    assert.equal(error.nativeCollectionEvidence.observedListingCount,67)
    assert.equal(error.nativeCollectionEvidence.extractedDetailJobs,0)
    assert.equal(error.nativeCollectionEvidence.sourceScopeComplete,false)
    return true
  })
})

test('company boilerplate cannot qualify a named role even when its title is legitimate',async()=>{
  const empty=fixture.packets.find(packet=>packet.phase==='opening'&&packet.url.endsWith('/57064644/'))
  const description=body=>{
    const doc=readNativeDocument(body,{sourceRanges:true}),node=doc.nodes(node=>node.attrs.itemprop==='description')[0]
    return{start:node.sourceOpenEnd,end:node.sourceCloseStart,raw:body.slice(node.sourceOpenEnd,node.sourceCloseStart)}
  }
  const {options}=replay(packet=>{
    if(packet.url!==FIRST)return packet.body
    const node=description(packet.body)
    return packet.body.slice(0,node.start)+description(empty.body).raw+packet.body.slice(node.end)
  })
  const jobs=await run(options)
  assert.ok(!jobs.some(job=>job.jobId==='59119444'))
  assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.id==='59119444'&&row.reason==='native-role-criteria-unavailable'))
})

test('absence of optional native expiry never fabricates a closing date',async()=>{
  const {options}=replay(packet=>packet.url===FIRST?packet.body.replace(/<meta\b(?=[^>]*itemprop="validThrough")[^>]*>/,''):packet.body)
  const jobs=await run(options),job=jobs.find(job=>job.jobId==='59119444')
  assert.equal(job.closingDate,null)
  assert.equal(job.nativeDetailModel.dates.closes,null)
  assert.equal(job.lifecycleCleanupAllowed,false)
})

test('native addressRegion HR stays a region while typed addressCountry IN proves India',async()=>{
  const {options}=replay(),jobs=await run(options)
  for(const id of ['61013244','61013444','61013944']){
    const job=jobs.find(job=>job.jobId===id)
    assert.ok(job,'A native region abbreviation is not a foreign country declaration: '+id)
    assert.equal(job.country,'India')
    assert.equal(job.nativeDetailModel.nativeWorkplaces[0].addressCountry,'IN')
    assert.equal(job.nativeDetailModel.nativeWorkplaces[0].addressRegion,'HR')
    assert.deepEqual(job.nativeDetailModel.visibleWorkplaces,['Gurgaon, HR'])
  }
})

test('a foreign visible country cannot be excused as an omitted native region',async()=>{
  const {options}=replay(packet=>packet.url.endsWith('/61013244/')?packet.body.replace('<span class="jobGeoLocation">Gurgaon, HR','<span class="jobGeoLocation">Gurgaon, US'):packet.body)
  const jobs=await run(options)
  assert.ok(!jobs.some(job=>job.jobId==='61013244'))
  assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.id==='61013244'&&row.reason==='native-country-workplace-unqualified'))
})

for(const [name,edit] of [
  ['foreign structured country',body=>body.replace('itemprop="addressCountry" content="IN"','itemprop="addressCountry" content="US"')],
  ['unknown structured country',body=>body.replace('itemprop="addressCountry" content="IN"','itemprop="addressCountry" content="ZZ"')],
  ['missing structured country',body=>body.replace(/<meta\b(?=[^>]*itemprop="addressCountry")[^>]*>/,'')],
])test('listing India cannot fill a '+name,async()=>{
  let changed=0
  const {options}=replay(packet=>{
    if(!packet.url.endsWith('/62102344/'))return packet.body
    const body=edit(packet.body);assert.notEqual(body,packet.body);changed++;return body
  })
  const jobs=await run(options)
  assert.equal(changed,2)
  assert.ok(!jobs.some(job=>job.jobId==='62102344'))
  assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.id==='62102344'&&row.reason==='native-country-workplace-unqualified'))
})

test('published expiry excludes an expired role without fabricating an empty board',async()=>{
  const {options}=replay(packet=>packet.url===FIRST?packet.body.replace(/(<meta\b[^>]*itemprop="validThrough"[^>]*content=")[^"]+/, '$1Sat Dec 05 10:00:00 UTC 2026'):packet.body)
  const jobs=await run(options)
  assert.ok(jobs.length>0)
  assert.ok(!jobs.some(job=>job.jobId==='59119444'))
  assert.ok(jobs.nativeCollectionEvidence.exclusions.some(row=>row.id==='59119444'&&row.reason==='native-expired'))
})

test('current source cancellation prevents any public request',async()=>{
  const controller=new AbortController();controller.abort();const {reads,options}=replay()
  await assert.rejects(run({...options,signal:controller.signal}),error=>error.name==='AbortError')
  assert.equal(reads.length,0)
})

test('official transport rejects redirects without changing TLS or sending credentials',async()=>{
  await assert.rejects(run({now:fixedNow,fetchImpl:async(url,options)=>{
    assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
    assert.equal(options.dispatcher,undefined);assert.equal(options.agent,undefined)
    return{status:302,url,async text(){throw Error('Redirect body must not be consumed')}}
  }}),/HTTP authority\/status 302/)
})

test('cancellation during details never releases earlier partial rows',async()=>{
  const controller=new AbortController(),{reads,options}=replay(),read=options.fetchImpl
  await assert.rejects(run({...options,signal:controller.signal,fetchImpl:async(url,request)=>{
    const response=await read(url,request)
    if(url===FIRST)controller.abort()
    return response
  }}),error=>error.name==='AbortError')
  assert.equal(reads.at(-1),FIRST)
})
