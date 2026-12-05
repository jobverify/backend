import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-declared-cohort-20261129.json.gz',import.meta.url))))
const body=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8')
// The current opening is genuine; closing remains an explicit unobserved
// boundary in this fixture. No recorded opening is relabelled as a fresh close.
function replay(edit=(p,text)=>text){const reads=[],boundary=Object.freeze({unobservedCurrentClosing:true});return{reads,boundary,options:{requestIntervalMs:0,fetchImpl:async(url,init)=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
 if(url==='https://www.ameyo.com/'&&reads.includes(url))throw boundary
 const p=fixture.responses.find(p=>p.url===url);assert.ok(p,'Only the genuine current declared opening graph: '+url);reads.push(url)
 return Object.defineProperty(new Response(edit(p,body(p)),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
}}}}

test('Ameyo reviewed current opening binds the complete parent native criteria before the unobserved closing boundary',async()=>{
 const r=replay();await assert.rejects(run(r.options),error=>error===r.boundary)
 assert.equal(r.reads.length,20)
 assert.equal(r.reads.at(-1),'https://app.recruiterbox.com/widget/2176/openings/')
 const native=JSON.parse(body(fixture.responses.at(-1)))
 assert.equal(native.length,39);assert.ok(native.every(row=>row.company_name==='Exotel Techcom Pvt Ltd'))
 assert.equal(native.filter(row=>row.location.country==='India').length,33)
 assert.equal(fixture.closingNativeObserved,false)
})

test('Ameyo current cohort does not admit an unrelated new executable or changed product recruitment target',async()=>{
 for(const mode of ['program','handoff']){
  const r=replay((p,text)=>mode==='program'&&p.url.includes('/turbopack-')?text+';globalThis.changedHiring=true;':mode==='handoff'&&p.url==='https://exotel.com/ameyo-contact-center-by-exotel/'?text.replaceAll('/about-us/careers/','/foreign-careers/'):text)
  await assert.rejects(run(r.options),error=>error!==r.boundary&&error.failureKind==='parser_or_contract_error')
 }
})

test('Ameyo current SDK and whole native criteria metadata must remain connected',async()=>{
 const r=replay((p,text)=>{if(p.url!=='https://app.recruiterbox.com/widget/2176/openings/')return text;const rows=JSON.parse(text);rows[0].company_name='Ameyo';return JSON.stringify(rows)})
 await assert.rejects(run(r.options),/entire declared SDK\/API native metadata binding/)
})
