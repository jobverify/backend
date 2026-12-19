import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {run} from './script.js'
import {CAREERS_URL,CANONICAL_URL,extractCurrentListings,extractCurrentDetail} from './currentNative.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-cohort-20261218.json.gz',import.meta.url))))
const decode=p=>Buffer.from(p.bodyBase64,'base64').toString()
const scripts=html=>readNativeDocument(html).nodes(n=>n.tag==='script'&&!n.attrs.src)
const sha=value=>createHash('sha256').update(value).digest('hex')
const listings=extractCurrentListings(decode(capture.packets[1]))
const original=decode(capture.packets[2])
function replay(change=()=>{},options={}){
 let reads=0
 return{get reads(){return reads},promise:run({now:()=>capture.capturedAt,...options,fetchImpl:async(url,init)=>{
  const p=structuredClone(capture.packets[reads++]);assert.ok(p,'No uncaptured source request')
  assert.equal(url,p.requestedUrl);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const row={...p,body:decode(p)};await change(row,reads)
  return Object.defineProperty(new Response(row.body,{status:row.status,headers:row.headers}),'url',{value:row.responseUrl})
 }})}
}
function editJob(html,change){
 const carrier=scripts(html)[5],ast=parse(carrier.raw,{ecmaVersion:'latest'})
 const value=ast.body[3].declarations[0].init.arguments[0],rows=JSON.parse(value.value)
 change(rows[0])
 const raw=carrier.raw.slice(0,value.start)+JSON.stringify(JSON.stringify(rows))+carrier.raw.slice(value.end)
 return html.replace(carrier.raw,raw)
}

test('E2logy original current cohort retains eight genuine HTTP entities',()=>{
 assert.equal(capture.kind,'original-e2logy-current-opening-closing-cohort');assert.equal(capture.error,undefined)
 assert.equal(capture.packets.length,8)
 assert.deepEqual(capture.packets.map(p=>p.status),[301,200,200,200,200,200,200,301])
 for(const p of capture.packets)assert.equal(sha(Buffer.from(p.bodyBase64,'base64')),p.sha256)
 assert.equal(capture.packets[0].headers.location,CANONICAL_URL)
 assert.equal(capture.packets[7].requestedUrl,CAREERS_URL)
})

test('E2logy current declared deployment reads both original India roles as data',()=>{
 const jobs=listings.map((row,i)=>extractCurrentDetail(decode(capture.packets[i+2]),row))
 assert.deepEqual(jobs.map(j=>j.jobId),['424443000011711102','424443000011810002'])
 assert.deepEqual(jobs.map(j=>j.location),['Noida, India','Ahmedabad, India'])
 assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.sourceDescription.length>1000))
 assert.ok(jobs.every(j=>j.postingDate===null&&j.sourceApplicationHandoff.activationVerified===false&&!j.lifecycleCleanupAllowed))
})

test('E2logy current optional canonical navigation reconciles all original opening and closing responses',async()=>{
 const io=replay(),jobs=await io.promise
 assert.equal(io.reads,8);assert.equal(jobs.length,2)
 assert.equal(jobs.nativeCollectionEvidence.requests,8)
 assert.equal(jobs.nativeCollectionEvidence.nativeOpeningClosingCriteriaMatch,true)
 assert.deepEqual(jobs.nativeCollectionEvidence.receipts.map(r=>r.status),[301,200,200,200,200,200,200,301])
 assert.ok(jobs.nativeCollectionEvidence.receipts.every(r=>r.bodyComplete&&r.sha256))
 assert.equal(readInventoryEvidence(jobs).surface,CANONICAL_URL)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(jobs.every(j=>j.sourceScopeComplete===false&&j.lifecycleCleanupAllowed===false))
})

