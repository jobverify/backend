import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentCashfree,CASHFREE_CAREERS,CASHFREE_BOARD} from './currentKula.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
globalThis.fetch=async()=>{throw Error('No live network in Cashfree captured regressions')}

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/configured-publication-20261206.json.gz',import.meta.url))))
const extra='https://careers.kula.ai/cashfree/4585-frontend-engineer-1?jobs=true'
const renderer='https://careers-cdn.kula.ai/_next/static/chunks/7327-e7c0489aa3696b7c.js'
const api='https://careers.kula.ai/api/internal/ats_job_posts?accountName=cashfree&page=1&type=ats_job_post.index&items=99'
const flight=(html,change)=>html.replace(/(<script\b[^>]*>)(self\.__next_f\.push\([\s\S]*?\);?)(<\/script>)/g,(_all,open,raw,close)=>{
 const value=JSON.parse(raw.slice('self.__next_f.push('.length).replace(/\);?$/,''))
 if(value[0]===1)value[1]=change(value[1])
 return open+'self.__next_f.push('+JSON.stringify(value).replaceAll('<','\\u003c')+')'+close
})
const replay=(edit=(_url,_count,response)=>response)=>{
 const reads=[],counts=new Map()
 return {reads,options:{fetchPage:async url=>{
  const count=(counts.get(url)||0)+1;counts.set(url,count);reads.push(url)
  const receipts=fixture.responses.filter(row=>new URL(row.requestedUrl).href===new URL(url).href),row=receipts[Math.min(count-1,receipts.length-1)]
  assert.ok(row,'Only captured public response '+url)
  return edit(url,count,{url:row.url,status:row.status,headers:row.headers,html:Buffer.from(row.bodyBase64,'base64').toString()})
 }}}
}

