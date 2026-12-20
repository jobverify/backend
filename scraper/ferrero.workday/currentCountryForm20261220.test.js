import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {readCountryForm,JOBS,PROFILE} from './nativeModels.js'
const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261220/current-form.json.gz',import.meta.url)))).packets
const p=packets.find(p=>p.url===JOBS),original={status:p.status,url:p.finalURL,contentType:p.headers['content-type'],html:Buffer.from(p.bodyBase64,'base64').toString('utf8')}
const add=(html,input)=>html.replace(/(<form\b[^>]*id="views-exposed-form-jobs-jobs"[^>]*>)/,'$1'+input)
const changeForm=(html,change)=>html.replace(/<form\b[^>]*id="views-exposed-form-jobs-jobs"[^>]*>/,change)
const INDIA=JOBS+'?search_country=&country%5BIndia%5D=India'
test('genuine current GET form serializes only its blank search and literal India checkbox',()=>{
 const model=readCountryForm(original)
 assert.equal(model.indiaURL,INDIA);assert.deepEqual(model.successfulControls,[['search_country',''],['country[India]','India']])
 assert(model.publishedIndiaCandidateCount>0);assert.equal(model.rawHTML,original.html)
})
test('unchecked foreign facet dictionary changes do not alter the declared India GET query',()=>{
 const html=add(original.html,'<input type="checkbox" name="country[Test Unselected Region]" value="Test Unselected Region">')
 assert.notEqual(html,original.html);assert.equal(readCountryForm({...original,html}).indiaURL,INDIA)
})
for(const[name,mutate]of[
 ['unknown form authority',s=>s.replace('id="views-exposed-form-jobs-jobs"','id="views-exposed-form-jobs-jobs" data-country="US"')],
 ['changed form method',s=>changeForm(s,tag=>tag.replace('method="get"','method="post"'))],
 ['changed form action',s=>changeForm(s,tag=>tag.replace('action="/int/en/jobs"','action="https://unrelated.invalid/jobs"'))],
 ['foreign India checkbox value',s=>s.replace('name="country[India]" value="India"','name="country[India]" value="US"')],
 ['preselected foreign checkbox',s=>add(s,'<input type="checkbox" checked name="country[United States]" value="United States">')],
 ['additional successful hidden query',s=>add(s,'<input type="hidden" name="country[United States]" value="United States">')],
 ['additional successful text query',s=>add(s,'<input type="text" name="location" value="United States">')],
 ['duplicate selected India authority',s=>add(s,'<input type="checkbox" name="country[India]" value="India">')],
 ['disabled country owner',s=>s.replace('id="views-exposed-form-jobs-jobs"','id="views-exposed-form-jobs-jobs" disabled')],
 ['unknown unchecked filter family',s=>add(s,'<input type="checkbox" name="redirect[external]" value="external">')],
 ['checkbox name and value conflict',s=>add(s,'<input type="checkbox" name="country[France]" value="India">')],
])test('current form keeps GET authority fail-closed: '+name,()=>{
 const html=mutate(original.html);assert.notEqual(html,original.html)
 assert.throws(()=>readCountryForm({...original,html}),/country|form|GET/i)
})
test('synthetic legacy profile still uses the original exact declared control contract',()=>{
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;'),attrs=Object.entries(PROFILE.countryFormAttributes).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')
 const html='<form '+attrs+'>'+PROFILE.countryFormInputs.map((v,i)=>'<input id="legacy-'+i+'" type="'+esc(v.type)+'"'+(v.name===null?'':' name="'+esc(v.name)+'"')+(v.value===null?'':' value="'+esc(v.value)+'"')+'>'+(v.name==='country[India]'?'<label for="legacy-'+i+'">India (10)</label>':'')).join('')+'</form>'
 assert.equal(readCountryForm({...original,html}).indiaURL,INDIA)
 assert.throws(()=>readCountryForm({...original,html:add(html,'<input type="checkbox" name="country[Test]" value="Test">')}),/country|GET/i)
})
