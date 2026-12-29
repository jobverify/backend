import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parseExpressionAt} from 'acorn'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixturePath=new URL('./fixtures/current-native-20261206.json.gz',import.meta.url)
const fixture=existsSync(fixturePath)?JSON.parse(gunzipSync(readFileSync(fixturePath))):null
const testOriginal=(name,fn)=>test(name,{skip:!fixture&&'Original December 6 Brysa fixture is absent from this checkout'},fn)
const BOARD='https://null.zohorecruit.eu/jobs/Careers'
const FIRST=fixture?Object.keys(fixture.detailData)[0]:null
const WEBSITE=fixture?.boardData.meta.org_info.website
const COMMON=fixture?.packets.find(p=>p.url.includes('career-website-common.'))?.url
const DETAIL=fixture?.packets.find(p=>p.url.includes('career-website-detailapply.'))?.url
const denyNetwork=async()=>{throw Error('Live network is disabled in source tests')}
test.before(()=>{globalThis.fetch=denyNetwork})
test.afterEach(()=>{globalThis.fetch=denyNetwork})
function replay(change=()=>{}){
 const requests=[],counts=new Map()
 const fetchImpl=async(url,options={})=>{
  url=String(url);requests.push({url,method:options.method||'GET'})
  assert.equal(options.method||'GET','GET','No application request is permitted')
  const matches=fixture.packets.filter(p=>p.url===url),fallback=fixture.legacyPackets.find(p=>p.url===url)
  const count=counts.get(url)||0;counts.set(url,count+1)
  const original=matches[Math.min(count,matches.length-1)]||fallback
  assert.ok(original,'Uncaptured request: '+url)
  const packet={...original,headers:{...original.headers}}
  change(packet,{count,requests})
  const response=new Response([204,205,304].includes(packet.status)?null:packet.body,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.responseURL||url})
  return response
 }
 return {fetchImpl,requests}
}
async function invoke(io,options={}){globalThis.fetch=io.fetchImpl;return run({fetchImpl:io.fetchImpl,...options})}
function changeInput(body,id,change){
 const matcher=/<input\b(?:"[^"]*"|'[^']*'|[^'">])*>/g
 const identity=new RegExp('\\bid=["\\\']'+id+'["\\\']')
 const matches=[...body.matchAll(matcher)].filter(match=>identity.test(match[0]));assert.equal(matches.length,1)
 const value=structuredClone(fixture.boardData[id]);change(value)
 const encoded=JSON.stringify(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
 return body.slice(0,matches[0].index)+'<input type="hidden" id="'+id+'" value="'+encoded+'">'+body.slice(matches[0].index+matches[0][0].length)
}
function changeVariable(body,name,change){
 const match=new RegExp('var '+name+'\\s*=').exec(body);assert.ok(match)
 const node=parseExpressionAt(body,match.index+match[0].length,{ecmaVersion:'latest'})
 const literal=n=>n.type==='Literal'?n.value:n.type==='ArrayExpression'?n.elements.map(literal):n.type==='ObjectExpression'?Object.fromEntries(n.properties.map(p=>[p.key.name??p.key.value,literal(p.value)])):(()=>{throw Error(n.type)})()
 const value=name==='jobs'?JSON.parse(literal(node.arguments[0])):literal(node);change(value)
 const replacement=name==='jobs'?'JSON.parse('+JSON.stringify(JSON.stringify(value))+')':JSON.stringify(value)
 return body.slice(0,node.start)+replacement+body.slice(node.end)
}

testOriginal('current public Brysa board recovers all nine complete India roles instead of the corporate empty sentinel',async()=>{
 const {fetchImpl,requests}=replay();globalThis.fetch=fetchImpl
 const jobs=await run({fetchImpl})
 assert.equal(jobs.length,9)
 assert.deepEqual(new Set(jobs.map(j=>j.jobId)),new Set(fixture.boardData.jobs.map(j=>j.id)))
 assert.ok(jobs.every(j=>j.country==='India'&&j.jobDescription.length>=2000&&j.sourceEmployerVerified&&j.sourceDetailComplete))
 assert.ok(jobs.every(j=>j.closingDate===null))
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,true)
 assert.equal(requests.filter(r=>r.url===BOARD).length,2)
 assert.ok(requests.every(r=>r.method==='GET'))
})

testOriginal('native titles, duplicate titles, source dates and retained published status are preserved',async()=>{
 const jobs=await invoke(replay())
 assert.equal(jobs.filter(j=>j.title==='Process Executive').length,2)
 assert.ok(jobs.some(j=>j.title==='Saleforce developer'))
 assert.equal(jobs.find(j=>j.jobId==='43384000000616032').postingDate,'2025-06-29')
 const unicode=jobs.find(j=>j.jobId==='43384000001425004')
 assert.match(unicode.sourceUrl,/%E2%80%93/)
 assert.match(unicode.sourceCanonicalUrl,/\/Process-Associate-Media-Operations\?/)
 assert.ok(jobs.find(j=>j.title==='project manager').description.includes('Senior Salesforce'))
})

