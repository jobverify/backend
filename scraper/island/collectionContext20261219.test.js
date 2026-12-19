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
const append=(html,text)=>{const d=readNativeDocument(html,{sourceRanges:true}),p=d.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('w-richtext'))[0];return html.slice(0,p.sourceOpenEnd)+'<p>'+text+'</p>'+html.slice(p.sourceOpenEnd)}
const unsafe=[
 'This role may be based in the U.K. or India.',
 'You may work remotely from the U.K. or India.',
 'Candidates may work remotely from an undisclosed jurisdiction.',
 'Candidates may be based in Bangalore.',
 'This role can be performed remotely across LATAM.',
 'Remote: Anywhere.',
 'Work authorization restrictions apply in a jurisdiction disclosed after hiring.',
 'Candidates will work with clients in India and APAC. The position may be based elsewhere.',
 'Candidates will work with clients in India and APAC, remotely from Bangalore.',
 'This role may be based in the U.K.; alternatively, candidates can reside elsewhere.',
]
for(const statement of unsafe)test('whole authored context holds unqualified applicant or unknown criteria: '+statement,()=>{
 assert.throws(()=>role('Reading, UK',h=>append(h,statement)),e=>/workplace/.test(e.message)&&e.nativeCriteriaEvidence.fullCriteria.includes(statement)&&e.nativeCriteriaEvidence.application.nativeId==='4551291009'&&e.nativeCriteriaEvidence.sourceDetailComplete===false)
})
const neutral=[
 'Candidates will work with clients in India and APAC.',
 'This role supports applicants in India and APAC.',
 'This position supports customers across India and APAC.',
 'Applicants will support customers throughout Canada and Europe.',
]
for(const statement of neutral)test('complete business-remit paragraph preserves applicant country: '+statement,()=>{
 const value=role('Reading, UK',h=>append(h,statement));assert.equal(value.geography.country,'United Kingdom');assert.ok(value.fullCriteria.includes(statement));assert.equal(value.reviewedCriteriaContextChanged,true)
})
test('dotted same-country constraint remains whole and qualified',()=>{
 const value=role('Reading, UK',h=>append(h,'This role is remote and can be based anywhere in the U.K.'));assert.equal(value.geography.country,'United Kingdom');assert.equal(value.reviewedCriteriaContextChanged,true)
})
test('altered original paragraph cannot borrow unchanged native identity or country',()=>{
 assert.throws(()=>role('Reading, UK',h=>h.replace('EMEA and APJ','EMEA, APJ and India')),/workplace/)
})
test('removed original paragraph cannot borrow the rest of a reviewed criteria carrier',()=>{
 assert.throws(()=>role('Reading, UK',h=>{const d=readNativeDocument(h,{sourceRanges:true}),n=d.nodes(n=>n.tag==='p'&&d.text(n).includes('Island is shaping'))[0];assert.ok(n);return h.slice(0,n.sourceStart)+h.slice(n.sourceEnd)}),/workplace/)
})
for(const statement of unsafe.slice(0,5))test('exact86 original inventory with unresolved context cannot become foreign zero or cleanup: '+statement,async()=>{
 const {jobs,audit,calls}=await collection(({url,value})=>{if(url===UK_URL)value.body=append(value.body,statement)});assert.equal(calls.length,86);assert.equal(jobs.length,0);assert.equal(audit.qualifiedPublishedRoles.length,39);assert.equal(audit.held.length,2);assert.ok(audit.held.every(h=>h.nativeCriteriaEvidence.fullCriteria.includes(statement)));assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('safe neutral context change keeps full role but forbids complete zero and cleanup',async()=>{
 const statement=neutral[0],{jobs,audit}=await collection(({url,value})=>{if(url===UK_URL)value.body=append(value.body,statement)});assert.equal(audit.qualifiedPublishedRoles.length,40);assert.equal(audit.held.length,0);assert.ok(audit.qualifiedPublishedRoles.find(r=>r.url===UK_URL).fullCriteria.includes(statement));assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('unknown role context preserves a healthy India sibling and retained unqualified criteria',async()=>{
 const statement=unsafe[3],{jobs,audit}=await collection(({url,value})=>{value.body=value.body.replaceAll('Florida','India');if(url===UK_URL)value.body=append(value.body,statement)});assert.equal(jobs.length,1);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceDetailComplete,true);assert.equal(jobs[0].sourceScopeComplete,false);assert.equal(audit.held.length,2);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const place of ['work with us','India or an undisclosed jurisdiction'])test('mutable reviewed role still requires a complete native workplace model: '+place,()=>{
 const f=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/collection-20261206.json.gz',import.meta.url)))),html=u=>Buffer.from(f.packets.find(p=>p.url===u).bodyBase64,'base64').toString('utf8').replaceAll('Florida',place),url='https://www.island.io/positions/position-1d_c58',row=collectionListing(html(BOARD)).published.find(r=>r.url===url);assert.throws(()=>collectionRole(html(url),row,f.at),/workplace/)
})

test('regional native model cannot use an unknown null country as same-country proof',()=>{
 const f=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/collection-20261206.json.gz',import.meta.url)))),html=u=>Buffer.from(f.packets.find(p=>p.url===u).bodyBase64,'base64').toString('utf8'),row=collectionListing(html(BOARD)).published.find(r=>r.location==='EMEA - Remote; Reading, UK');assert.ok(row);assert.throws(()=>collectionRole(append(html(row.url),'This role is remote and can be based anywhere in an undisclosed jurisdiction.'),row,'2026-12-06T06:00:00Z'),/workplace/)
})
