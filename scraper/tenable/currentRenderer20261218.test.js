import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {verifyTenableRenderer} from './rendererBinding.js'
const records=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-renderer-20261218.json.gz',import.meta.url))))
const body=p=>Buffer.from(p.bodyBase64,'base64').toString()
const search=body(records.find(p=>p.url.endsWith('/careers/search'))),program=body(records.find(p=>p.url.endsWith('index.js')))
test('Tenable reviewed current production renderer binds its complete native GET feed',()=>{
 const proof=verifyTenableRenderer(search,program)
 assert.equal(proof.apiUrl,'https://www.tenable.com/evaluations/api/v1/jobs')
 assert.equal(proof.productionElement,'tenable-job-board')
 assert.equal(proof.countryAlias.countryCode,'KR')
})
test('Tenable current renderer rejects changed native operation and unknown executable bytes',()=>{
 for(const altered of [program.replace('/evaluations/api/v1/jobs','/evaluations/api/v1/jobs?country=India'),program.replace('Error parsing response','Unreviewed parsing response')]){
  assert.notEqual(altered,program)
  assert.throws(()=>verifyTenableRenderer(search,altered),/URL changed|unreviewed program/)
 }
})