for(const [label,url,change,pattern] of [
 ['changed corporate publisher','https://brysa.ai/',body=>body.replace(/Brysa AI/g,'Other Publisher'),/publisher/],
 ['new corporate recruitment handoff','https://brysa.ai/about-us',body=>body.replace('</body>','<a href="https://other.example/jobs">Jobs</a></body>'),/handoff|scope|link/],
 ['missing native render initializer',BOARD,body=>body.replace('initializeJobList();',''),/initializ|render/],
 ['duplicate native data input',BOARD,body=>body+'<input type="hidden" id="jobs" value="[]">',/ambiguous|unique|duplicate/],
 ['hidden duplicate input',BOARD,body=>body.replace('<body','<input hidden id="jobs" value="[]"><body'),/ambiguous|unique|duplicate/],
 ['inactive native initialization',BOARD,body=>body.replace('initializeJobList();','if(false){initializeJobList();}'),/initializ|render/],
 ['native data mutation',BOARD,body=>body+'<script>jobs=[];</script>',/mutation/],
 ['additional native frame',BOARD,body=>body+'<iframe srcdoc="More jobs"></iframe>',/scope|handoff|frame/],
 ['changed common client',COMMON,body=>body+'\n// changed controller',/controller/],
 ['changed detail client',DETAIL,body=>body+'\n// changed controller',/controller/],
])testOriginal(label+' prevents a complete inventory claim',async()=>{
 const io=replay(p=>{if(p.url===url)p.body=change(p.body)})
 await assert.rejects(invoke(io),pattern)
 assert.equal(io.requests.at(-1).url,url)
})

for(const [label,id,change,pattern] of [
 ['different native employer','meta',d=>{d.org_info.company_name='Other Employer'},/employer/],
 ['different employer website','meta',d=>{d.org_info.website='https://other.example/'},/employer/],
 ['external board scope','meta',d=>{d.external_url='https://other.example/jobs'},/scope|identity/],
 ['additional jobs block','pageJson',d=>{d.detail.section.data.push({...d.detail.section.data[0]})},/scope|render/],
 ['new pagination option','pageJson',d=>{d.detail.section.data[0].page_size=3},/scope/],
 ['additional native navigation','pageJson',d=>{d.detail.section.header.links.push({name:'Other Jobs',linkto:'https://other.example/jobs',linktype:2})},/scope|navigation/],
 ['duplicate record','jobs',d=>d.push(d[0]),/duplicate/],
 ['missing publication status','jobs',d=>{delete d[0].Publish},/publication/],
])testOriginal(label+' is not treated as a complete current board',async()=>{
 const io=replay(p=>{if(p.url===BOARD)p.body=changeInput(p.body,id,change)})
 await assert.rejects(invoke(io),pattern)
 assert.equal(io.requests.at(-1).url,BOARD)
})

testOriginal('native employer website must normally redirect to the verified corporate publisher',async()=>{
 const io=replay(p=>{if(p.url===WEBSITE)p.headers.location='https://other.example/'})
 await assert.rejects(invoke(io),/employer|redirect/)
 assert.equal(io.requests.at(-1).url,WEBSITE)
})

for(const [label,name,change,pattern] of [
 ['missing country','jobs',d=>{d[0].Country=null},/country/],
 ['conflicting country','jobs',d=>{d[0].Country='United States'},/country/],
 ['conflicting title','jobs',d=>{d[0].Posting_Title='Different role'},/identity/],
 ['hidden description','jobs',d=>{d[0].Job_Description='<div hidden>'+d[0].Job_Description+'</div>'},/description/],
 ['missing required criteria','jobs',d=>{d[0].Job_Description='<p>'+'General company marketing and benefits. '.repeat(50)+'</p>'},/criteria/],
 ['invalid opening date','jobs',d=>{d[0].Date_Opened='2026-02-31'},/date/],
 ['future opening date','jobs',d=>{d[0].Date_Opened='2099-01-01'},/date/],
 ['unreviewed expiry','jobs',d=>{d[0].validThrough='2026-12-30'},/expiry/],
 ['conflicting publication','jobs',d=>{d[0].Publish=false},/publication/],
 ['locked job','jobs',d=>{d[0].Is_Locked=true},/publication|lifecycle/],
 ['read-only job','jobs',d=>{d[0].$read_only_job=true},/lifecycle/],
 ['different detail employer','meta',d=>{d.org_info.id='12345'},/employer/],
 ['different canonical id','meta',d=>{d.detail_url=d.detail_url.replace('43384000001466008','12345')},/identity/],
 ['disabled rendering','portalPageJson',d=>{d.detail.section.data[0].isenabled=false},/scope|render/],
])testOriginal(label+' retains one concrete role hold',async()=>{
 const io=replay(p=>{if(p.url===FIRST)p.body=changeVariable(p.body,name,change)})
 const jobs=await invoke(io)
 assert.equal(jobs.length,8,JSON.stringify(jobs.nativeCollectionEvidence?.heldRecords))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,null)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
 assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason,pattern)
})

