import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {collectionListing,collectionRole,BOARD} from './collectionFacts20261206.js'
import {run} from './script.js'
import {sourceLifecycleCleanupForbidden,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/collection-20261219.json.gz',import.meta.url))))
const UK_URL='https://www.island.io/open-positions/position-4551291009'
const body=url=>Buffer.from(capture.packets.find(p=>p.url===url).bodyBase64,'base64').toString('utf8')
const originalRow=collectionListing(body(BOARD)).published.find(r=>r.url===UK_URL)
function role(location='Reading, UK',change=html=>html){
  const row=structuredClone(originalRow)
  row.location=location;row.displayLocation=location
  for(const fields of row.fields)for(const [key,value]of Object.entries(fields))if(value==='Reading, UK')fields[key]=location
  for(const item of row.businessFields)if(item.value==='Reading, UK')item.value=location
  return collectionRole(change(body(UK_URL).replaceAll('Reading, UK',location)),row,capture.at)
}
async function collection(change=()=>{}){
  const counts=new Map(),calls=[]
  const jobs=await run({requestIntervalMs:0,now:capture.at,fetchImpl:async(url,init)=>{
    calls.push(url);const count=counts.get(url)||0;counts.set(url,count+1)
    const originals=capture.packets.filter(p=>p.url===url),p=originals[count];assert.ok(p,'Only genuine response occurrences')
    assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
    const value={body:Buffer.from(p.bodyBase64,'base64').toString('utf8'),status:p.status,headers:p.headers}
    change({url,count:count+1,value})
    return Object.defineProperties(new Response(value.body,{status:value.status,headers:value.headers}),{url:{value:p.finalUrl},redirected:{value:p.redirected}})
  }})
  return{jobs,audit:jobs.nativeCollectionEvidence,calls}
}
test('genuine current opening and closing Reading UK role has explicit country and complete unchanged criteria',()=>{
  const originals=capture.packets.filter(p=>p.url===UK_URL);assert.equal(originals.length,2);assert.equal(originals[0].sha256,originals[1].sha256)
  const result=role();assert.equal(result.title,'Deal Desk Manager, International');assert.equal(result.sourceDetailComplete,true)
  assert.equal(result.geography.country,'United Kingdom');assert.equal(result.nativeCountry,'United Kingdom')
  assert.equal(result.geography.inferred,false);assert.equal(result.geography.includesIndia,false)
  assert.ok(result.fullCriteria.length>7000);assert.ok(result.fullCriteria.includes('EMEA and APJ'));assert.equal(result.application.nativeId,'4551291009')
})
test('the already supported long country label remains explicit rather than a city guess',()=>{
  const result=role('Reading, United Kingdom');assert.equal(result.geography.country,'United Kingdom');assert.equal(result.geography.inferred,false)
})
for(const location of['Reading','Unmapped office','Reading, UK; India','Reading, UK or Singapore','Reading, UK; APAC','Reading, UK / Asia','Reading, UK or Remote'])test('unqualified workplace alternatives retain a hold: '+location,()=>{
  assert.throws(()=>role(location),/workplace/)
})
test('current genuine configured census reconciles all40 full foreign roles and final membership',async()=>{
  const {jobs,audit,calls}=await collection();assert.equal(calls.length,86);assert.equal(jobs.length,0)
  assert.equal(audit.observedListingCount,40);assert.equal(audit.qualifiedPublishedRoles.length,40);assert.deepEqual(audit.held,[])
  assert.equal(audit.closingMembershipMatch,true);assert.equal(audit.closingFullDetailsMatch,true);assert.equal(audit.closingInventoryAfterDetails,true)
  assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
  assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0)
  assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
const append=(html,text)=>{
  const d=readNativeDocument(html,{sourceRanges:true}),block=d.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('w-richtext'))[0]
  assert.ok(block);return html.slice(0,block.sourceOpenEnd)+'<p>'+text+'</p>'+html.slice(block.sourceOpenEnd)
}
const broadened=[
  originalRow.title+' candidates can work remotely from India.',
  'We welcome applicants residing anywhere in Asia for '+originalRow.title+'.',
  'For this opening, the successful hire may be located anywhere in APAC.',
  originalRow.title+' is a remote opportunity available globally.',
  'The workplace for '+originalRow.title+' may be India or the UK.',
  'Our new colleague may choose to work from any country.',
  'For '+originalRow.title+', applications are welcome from candidates throughout Asia Pacific.',
  'The person joining this team may be based in India, Singapore or the United Kingdom.',
]
for(const statement of broadened)test('same native role cannot silently ignore authored workplace scope: '+statement,()=>{
  assert.throws(()=>role('Reading, UK',html=>append(html,statement)),/workplace/)
})
for(const statement of broadened.slice(0,4))test('broadened authored scope cannot become complete foreign-only zero or permit cleanup: '+statement,async()=>{
  const {jobs,audit}=await collection(({url,value})=>{if(url===UK_URL)value.body=append(value.body,statement)})
  assert.equal(jobs.length,0);assert.equal(audit.qualifiedPublishedRoles.length,39)
  assert.equal(audit.held.filter(r=>r.url===UK_URL).length,2)
  assert.ok(audit.held.every(r=>r.reason.includes('workplace')))
  assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a held broadened UK role preserves a healthy India sibling with partial scope',async()=>{
  const {jobs,audit}=await collection(({url,value})=>{
    value.body=value.body.replaceAll('Florida','India')
    if(url===UK_URL)value.body=append(value.body,broadened[0])
  })
  assert.equal(jobs.length,1);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceDetailComplete,true)
  assert.equal(audit.qualifiedIndiaJobs,1);assert.equal(jobs[0].sourceScopeComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const[name,change]of[
  ['missing full criteria',html=>html.replaceAll('w-richtext','missing-criteria')],
  ['explicit closure',html=>append(html,'This position is no longer accepting applications.')],
  ['unpublished role',html=>html.replace('<main ','<main data-is-published="false" ')],
  ['typed India contradiction',html=>html.replace('<main ','<main data-country="IN" ')],
  ['expired role',html=>html.replace('<main ','<main data-valid-through="2026-01-01" ')],
])test('the actual UK role retains its '+name+' hold',()=>{
  assert.throws(()=>role('Reading, UK',change))
})
test('explicit dotted UK alias and a labelled matching country preserve full criteria',()=>{
  const result=role('Reading, U.K.',html=>html.replace('<main ','<main data-country="UK" '))
  assert.equal(result.nativeCountry,'United Kingdom');assert.equal(result.geography.inferred,false);assert.equal(result.sourceDetailComplete,true)
})
test('market responsibility prose does not invent an applicant workplace',()=>{
  const statement='This position supports customers across India and APAC.'
  const result=role('Reading, UK',html=>append(html,statement));assert.equal(result.geography.country,'United Kingdom');assert.ok(result.fullCriteria.includes(statement))
})
test('changed final census membership prohibits a complete zero and cleanup',async()=>{
  const {jobs,audit}=await collection(({url,count,value})=>{
    if(url!==BOARD||count!==3)return
    const d=readNativeDocument(value.body,{sourceRanges:true})
    const has=n=>n.tag==='a'&&n.attrs.href==='/open-positions/position-4551291009'||n.children?.some(c=>typeof c!=='string'&&has(c))
    const card=d.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('job-item')&&has(n))[0];assert.ok(card)
    value.body=value.body.slice(0,card.sourceStart)+value.body.slice(card.sourceEnd)
  })
  assert.equal(jobs.length,0);assert.equal(audit.closingMembershipMatch,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('changed full closing criteria prohibit a complete zero and cleanup',async()=>{
  const {jobs,audit}=await collection(({url,count,value})=>{if(url===UK_URL&&count===2)value.body=append(value.body,'Additional requirement: maintain clear approval records.')})
  assert.equal(jobs.length,0);assert.equal(audit.closingFullDetailsMatch,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const country of ['United Kingdom','UK'])test('authored remote work within the same explicit country remains qualified: '+country,()=>{
 const result=role('Reading, UK',html=>append(html,'This role is remote and can be based anywhere in the '+country+'.'));assert.equal(result.geography.country,'United Kingdom')
})
test('anywhere outside a single explicit country remains held',()=>{
 assert.throws(()=>role('Reading, UK',html=>append(html,'This role may be based in the UK or anywhere else.')),/workplace/)
})
