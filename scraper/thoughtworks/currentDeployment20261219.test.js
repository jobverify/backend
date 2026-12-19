import assert from'node:assert/strict'
import test from'node:test'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{collectCorporateThoughtworks,corporateContract,API_URL,CAREERS_URL}from'./script.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-deployment-20261219.json.gz',import.meta.url))))
const home=fixture.packets.find(p=>p.url===CAREERS_URL),html=Buffer.from(home.bodyBase64,'base64').toString()
test('Thoughtworks exact current complete declared cohort reaches only its native inventory boundary',async()=>{
 const reads=[],boundary=new Error('retained native inventory boundary')
 await assert.rejects(collectCorporateThoughtworks({fetchPage:async url=>{reads.push(url);if(url===API_URL)throw boundary;const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'only authentic declared current reads');return{url:p.responseURL??p.url,status:p.status,headers:p.headers,body:Buffer.from(p.bodyBase64,'base64').toString()}}}),e=>e===boundary)
 assert.equal(reads.length,5);assert.equal(reads.at(-1),API_URL)
})
test('Thoughtworks current cohort rejects mixed deployments and duplicate program declarations',()=>{
 const old=corporateContract.programs.find(([url])=>url.includes('ACSHASH98b303')),current=fixture.packets.find(p=>p.url.includes('clientlib-dependencies.min.'))
 const mixed=html.replace(new URL(current.url).pathname,new URL(old[0]).pathname);assert.notEqual(mixed,html)
 assert.throws(()=>corporateContract.corporate(mixed),/program/)
 assert.throws(()=>corporateContract.corporate(html.replace('</head>',`<script src="${current.url}"></script></head>`)),/program/)
})
test('Thoughtworks exact current cohort rejects changed whole producer bytes before native listing',async()=>{
 const reads=[]
 await assert.rejects(collectCorporateThoughtworks({fetchPage:async url=>{reads.push(url);const p=fixture.packets.find(p=>p.url===url);assert.ok(p);return{url:p.responseURL??p.url,status:p.status,headers:p.headers,body:Buffer.from(p.bodyBase64,'base64').toString()+(url.includes('clientlib-site.min.')?'\n;void 0;':'')}}}),/whole current producer program changed/)
 assert.ok(!reads.includes(API_URL))
})
