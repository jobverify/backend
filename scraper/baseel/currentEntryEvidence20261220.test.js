import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createBaseelScraper} from './script.js'
import {runCurrentCorporatePublication} from './currentNative20261220.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const packets=['com','in'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+name+'-20261220.json.gz',import.meta.url)))))
const bodies=packets.map(packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8'))
const response=(index,body)=>Object.defineProperty(new Response(body,{status:200,headers:packets[index].headers}),'url',{value:packets[index].url})

for(const target of [0,1])test('rejected title on configured page '+target+' keeps its full acquired body before identity checks',async t=>{
 let reads=0;const altered=bodies[target].replace(/(<title(?:\s[^>]*)?>)[\s\S]*?(<\/title>)/i,'$1Independent changed publisher$2')
 assert.notEqual(altered,bodies[target])
 t.mock.method(globalThis,'fetch',async url=>{const at=reads++;assert.equal(url,packets[at].url);return response(at,at===target?altered:bodies[at])})
 let failure
 try{await createCatalogScraper(getScraperCatalog().find(p=>p.source==='baseel')).run({})}catch(error){failure=error}
 assert.match(failure.message,/identity/i);assert.equal(reads,target+1)
 const documents=failure.nativeCollectionEvidence.originalCorporateDocuments
 assert.equal(documents.length,target+1);assert.equal(documents[target].originalHTML,altered)
 assert.equal(documents[target].qualified,false)
 if(target===1)assert.equal(documents[0].originalHTML,bodies[0])
 assert.equal(failure.nativeCollectionEvidence.sourceScopeComplete,false)
})

for(const [name,invoke]of [['public',run],['factory',options=>createBaseelScraper().run(options)]])test(name+' entry deadline includes the supported fetchPage getter before any GET',async t=>{
 let mono=0,reads=0,getterReads=0;t.mock.method(performance,'now',()=>mono)
 t.mock.method(globalThis,'fetch',async()=>{reads++;return response(0,bodies[0])})
 await assert.rejects(invoke({timeoutMs:10,get fetchPage(){getterReads++;mono=60;return undefined}}),{name:'TimeoutError'})
 assert.equal(reads,0);assert.equal(getterReads,1)
})

test('resolved supported source budget is enforced before any later option getter',async t=>{
 let mono=0,later=0,reads=0;t.mock.method(performance,'now',()=>mono)
 t.mock.method(globalThis,'fetch',async()=>{reads++;return response(0,bodies[0])})
 await assert.rejects(run({get timeoutMs(){mono=60;return 10},get requestTimeoutMs(){later++;throw Error('secondary getter must not run')}}),{name:'TimeoutError'})
 assert.equal(later,0);assert.equal(reads,0)
})

for(const reason of [Object.freeze({entryCaller:true}),null,0])test('entry option cancellation keeps exact caller '+String(reason),async t=>{
 const controller=new AbortController();let mono=0,later=0,reads=0;t.mock.method(performance,'now',()=>mono)
 t.mock.method(globalThis,'fetch',async()=>{reads++;throw Error('No GET after cancellation')})
 await assert.rejects(run({signal:controller.signal,timeoutMs:10,get fetchText(){controller.abort(reason);mono=60;return undefined},get fetchPage(){later++;return undefined}}),error=>Object.is(error,reason))
 assert.equal(later,0);assert.equal(reads,0)
})

test('direct native entry uses the same pre-option deadline token',async t=>{
 let mono=0,reads=0;t.mock.method(performance,'now',()=>mono)
 t.mock.method(globalThis,'fetch',async()=>{reads++;return response(0,bodies[0])})
 await assert.rejects(runCurrentCorporatePublication({sourceTimeoutMs:10,get fetchText(){mono=60;return undefined}}),{name:'TimeoutError'})
 assert.equal(reads,0)
})

test('unchanged healthy audit document shape stays compatible with saved JSON',async t=>{
 let reads=0;t.mock.method(globalThis,'fetch',async()=>response(reads,bodies[reads++]))
 const jobs=await run()
 assert.equal(reads,2)
 for(const [index,document]of jobs.nativeCollectionEvidence.originalCorporateDocuments.entries()){
  assert.deepEqual(Object.keys(document),['url','originalHTML','bodySHA256','titles'])
  assert.equal(document.originalHTML,bodies[index]);assert.equal(Object.hasOwn(document,'qualified'),false)
 }
})

test('paired legacy diagnostics preserve the supported five-minute upper bound',async()=>{
 const reason=Object.freeze({legacyDiagnostic:true})
 await assert.rejects(run({timeoutMs:300000,requestTimeoutMs:300000,fetchPage:async()=>{throw reason},fetchText:async()=>''}),error=>error===reason)
})

test('default native source retains its three-minute upper bound without acquisition',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('No GET after invalid native bound')})
 await assert.rejects(run({timeoutMs:180001}),/source budget/i)
 assert.equal(calls,0)
})