test('E2logy current output limit retains full native closing coverage',async()=>{
 const io=replay(()=>{},{maxJobs:1}),jobs=await io.promise
 assert.equal(jobs.length,1);assert.equal(io.reads,8)
 assert.equal(jobs.nativeCollectionEvidence.inspectedNativeDetails,2)
 assert.equal(jobs.nativeCollectionEvidence.sourceExplicitOutputLimit,1)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

for(const [name,change]of[
 ['external redirect',p=>{p.headers.location='https://example.com/careers'}],
 ['downgraded redirect',p=>{p.headers.location='http://www.e2logy.com/careers'}],
 ['credential redirect',p=>{p.headers.location='https://user@www.e2logy.com/careers'}],
 ['changed path',p=>{p.headers.location=CANONICAL_URL+'/other'}],
 ['query redirect',p=>{p.headers.location=CANONICAL_URL+'?other=true'}],
 ['fragment redirect',p=>{p.headers.location=CANONICAL_URL+'#other'}],
 ['unreviewed status',p=>{p.status=302}],
 ['unexpected transport final URL',p=>{p.responseUrl=CANONICAL_URL}],
])test('E2logy current navigation rejects '+name,async()=>{
 const io=replay((row,n)=>{if(n===1)change(row)})
 await assert.rejects(io.promise,/redirect|HTTP|final URL|canonical/);assert.equal(io.reads,1)
})

for(const status of [401,403,429])test('E2logy current native denial '+status+' stops immediately',async()=>{
 const io=replay((row,n)=>{if(n===1)row.status=status})
 await assert.rejects(io.promise,e=>e.status===status&&e.abortRetries===true);assert.equal(io.reads,1)
})

test('E2logy current navigation rejects changed closing redirect identity',async()=>{
 const io=replay((row,n)=>{if(n===8)row.headers.location='https://www.e2logy.com/other'})
 await assert.rejects(io.promise,/redirect|canonical/);assert.equal(io.reads,8)
})

test('E2logy current navigation rejects a direct closing page after an opening redirect',async()=>{
 const io=replay((row,n)=>{if(n===8){row.status=200;row.body=decode(capture.packets[1])}})
 await assert.rejects(io.promise,/Closing.*canonical|redirect/);assert.equal(io.reads,8)
})

test('E2logy current response retains exact frozen caller cancellation',async()=>{
 const controller=new AbortController(),reason=Object.freeze({code:'caller-cancel'})
 const io=replay(async(_row,n)=>{if(n===1){await Promise.resolve();controller.abort(reason)}},{signal:controller.signal})
 await assert.rejects(io.promise,error=>error===reason);assert.equal(io.reads,1)
})

for(const [name,change]of[
 ['unknown declaration',html=>html.replace('career-website-common.11c660ed9c1aa8a0d7ce33fe771a41f8.js','career-website-common.unknown.js')],
 ['old consent with new deployment',html=>html.replace('enabled: true','enabled: false')],
 ['extra asset-map authority',html=>{const p=scripts(html)[2];return html.replace(p.raw,p.raw+';window.unreviewed=true;')}],
 ['changed complete carrier syntax',html=>{const p=scripts(html)[5];return html.replace(p.raw,p.raw+';jobs.length=0;')}],
 ['hidden data carrier',html=>{const p=scripts(html)[5];return html.replace('<script>'+p.raw+'</script>','<script hidden>'+p.raw+'</script>')}],
 ['native country conflict',html=>editJob(html,row=>{row.Country='Canada'})],
 ['criteria country conflict',html=>editJob(html,row=>{row.Job_Description+='<p>Work Country: Canada.</p>'})],
 ['closed native role',html=>editJob(html,row=>{row.Job_Description+='<p>This position is closed.</p>'})],
])test('E2logy current deployment rejects '+name,()=>{
 const changed=change(original);assert.notEqual(changed,original,'Mutation must affect the original response')
 assert.throws(()=>extractCurrentDetail(changed,listings[0]),/program|declaration|authority|carrier|country|metadata|closed/)
})

test('E2logy current run rejects changed closing native criteria',async()=>{
 const io=replay((row,n)=>{if(n===5)row.body=editJob(row.body,j=>{j.Job_Description+='<p>Additional mandatory source criterion.</p>'})})
 await assert.rejects(io.promise,/Closing native role criteria/);assert.equal(io.reads,5)
})