testOriginal('empty criteria followed by benefits does not qualify full requirements',async()=>{
 const html='<p>'+'Develop and deliver Salesforce systems with colleagues. '.repeat(30)+'</p><h3>Requirements</h3><h3>Benefits</h3><ul>'+['Flexible working hours and company events with great colleagues.','Excellent pay and health benefits and opportunities for travel.','Convenient office and development programs and events for employees.'].map(s=>'<li>'+s+'</li>').join('')+'</ul>'
 const jobs=await invoke(replay(p=>{if(p.url===FIRST)p.body=changeVariable(p.body,'jobs',d=>{d[0].Job_Description=html})}))
 assert.equal(jobs.length,8);assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason,/criteria/)
})

testOriginal('plain-text required skills need substantive bullets before preferred skills or benefits',async()=>{
 const url=Object.keys(fixture.detailData).find(value=>value.includes('/43384000000989009/'))
 const html='<p>'+'Deliver Salesforce project management and team coordination. '.repeat(30)+'</p><h3>Requirements</h3><div>Required Skills and Qualifications: ● Experience required. Preferred Qualifications: ● '+'Flexible office benefits and travel opportunities. '.repeat(20)+'</div>'
 const jobs=await invoke(replay(p=>{if(p.url===url)p.body=changeVariable(p.body,'jobs',d=>{d[0].Job_Description=html})}))
 assert.equal(jobs.length,8);assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason,/criteria/)
})

testOriginal('missing opening date remains unknown without fabricating expiry',async()=>{
 const jobs=await invoke(replay(p=>{
  if(p.url===BOARD)p.body=changeInput(p.body,'jobs',d=>{delete d[0].Date_Opened})
  if(p.url===FIRST)p.body=changeVariable(p.body,'jobs',d=>{delete d[0].Date_Opened})
 }))
 assert.equal(jobs.length,9);assert.equal(jobs[0].postingDate,null);assert.equal(jobs[0].closingDate,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

testOriginal('known foreign roles are fully accounted for without an India default',async()=>{
 const jobs=await invoke(replay(p=>{
  if(p.url===BOARD)p.body=changeInput(p.body,'jobs',d=>{d[0].Country='United Kingdom';d[0].City='London';d[0].State='England'})
  if(p.url===FIRST)p.body=changeVariable(p.body,'jobs',d=>{d[0].Country='United Kingdom';d[0].City='London';d[0].State='England'})
 }))
 assert.equal(jobs.length,8);assert.equal(jobs.nativeCollectionEvidence.foreignRecords.length,1)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

testOriginal('matching unpublished retained read-only role is accounted as closed',async()=>{
 const jobs=await invoke(replay(p=>{
  if(p.url===BOARD)p.body=changeInput(p.body,'jobs',d=>{d[0].Publish=false;d[0].Keep_on_Career_Site=true})
  if(p.url===FIRST)p.body=changeVariable(p.body,'jobs',d=>{d[0].Publish=false;d[0].Keep_on_Career_Site=true;d[0].$read_only_job=true})
 }))
 assert.equal(jobs.length,8);assert.equal(jobs.nativeCollectionEvidence.closedRecords.length,1)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

testOriginal('only a complete current native empty census qualifies zero',async()=>{
 const io=replay(p=>{if(p.url===BOARD)p.body=changeInput(p.body,'jobs',d=>d.splice(0))})
 const jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.requests.filter(r=>r.url===BOARD).length,2)
 assert.equal(io.requests.some(r=>r.url.startsWith(BOARD+'/')),false)
})

testOriginal('changed closing inventory is rejected',async()=>{
 const io=replay((p,{count})=>{if(p.url===BOARD&&count===1)p.body=changeInput(p.body,'jobs',d=>d.pop())})
 await assert.rejects(invoke(io),/closing/)
})

for(const status of [403,429])for(const [label,url] of [['board',BOARD],['role',FIRST],['common controller',COMMON],['detail controller',DETAIL]])testOriginal(status+' at '+label+' stops all later reads',async()=>{
 const io=replay(p=>{if(p.url===url){p.status=status;p.body='Access unavailable'}})
 await assert.rejects(invoke(io),e=>e.abortRetries===true&&(e.status===status||e.statusCode===status))
 assert.equal(io.requests.at(-1).url,url)
})

test('explicit cancellation makes no request',async()=>{
 const io=replay(),controller=new AbortController();controller.abort()
 await assert.rejects(invoke(io,{signal:controller.signal}),/abort/i)
 assert.equal(io.requests.length,0)
})
testOriginal('request/detail bounds stop without silently truncating inventory',async()=>{
 for(const options of [{maxRequests:2},{maxDetails:2}])await assert.rejects(invoke(replay(),options),/bound/)
})
testOriginal('a result bound preserves omitted records as holds',async()=>{
 const jobs=await invoke(replay(),{maxJobs:2})
 assert.equal(jobs.length,2);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,7)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
