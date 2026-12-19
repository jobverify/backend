import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-official-20261206.json.gz',import.meta.url))))
const board='https://careers.renew.com/search/?createNewAlert=false&q=&locationsearch='
const missing=new Set(['62097944','61643644','57064644'])
function expired(body){
 const date='Sat Dec 05 10:00:00 UTC 2026'
 if(body.includes('itemprop="validThrough"'))return body.replace(/(<meta\b[^>]*itemprop="validThrough"[^>]*content=")[^"]+/, '$1'+date)
 return body.replace(/<meta\b(?=[^>]*itemprop="datePosted")[^>]*>/,match=>match+'<meta itemprop="validThrough" content="'+date+'">')
}
function replay({closeMissing=false,closeAll=false,edit=(_url,body)=>body}={}){
 const calls=[],counts=new Map()
 return {calls,options:{now:()=>fixture.startedAt,requestIntervalMs:0,collectionBudgetMs:90000,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual')
  const count=counts.get(url)||0;counts.set(url,count+1);calls.push(url)
  const packets=fixture.packets.filter(packet=>packet.url===url)
  // Only unit tests reuse a retained closing census for the additional final
  // census. Expiry changes model an explicitly closed publication; they are
  // synthetic test mutations, never reported as current source evidence.
  const packet=packets[count]||(count===2&&!url.includes('/job/')?packets.at(-1):null)
  assert.ok(packet,'Retained declared URL only: '+url)
  const id=/\/job\/[^/]+\/(\d+)\/$/.exec(new URL(url).pathname)?.[1]
  let body=packet.body
  if(id&&(closeAll||closeMissing&&missing.has(id)))body=expired(body)
  body=edit(url,body,count)
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
 }}}
}

test('ReNew qualifies configured inventory when every active record has full criteria',async()=>{
 const io=replay({closeMissing:true}),jobs=await run(io.options),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,64);assert.equal(audit.exclusions.length,3);assert.deepEqual(audit.failures,[])
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.sourceListingComplete&&job.sourceScopeComplete))
 verifyCurrentRegisteredCompletion(jobs,'renewpower',fixture.startedAt,67)
})

test('ReNew current missing descriptions remain concrete holds',async()=>{
 const jobs=await run(replay().options)
 assert.equal(jobs.length,64)
 assert.deepEqual(new Set(jobs.nativeCollectionEvidence.failures.map(row=>row.id)),missing)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.match(readInventoryEvidence(jobs).reason,/criteria|detail|country/)
})

test('ReNew final full census follows every closing detail',async()=>{
 const io=replay();await run(io.options)
 assert.equal(io.calls.length,167)
 assert.equal(io.calls.filter(url=>url===board).length,3)
 assert.ok(io.calls.findLastIndex(url=>url.includes('/job/'))<io.calls.lastIndexOf(board))
 assert.match(io.calls.at(-1),/startrow=70$/)
})

test('ReNew final census drift prevents completion',async()=>{
 const io=replay({closeMissing:true,edit:(url,body,count)=>{
  if(url!==board||count!==2)return body
  const doc=readNativeDocument(body,{sourceRanges:true})
  const node=doc.nodes(node=>node.attrs.id?.endsWith('section-country-value'))[0]
  assert.ok(node)
  return body.slice(0,node.sourceOpenEnd)+'ZZ'+body.slice(node.sourceCloseStart)
 }})
 await assert.rejects(run(io.options),/final.*inventory|final.*census/i)
})

test('ReNew new recruiting handoffs, active navigation and frames prevent completion',async()=>{
 for(const addition of ['<a href="https://example.invalid/jobs">More jobs</a>','<button onclick="location.href=\'https://example.invalid/jobs\'">More jobs</button>','<iframe srcdoc="&lt;a href=\'https://example.invalid/jobs\'&gt;Jobs&lt;/a&gt;"></iframe>']){
  const io=replay({closeMissing:true,edit:(url,body)=>url===board?body.replace('</body>',addition+'</body>'):body})
  await assert.rejects(run(io.options),/navigation|handoff|frame/)
 }
})

test('ReNew a caller cap never qualifies complete inventory',async()=>{
 const io=replay({closeMissing:true}),jobs=await run({...io.options,maxJobs:5})
 assert.equal(jobs.length,5);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.reason==='caller-result-cap'))
})

test('ReNew the retained inline Returnship reference cannot allow a different recruiting link',async()=>{
 for(const transform of [body=>body.replace('href="https://www.careers.renew.com"','href="https://www.careers.renew.com/more-jobs"'),body=>body.replace('Apply here or visit','Browse other vacancies at')]){
  const io=replay({closeMissing:true,edit:(url,body)=>url.endsWith('/59495144/')?transform(body):body})
  await assert.rejects(run(io.options),/navigation handoff/)
 }
})

test('ReNew denied final census preserves the denial and stops',async()=>{
 const io=replay({closeMissing:true}),fetchImpl=io.options.fetchImpl
 io.options.fetchImpl=async(url,init)=>{
  const response=await fetchImpl(url,init)
  return url===board&&io.calls.filter(value=>value===board).length===3
   ?Object.defineProperty(new Response('Too many requests',{status:429}),'url',{value:url}):response
 }
 await assert.rejects(run(io.options),error=>error.httpStatus===429&&error.failureKind==='blocked_or_access_denied')
 assert.equal(io.calls.at(-1),board)
})

test('ReNew all explicitly expired native rows can establish an empty active inventory',async()=>{
 const io=replay({closeAll:true}),jobs=await run(io.options)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.exclusions.length,67)
 assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 // The runner reports the zero active inventory; the audit retains all 67
 // explicit expired exclusions rather than treating them as missing jobs.
 verifyCurrentRegisteredCompletion(jobs,'renewpower',fixture.startedAt,0)
})