test('configured Cashfree union reconciles eight missing pages and one explicitly unlisted role with no application UI',async()=>{
 const control=replay();let audit
 const jobs=await runCurrentCashfree({...control.options,onAudit:value=>{audit=value}})
 assert.equal(jobs.length,36);assert.equal(readInventoryEvidence(jobs).listingComplete,true,JSON.stringify(audit.failures))
 assert.equal(readInventoryEvidence(jobs).reportedTotal,36)
 assert.equal(audit.corporateExclusions.length,9)
 assert.equal(audit.corporateExclusions.filter(row=>row.status==='not-found').length,8)
 assert.deepEqual(audit.corporateExclusions.find(row=>row.id==='4585'),{
  id:'4585',url:extra,status:'unlisted-application-disabled',listed:false,applicationAvailable:false,explicitlyClosed:false,openingClosingMatch:true,
 })
 assert.equal(audit.corporateNativeMembershipMatches,false)
 assert.equal(audit.corporateDeclaredInventoryReconciled,true)
 assert.equal(audit.closingInventoryAfterLinkedRoles,true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.ok(jobs.every(row=>row.sourceListingComplete&&row.sourceDeclaredBoardScopeComplete&&row.sourceDetailComplete))
 assert.deepEqual(control.reads.slice(-3),[CASHFREE_CAREERS,CASHFREE_BOARD,api])
 assert.equal(control.reads.filter(url=>url===extra).length,2)
 assert.equal(control.reads.filter(url=>url===renderer).length,1)
 assert.equal(control.reads.length,26)
})

for(const [label,change]of[
 ['listed true',html=>flight(html,value=>value.replace('"listed":false','"listed":true'))],
 ['missing listed state',html=>flight(html,value=>value.replace('"listed":false,',''))],
 ['preview rather than public role',html=>flight(html,value=>value.replace('"isPreview":false','"isPreview":true'))],
 ['foreign role identity',html=>html.replaceAll('4585-frontend-engineer-1','9999-frontend-engineer-1')],
 ['hidden visible role title',html=>html.replace('<h1 ','<h1 hidden ')],
 ['missing active component binding',html=>flight(html,value=>value.replace('"JobDetailsContainer"','"UnreviewedRoleComponent"'))],
 ['conflicting Flight model',html=>flight(html,value=>value.includes('"listed":false')?value+'\n7:{"conflicting":true}\n':value)],
])test('corporate-only '+label+' remains a concrete coverage gap',async()=>{
 const control=replay((url,_count,response)=>url===extra?{...response,html:change(response.html)}:response)
 let audit;const jobs=await runCurrentCashfree({...control.options,onAudit:value=>{audit=value}})
 assert.equal(jobs.length,36);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(audit.failures.some(row=>row.stage==='corporate-linked-role'&&row.nativeJobId==='4585'))
})

test('listed-state exclusions require the exact declared reviewed renderer bytes',async()=>{
 const control=replay((url,_count,response)=>url===renderer?{...response,html:response.html+'/* publisher changed renderer */'}:response)
 let audit;const jobs=await runCurrentCashfree({...control.options,onAudit:value=>{audit=value}})
 assert.equal(jobs.length,36);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(audit.failures.some(row=>/renderer/i.test(row.message)))
})

test('extra role criteria changed at closing cannot be excluded as a stable inactive role',async()=>{
 const control=replay((url,count,response)=>url===extra&&count===2?{...response,html:response.html.replaceAll('Webpack','Rollup ')}:response)
 let audit;const jobs=await runCurrentCashfree({...control.options,onAudit:value=>{audit=value}})
 assert.equal(jobs.length,36);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(audit.failures.some(row=>row.stage==='corporate-closing-role'))
})

test('real denial on a corporate-only role stops immediately with original status',async()=>{
 const control=replay((url,_count,response)=>url===extra?{...response,status:403,html:'Access Denied'}:response)
 await assert.rejects(runCurrentCashfree(control.options),error=>error.failureKind==='blocked_or_access_denied'&&error.httpStatus===403&&error.abortRetries===true)
 assert.deepEqual(control.reads,[CASHFREE_CAREERS,CASHFREE_BOARD,api,extra])
})

test('a denied role with conflicting response identity still stops before another origin request',async()=>{
 const control=replay((url,_count,response)=>url===extra?{...response,status:403,url:'https://foreign.example/denied',html:'Forbidden'}:response)
 await assert.rejects(runCurrentCashfree(control.options),error=>error.httpStatus===403&&error.abortRetries===true)
 assert.deepEqual(control.reads,[CASHFREE_CAREERS,CASHFREE_BOARD,api,extra])
})

for(const [kind,markup]of[
 ['anchor','<a href="https://jobs.example/current">Other job openings</a>'],
 ['srcdoc frame','<iframe srcdoc="&lt;a href=&quot;https://jobs.example/current&quot;&gt;Careers&lt;/a&gt;"></iframe>'],
 ['onclick','<button onclick="window.open(\'https://jobs.example/current\')">Job openings</button>'],
 ['external widget script','<script src="https://jobs.example/widget.js"></script>'],
 ['inline recruiting script','<script>window.otherJobs="https://jobs.example/current"</script>'],
])test('another declared '+kind+' recruitment handoff is not silently complete',async()=>{
 const control=replay((url,_count,response)=>url===CASHFREE_CAREERS?{...response,html:response.html.replace('</body>',markup+'</body>')}:response)
 await assert.rejects(runCurrentCashfree(control.options),/recruitment|navigation|scope|handoff/)
})

test('a genuine India country gap retains qualified roles and cannot qualify the configured census',async()=>{
 const control=replay((url,_count,response)=>{if(url!==api)return response;const payload=JSON.parse(response.html);payload.data[0].ats_job.offices[0].country=null;return{...response,html:JSON.stringify(payload)}})
 const jobs=await runCurrentCashfree(control.options)
 assert.equal(jobs.length,35);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('a merchant signup Careers referral tag is not another recruiting inventory',async()=>{
 const control=replay((url,_count,response)=>url===CASHFREE_CAREERS?{...response,html:response.html.replace('</body>','<a href="https://merchant.cashfree.com/merchants/signup?source-action=Careers&amp;action=Sign%20Up&amp;button-id=StartNow_Footer">Start Now</a></body>')}:response)
 const jobs=await runCurrentCashfree(control.options);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})

test('a real recruiting URL nested in an ordinary destination query remains a handoff',async()=>{
 const control=replay((url,_count,response)=>url===CASHFREE_CAREERS?{...response,html:response.html.replace('</body>','<a href="https://example.com/redirect?destination=https%3A%2F%2Fjobs.example%2Fcurrent">Open</a></body>')}:response)
 await assert.rejects(runCurrentCashfree(control.options),/Additional recruitment navigation/)
})
