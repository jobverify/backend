import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const HOME='https://www.dialpad.com/careers/',API='https://boards-api.greenhouse.io/v1/boards/dialpad/',FEED=API+'jobs?content=true'
const body=p=>Buffer.from(p.bodyBase64,'base64'),provider=getScraperCatalog().find(p=>p.source==='dialpad')
const group=['8971571002','8966839002','8971570002']
test.beforeEach(t=>t.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.finishedAt)+1000}))
async function replay(change=()=>{},options={}){
 const calls=[],visits=new Map()
 const jobs=await createCatalogScraper(provider).run({...options,fetchImpl:async(input,init)=>{
  const url=String(input),original=fixture.packets[calls.length];calls.push(url)
  assert.equal(original?.requestedUrl,url,'Exact current request order, without alternate reads')
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual')
  const visit=(visits.get(url)??0)+1;visits.set(url,visit)
  const packet={...structuredClone(original),html:body(original).toString()};change(packet,url,visit)
  return Object.defineProperty(new Response(packet.html,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{jobs,calls,audit:jobs.nativeCollectionEvidence,evidence:readInventoryEvidence(jobs),assessment:assessSoftFailureAcquisition(provider,jobs)}
}
function nativeChange(change){return(p,url)=>{
 if(!url.startsWith(API))return
 const value=JSON.parse(p.html)
 const walk=node=>{if(!node||typeof node!=='object')return;change(node);for(const child of Object.values(node))if(typeof child==='object')walk(child)}
 walk(value);p.html=JSON.stringify(value)
}}
async function held(change){const r=await replay(change);assert.equal(r.evidence.listingComplete,false);assert.equal(r.assessment.zeroJobEvidence,'coverage-gap');assert.equal(r.assessment.runnerOutcome.success,false);return r}

test('Dialpad current native fixture retains every original byte in sixty-seven responses',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,67)
 for(const p of fixture.packets){assert.equal(p.status,200);assert.equal(body(p).length,p.bytes);assert.equal(createHash('sha256').update(body(p)).digest('hex'),p.sha256)}
})

test('Dialpad current multiple assigned foreign offices preserve complete board India exclusion',async()=>{
 const r=await replay();assert.equal(r.calls.length,67);assert.equal(r.jobs.length,0)
 assert.equal(r.evidence.listingComplete,true);assert.equal(r.evidence.reportedTotal,20);assert.equal(r.evidence.indiaFacetCount,0)
 assert.equal(r.assessment.zeroJobEvidence,'fetched-zero');assert.equal(r.assessment.runnerOutcome.success,true)
 assert.equal(r.audit.failures.length,0);assert.equal(r.audit.countryProofs.length,20);assert.equal(sourceLifecycleCleanupForbidden(r.jobs),true)
 for(const id of group){const p=r.audit.countryProofs.find(p=>p.jobId===id);assert.equal(p.qualified,true);assert.deepEqual([...p.countries].sort(),['Canada','United States'])}
 assert.equal(r.audit.sourceScopeComplete,false);assert.equal(r.audit.sourceCompanyWideScopeComplete,false)
})

test('Dialpad a coherent unknown additional office cannot disappear behind a known primary',async()=>{
 const r=await held(nativeChange(n=>{if(n.id===4083099002&&'child_ids'in n&&'name'in n){n.name='Unspecified office';n.location=null}}))
 assert.ok(r.audit.countryProofs.find(p=>p.jobId==='8966839002').issues.includes('unknown-or-conflicting-assigned-office-country'))
})

test('Dialpad a coherent additional India office cannot become a foreign-board zero',async()=>{
 const r=await held(nativeChange(n=>{if(n.id===4017297002&&'child_ids'in n&&'name'in n){n.name='IND-Mumbai';n.location='Mumbai, India'}}))
 const proof=r.audit.countryProofs.find(p=>p.jobId==='8966839002');assert.equal(proof.qualified,true)
 assert.ok(proof.countries.includes('India'));assert.ok(r.audit.failures.some(f=>f.id===proof.jobId&&f.reason.includes('India public role/application binding')))
})

test('Dialpad a known primary country outside all assigned offices remains a conflict',async()=>{
 const r=await held(nativeChange(n=>{if(n.id===8966839002&&n.location&&'title'in n)n.location.name='Sydney, Australia'}))
 assert.ok(r.audit.countryProofs.find(p=>p.jobId==='8966839002').issues.includes('native-workplace-country-alternative-unresolved'))
})

test('Dialpad an unknown primary location cannot borrow foreign assigned offices',async()=>{
 const r=await held(nativeChange(n=>{if(n.id===8966839002&&n.location&&'title'in n)n.location.name='Remote'}))
 assert.equal(r.audit.countryProofs.find(p=>p.jobId==='8966839002').qualified,false)
})

test('Dialpad assigned offices must still reconcile with full office department membership',async()=>{
 const r=await held((p,url)=>{if(url!==API+'offices')return;const v=JSON.parse(p.html);const office=v.offices.find(o=>o.id===4083099002);for(const d of office.departments)d.jobs=d.jobs.filter(j=>j.id!==8966839002);p.html=JSON.stringify(v)})
 assert.ok(r.audit.failures.some(f=>f.reason==='office-native-role-membership-incomplete'))
})

test('Dialpad closing full criteria changes still prevent complete inventory certification',async()=>{
 const r=await held((p,url,visit)=>{if(url!==FEED||visit!==3)return;const v=JSON.parse(p.html);v.jobs[0].content+='&lt;p&gt;Updated current requirement&lt;/p&gt;';p.html=JSON.stringify(v)})
 assert.ok(r.audit.failures.some(f=>f.phase==='final-closing'))
})

test('Dialpad closing cannot borrow a different reviewed stylesheet deployment',async()=>{
 await assert.rejects(replay((p,url,visit)=>{if(url===HOME&&visit===2)p.html=p.html.replaceAll('e6ae067522aa1778.css','0c0acb4b4eb12fe5.css').replaceAll('46e1ec0c4f1be4df.css','aba022fb46a24329.css')}),/stylesheet declaration|styling changed/)
})
