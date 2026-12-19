import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parse} from 'acorn'
import test from 'node:test'
import {run} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261206/native-capture.json.gz',import.meta.url))))
const board='https://genworx.zohorecruit.com/jobs/Careers',software='802719000000585025'
const encode=value=>value.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
function hidden(html,name,edit){return html.replace(/<input\b[^>]*>/gi,tag=>{
 if(!new RegExp('\\bid=["\']'+name+'["\']').test(tag))return tag
 const node=readNativeDocument(tag).nodes(node=>node.tag==='input')[0]
 if(node?.attrs.id!==name)return tag
 const value=JSON.parse(node.attrs.value);edit(value)
 return tag.replace(/\bvalue=(["'])([\s\S]*?)\1/,(_match,quote)=>'value='+quote+encode(JSON.stringify(value))+quote)
})}
function details(html,edit){return html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi,(_all,open,source,close)=>{
 if(!source.includes('var jobs ='))return open+source+close
 const ast=parse(source,{ecmaVersion:'latest'}),declaration=ast.body.flatMap(node=>node.type==='VariableDeclaration'?node.declarations:[]).find(node=>node.id?.name==='jobs')
 assert.equal(declaration.init.callee?.property?.name,'parse')
 const rows=JSON.parse(declaration.init.arguments[0].value);edit(rows)
 return open+source.slice(0,declaration.init.start)+'JSON.parse('+JSON.stringify(JSON.stringify(rows))+')'+source.slice(declaration.init.end)+close
})}
function replay(edit=(_url,text)=>text){
 const calls=[],counts=new Map()
 return {calls,options:{requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const count=counts.get(url)||0;counts.set(url,count+1);calls.push(url)
  const packets=capture.responses.filter(packet=>packet.requestedUrl===url)
  // A unit-test final census reuses the retained independent closing board.
  // Current completion is separately checked with fresh HTTP responses.
  const packet=packets[count]||(url===board?packets.at(-1):null)
  assert.ok(packet,'Only retained declared requests');assert.equal(init.method,'GET')
  const text=edit(url,Buffer.from(packet.bodyBase64,'base64').toString('utf8'),count)
  return Object.defineProperty(new Response(text,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseUrl})
 }}}
}

test('Genworx preserves the complete authored rich criteria and qualifies both native India roles',async()=>{
 const io=replay(),jobs=await run(io.options)
 assert.equal(jobs.length,2)
 const role=jobs.find(job=>job.jobId===software)
 assert.match(role.jobDescription,/Competitive salary and benefits package tailored for mid-level engineers/)
 assert.match(role.sourceDescription,/spanben/)
 assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.sourceScopeComplete&&job.country==='India'))
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 verifyCurrentRegisteredCompletion(jobs,'genworx',new Date().toISOString(),2)
})

test('Genworx final full board census follows every closing detail read',async()=>{
 const io=replay();await run(io.options)
 assert.equal(io.calls.length,19);assert.equal(io.calls.at(-1),board)
 assert.equal(io.calls.filter(url=>url===board).length,3)
})

test('Genworx retains full criteria when native plain and rich headings differ only in colon spacing',async()=>{
 const io=replay((url,text)=>url===board?hidden(text,'jobs',rows=>{
  const role=rows.find(row=>row.id===software)
  assert.ok(role.Job_Description.includes(':'))
  role.Job_Description=role.Job_Description.replace(':',' :')
 }):text)
 const jobs=await run(io.options)
 assert.equal(jobs.length,2)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 const role=jobs.find(job=>job.jobId===software)
 assert.ok(role.nativeListingRecord.Job_Description.includes(' :'))
 assert.match(role.jobDescription,/Competitive salary and benefits package tailored for mid-level engineers/)
})

test('Genworx final census drift prevents completion',async()=>{
 const io=replay((url,text,count)=>url===board&&count===2?hidden(text,'jobs',rows=>rows.pop()):text)
 await assert.rejects(run(io.options),/final.*inventory|final.*census/i)
})

test('Genworx rejects newly enabled native RSS or another configured recruitment section',async()=>{
 for(const mode of ['rss','section']){
  const io=replay((url,text)=>url===board?hidden(text,'pageJson',layout=>{
   if(mode==='rss')layout.detail.section.header.social.links.find(link=>link.type==='rss').isenabled=true
   else layout.detail.section.data.push({...layout.detail.section.data[0],cvid:'802719999999999999'})
  }):text)
  await assert.rejects(run(io.options),/scope|configuration|renderer/)
 }
})

test('Genworx rejects additional active native navigation handlers and frames',async()=>{
 for(const addition of ['<a href="https://example.invalid/careers">Other openings</a>','<button onclick="location.href=\'https://example.invalid/careers\'">More jobs</button>','<iframe srcdoc="&lt;a href=\'https://example.invalid/careers\'&gt;Jobs&lt;/a&gt;"></iframe>']){
  const io=replay((url,text)=>url===board?text.replace('</body>',addition+'</body>'):text)
  await assert.rejects(run(io.options),/navigation|handoff/)
 }
})

test('Genworx does not certify hidden, clipped or zero-size rich criteria as complete',async()=>{
 for(const style of ['font-size:0px','font-size:24px;display:none','font-size:24px;opacity:0','font-size:24px;clip-path:inset(100%)']){
  const io=replay((url,text)=>url.includes('/'+software+'/')&&!url.includes('/apply/')?details(text,rows=>{rows[0].Job_Description=rows[0].Job_Description.replace('font-size:24px',style)}):text)
  const jobs=await run(io.options)
  assert.equal(jobs.length,1);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
  assert.ok(jobs.nativeCollectionEvidence.failures.some(failure=>failure.id===software))
 }
})

test('Genworx denied final census preserves the status and stops immediately',async()=>{
 const io=replay(),fetch=io.options.fetchImpl
 io.options.fetchImpl=async(url,init)=>{
  const response=await fetch(url,init)
  return url===board&&io.calls.filter(value=>value===board).length===3
   ? Object.defineProperty(new Response('Too many requests',{status:429}),'url',{value:url}):response
 }
 await assert.rejects(run(io.options),error=>error.httpStatus===429&&error.failureKind==='blocked_or_access_denied')
 assert.equal(io.calls.at(-1),board)
})
