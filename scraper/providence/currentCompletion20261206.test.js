import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-completion-20261206.json.gz',import.meta.url))))
const corporate='https://www.providence.in/',experienced=corporate+'experienced-professionals/',board='https://careers.providence.in/search/'
const selected=[...fixture.rows.slice(0,5),fixture.rows.find(r=>r.id==='19021344')],fifth=selected[4],foreign=selected[5],clock=fixture.finishedAt
const decode=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8')
const first=url=>fixture.responses.find(p=>p.requestedUrl===url)
const referenceFixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-role-reference-20261206.json.gz',import.meta.url))))
const referenceDocument=document(decode(referenceFixture.response)),referenceCriteria=referenceDocument.inner(referenceDocument.nodes(n=>n.attrs.itemprop==='description')[0])
function smallBoard(){
 let html=decode(first(board));const d=document(html),ids=new Set(selected.map(r=>r.id)),edits=[]
 for(const n of d.nodes(n=>n.tag==='tr'&&d.hasClass(n,'data-row'))){const id=/\/(\d+)\//.exec(d.nodes(n=>n.tag==='a'&&d.hasClass(n,'jobTitle-link'),n)[0].attrs.href)[1];if(!ids.has(id))edits.push([n.start,n.end,''])}
 for(const n of d.nodes(n=>d.hasClass(n,'paginationShell')))edits.push([n.start,n.end,'<div class="paginationShell"><span class="paginationLabel">Results <b>1 – 6</b> of <b>6</b></span></div>'])
 for(const [start,end,replacement]of edits.sort((a,b)=>b[0]-a[0]))html=html.slice(0,start)+replacement+html.slice(end)
 return html.replace('Page 1 of 6, Results 1 to 15 of 84','Page 1 of 1, Results 1 to 6 of 6')
}
function editDescription(html,edit){const d=document(html),node=d.nodes(n=>n.attrs.itemprop==='description')[0];assert.ok(node);return html.slice(0,node.openEnd)+edit(d.inner(node))+html.slice(node.closeStart)}
function replay(change,extra={}){
 const reads=[],counts=new Map(),promise=run({now:()=>clock,requestIntervalMs:0,...extra,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const original=first(url);assert.ok(original,'Retained original required for '+url)
  const occurrence=counts.get(url)||0;counts.set(url,occurrence+1);reads.push(url)
  const packet={...original,text:url===board?smallBoard():decode(original)};change?.(packet,url,occurrence)
  const response=new Response(packet.text,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.url??packet.responseUrl});Object.defineProperty(response,'redirected',{value:packet.redirected??(packet.redirect==='manual'?false:undefined)})
  return response
 }})
 return {promise,reads}
}

test('current registered Providence reads every own detail beyond the former four-role sample and closes the complete listing',async()=>{
 const {promise,reads}=replay(),jobs=await promise
 assert.equal(jobs.length,5)
 assert.ok(jobs.find(j=>j.jobId===fifth.id).jobDescription?.length>100,'The fifth declared own role must have its actual full criteria')
 assert.ok(jobs.every(j=>j.sourceDetailComplete===true&&j.sourceScopeComplete===true&&j.lifecycleCleanupAllowed===true))
 for(const row of selected)assert.equal(reads.filter(u=>u===row.url).length,1,'Each own full detail is read once')
 const lastDetail=Math.max(...selected.map(r=>reads.indexOf(r.url)))
 assert.ok(reads.lastIndexOf(board)>lastDetail&&reads.lastIndexOf(corporate)>lastDetail)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs).reportedTotal,6)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,5)
 assert.ok(jobs.every(j=>j.sourceDetailClosingQualified===false&&j.sourceNativeApplication.activationVerified===false&&j.sourceNativeApplication.submitted===false))
})

test('explicit native PK is a foreign exclusion, not an unknown country or city-derived India',async()=>{
 const jobs=await replay().promise,audit=jobs.nativeCollectionEvidence
 assert.deepEqual(audit.held,[])
 assert.equal(audit.excludedForeign.length,1)
 assert.equal(audit.excludedForeign[0].id,foreign.id)
 assert.equal(audit.excludedForeign[0].country,'Pakistan')
 assert.equal(audit.excludedForeign[0].addresses[0].rawCountry,'PK')
 assert.ok(!jobs.some(j=>j.jobId===foreign.id))
})

for(const [label,edit]of[
 ['missing criteria',html=>editDescription(html,()=> '')],
 ['wrong role title',html=>html.replaceAll(fifth.title,'Other role')],
 ['foreign country contradicts native India row',html=>html.replace('itemprop="addressCountry" content="IN"','itemprop="addressCountry" content="US"')],
 ['hidden extra criteria',html=>editDescription(html,s=>s+'<p hidden>Additional mandatory criterion</p>')],
])test('a fifth-role '+label+' keeps complete inventory unqualified',async()=>{
 let changed=false;const jobs=await replay((p,u)=>{if(u===fifth.url){const text=edit(p.text);changed ||=text!==p.text;p.text=text}}).promise
 assert.ok(changed);assert.ok(!jobs.some(j=>j.jobId===fifth.id));assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.ok(jobs.every(j=>j.lifecycleCleanupAllowed===false))
})

