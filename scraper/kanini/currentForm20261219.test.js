import assert from'node:assert/strict'
import test from'node:test'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{runCurrentKanini}from'./currentNative20261117.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-form-20261219.json.gz',import.meta.url)))),profile=JSON.parse(readFileSync(new URL('./currentProfile20261117.json',import.meta.url)))
const replay=async edit=>{const reads=[],counts=new Map(),boundary=new Error('native questions boundary');await assert.rejects(runCurrentKanini({requestIntervalMs:0,fetchImpl:async(url,init)=>{reads.push(url);if(url===profile.formAPI)throw boundary;const key=JSON.stringify([url,init.method,init.body]),n=counts.get(key)??0;counts.set(key,n+1);const candidates=fixture.prefix.filter(p=>p.url===url&&p.method===init.method&&(p.requestBody??'')===(init.body??'')),p=url===fixture.assets[0].url?fixture.assets[0]:candidates[n];assert.ok(p,'authentic current captured request '+url);const body=p.body??Buffer.from(p.bodyBase64,'base64').toString();return Object.defineProperty(new Response(edit?edit(url,body):body,{status:p.status,headers:p.headers}),'url',{value:p.responseURL??p.url})}}),edit?/whole exact native form\/client original/:e=>e===boundary);return reads}
test('KANINI current exact form and renderer reach native questions without qualifying validation',async()=>{const reads=await replay();assert.equal(reads.at(-1),profile.formAPI);assert.ok(reads.includes(fixture.assets[0].url))})
test('KANINI changed current renderer bytes remain rejected before native questions',async()=>{const reads=await replay((url,body)=>body+(url===fixture.assets[0].url?'\n;void 0;':''));assert.ok(!reads.includes(profile.formAPI))})
