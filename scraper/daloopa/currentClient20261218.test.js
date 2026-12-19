import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readDaloopaClient} from './nativeData20261115.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-client-20261218.json.gz',import.meta.url))))
const page=value=>{const text=JSON.stringify(value);return{label:'client',url:fixture.client.requestedUrl,method:'GET',requestBody:null,bytes:Buffer.from(text),text}}
const current=()=>JSON.parse(fixture.client.body)
test('fresh exact native client adds reviewed informational aboutUs without widening authority',()=>{
 const result=readDaloopaClient(page(current()));assert.equal(result.clientId,1165);assert.equal(result.clientName,'Daloopa Private Limited');assert.equal(result.companyWebsite,'https://daloopa.com/');assert.equal(result.formalLegalEmployerQualified,false)
})
for(const[name,change]of[
 ['aboutUs contents',v=>v.aboutUs+=' unknown'],['extra property',v=>v.unreviewed=true],['foreign tenant',v=>v.clientId=999],['foreign company',v=>v.clientName='Foreign'],['foreign website',v=>v.companyWebsite='https://example.org/'],['foreign job route',v=>v.tenantPreferencesMap.career_page_url.url[0].url='https://example.org/'],['applicant control',v=>v.tenantPreferencesMap.form_fields.applicants[25].mandatory=false],
])test('new native profile holds changed '+name,()=>{const value=current();change(value);assert.throws(()=>readDaloopaClient(page(value)),e=>e.code==='DALOOPA_NATIVE_DATA_GAP')})
