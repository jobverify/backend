import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readDaloopaClient} from './nativeData20261115.js'

// Derived current configuration from the unchanged November25 carrier plus
// the observed December8 settings. It is not a complete live source pass.
// Original current bytes, including the unused cookie, remain protected.
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-client-20261125.json.gz',import.meta.url))))
const response=fixture.responses[1]
const powers={"1001":false,"1002":false,"1003":true,"1004":false,"1005":false,"1006":false,"1007":true,"1008":true,"1009":true,"1010":true,"1011":false,"1012":false,"1013":false,"1014":false,"1015":false,"1016":false}
function current(){
 const value=JSON.parse(response.body)
 value.tenantPreferencesMap.form_fields.applicants[25].enabled=true
 value.tenantPreferencesMap.form_fields.applicants[25].mandatory=true
 value.tenantPreferencesMap.power_features=structuredClone(powers)
 value.cookie='unused-test-only-opaque-value'
 return value
}
function page(value){const text=JSON.stringify(value);return{label:'client',url:response.requestedUrl,method:'GET',requestBody:null,bytes:Buffer.from(text),text}}
const gap=error=>error.code==='DALOOPA_NATIVE_DATA_GAP'&&error.lifecycleCleanupAllowed===false

test('current reviewed client settings retain native employer and all authority holds',()=>{
 const result=readDaloopaClient(page(current()))
 assert.equal(result.clientId,1165)
 assert.equal(result.clientName,'Daloopa Private Limited')
 assert.equal(result.companyWebsite,'https://daloopa.com/')
 assert.equal(result.formalLegalEmployerQualified,false)
 assert.equal(result.unqualifiedCookiePresent,true)
 assert.equal(Object.hasOwn(result,'cookie'),false)
})

test('unused opaque cookie contents do not gate the reviewed current public job configuration',()=>{
 const first=current(),second=current();second.cookie='a-different-unused-test-value'
 assert.notEqual(readDaloopaClient(page(first)).carrierSHA256,readDaloopaClient(page(second)).carrierSHA256)
 assert.deepEqual(readDaloopaClient(page(first)).publicCareerURLs,readDaloopaClient(page(second)).publicCareerURLs)
})

for(const[name,change]of[
 ['employer',value=>value.clientName='Another company'],
 ['employer ID',value=>value.clientId=9999],
 ['company website',value=>value.companyWebsite='https://example.org/'],
 ['public job route',value=>value.tenantPreferencesMap.career_page_url.url[0].url='https://example.org/'],
 ['applicant control',value=>value.tenantPreferencesMap.form_fields.applicants[25].mandatory=false],
 ['power feature',value=>value.tenantPreferencesMap.power_features['1001']=true],
 ['unexpected field',value=>value.unreviewedControl=true],
 ['nonstring cookie',value=>value.cookie={unexpected:true}],
])test('current client still rejects changed '+name,()=>{const value=current();change(value);assert.throws(()=>readDaloopaClient(page(value)),gap)})

test('reviewed current JSON object-key order carries no employer or job authority',()=>{
 const value=current(),reordered=Object.fromEntries(Object.entries(value).reverse())
 const before=readDaloopaClient(page(value)),after=readDaloopaClient(page(reordered))
 assert.equal(after.clientId,before.clientId)
 assert.equal(after.clientName,before.clientName)
 assert.equal(after.companyWebsite,before.companyWebsite)
 assert.deepEqual(after.publicCareerURLs,before.publicCareerURLs)
 assert.equal(after.formalLegalEmployerQualified,false)
 assert.notEqual(after.carrierSHA256,before.carrierSHA256)
})