test('native PK plus an explicit authored India workplace is held as a real country conflict',async()=>{
 const jobs=await replay((p,u)=>{if(u===foreign.url)p.text=editDescription(p.text,s=>s+'<p>Work Country: India</p>')}).promise
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
 assert.ok(jobs.nativeCollectionEvidence.held.some(r=>r.id===foreign.id&&/country|conflict/i.test(r.reason)))
 assert.equal(jobs.nativeCollectionEvidence.excludedForeign.length,0)
})

test('unknown native country is held without a Hyderabad country default',async()=>{
 const jobs=await replay((p,u)=>{if(u===foreign.url)p.text=p.text.replace('itemprop="addressCountry" content="PK"','itemprop="addressCountry" content="ZZ"')}).promise
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
 assert.ok(jobs.nativeCollectionEvidence.held.some(r=>r.id===foreign.id))
})

test('denied detail origin stops all later native reads and retains only observed full records with a coverage gap',async()=>{
 const {promise,reads}=replay((p,u)=>{if(u===fifth.url)p.status=429}),jobs=await promise
 const at=reads.indexOf(fifth.url)
 assert.ok(!reads.slice(at+1).some(u=>new URL(u).origin==='https://careers.providence.in'))
 assert.equal(jobs.length,4)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})

test('changed closing listing is not reported as a complete current inventory',async()=>{
 await assert.rejects(replay((p,u,n)=>{if(u===board&&n===1)p.text=p.text.replaceAll('Sr. Software Engineer','Changed native title')}).promise,/closing.*(?:listing|inventory)|(?:listing|inventory).*changed/i)
})

test('an additional native role link outside the counted table cannot be ignored',async()=>{
 await assert.rejects(replay((p,u)=>{if(u===board)p.text=p.text.replace('</body>','<a href="https://careers.providence.in/job/Extra-Role/999999/">Other open position</a></body>')}).promise,/additional.*role|uncounted.*role/i)
})

test('current authored documentation citation in complete criteria is preserved without inventing an employer handoff',async()=>{
 const jobs=await replay((p,u)=>{if(u===fifth.url)p.text=editDescription(p.text,()=>referenceCriteria)}).promise
 assert.equal(jobs.length,5)
 const job=jobs.find(j=>j.jobId===fifth.id)
 assert.match(job.jobDescription,/ServiceNow ITOM Architect/)
 assert.ok(job.sourceAuthoredCriteriaReferences.some(reference=>reference.href==='https://www.version1.com/careers/job-listing/aspire-gsc-servicenow-itom-architect-ref6345d/)'))
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true)
})

test('a recruitment CTA inside criteria cannot use the citation exception',async()=>{
 const jobs=await replay((p,u)=>{if(u===fifth.url)p.text=editDescription(p.text,s=>s+'<a href="https://www.version1.com/careers/jobs">Other open positions</a>')}).promise
 assert.ok(!jobs.some(j=>j.jobId===fifth.id))
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
})

test('source maxJobs truncation never inherits full inventory or cleanup qualification',async()=>{
 const jobs=await replay(undefined,{maxJobs:2}).promise
 assert.equal(jobs.length,2);assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.ok(jobs.every(j=>j.lifecycleCleanupAllowed===false))
})

test('a 200 response carrying an explicit challenge header stops the native origin',async()=>{
 const {promise,reads}=replay((p,u)=>{if(u===fifth.url)p.headers={...p.headers,'cf-mitigated':'challenge'}}),jobs=await promise
 assert.equal(jobs.length,4)
 assert.ok(!reads.slice(reads.indexOf(fifth.url)+1).some(u=>new URL(u).origin==='https://careers.providence.in'))
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
})

test('a missing fifth detail remains a concrete gap while observed full criteria survive',async()=>{
 const jobs=await replay((p,u)=>{if(u===fifth.url)p.status=503}).promise
 assert.equal(jobs.length,4);assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.jobDescription))
 assert.ok(jobs.nativeCollectionEvidence.held.some(r=>r.id===fifth.id&&r.status===503))
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
})

for(const addition of[
 '<a href="https://example.com/jobs">Other open positions</a>',
 '<button onclick="window.open(\'https://example.com/jobs\')">View jobs</button>',
 '<iframe src="https://example.com/jobs"></iframe>',
 '<iframe srcdoc="&lt;a href=&quot;/jobs&quot;&gt;Jobs&lt;/a&gt;"></iframe>',
])test('new active recruitment navigation remains a concrete public-inventory hold '+addition.slice(0,30),async()=>{
 await assert.rejects(replay((p,u)=>{if(u===experienced)p.text=p.text.replace('</body>',addition+'</body>')}).promise,/additional|unreviewed|navigation|iframe/i)
})

test('current captured response bytes are genuine and retain exact original digests',()=>{
 for(const packet of fixture.responses){const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(bytes.length,packet.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)}
})
