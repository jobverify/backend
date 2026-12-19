import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.fetch=async()=>{throw Error('Kuku boundary correction network forbidden')}
const {run,createKukuFMScraper}=await import('./script.js')
const {dispatchCurrentKuku}=await import('./currentNative20261219.js')
const {createCurrentReader}=await import('./currentRead20261219.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const HOME='https://app.pyjamahr.com/careers?company=Kuku%20FM&company_uuid=8B92017E1E&isHeaderVisible=true&is_careers_page=true',provider=getScraperCatalog().find(r=>r.source==='kukufm')
const entries=[['public',run],['factory',options=>createKukuFMScraper().run(options)],['direct-current',options=>dispatchCurrentKuku(options,()=>assert.fail('No historical acquisition expected'))],['registered',options=>createCatalogScraper(provider).run(options)],['direct-reader',async options=>{let io;try{io=createCurrentReader(options,[[HOME,'html']]);return await io.read(HOME)}finally{io?.close()}}]]
for(const [entry,start]of entries)test(entry+' known expired source budget prevents a later throwing option getter',async t=>{
 let clock=0,later=0,reads=0;t.mock.method(performance,'now',()=>clock)
 const secondary=Error('after known source expiry'),error=await start({fetchImpl:async()=>{reads++;assert.fail('Expired source read')},requestIntervalMs:0,get sourceTimeoutMs(){clock=150;return 100},get requestTimeoutMs(){later++;throw secondary}}).then(()=>assert.fail('Expired source succeeded'),e=>e)
 assert.equal(error?.name,'TimeoutError');assert.notEqual(error,secondary);assert.equal(later,0);assert.equal(reads,0)
})
for(const stage of ['url','headers'])test('timely403 retains status and receipt before throwing '+stage+' getter',async()=>{
 let reads=0,bodyReads=0,disposals=0;const secondary=Object.freeze({metadata:stage}),response={status:403,get url(){if(stage==='url')throw secondary;return HOME},get headers(){throw secondary},body:{getReader(){bodyReads++;assert.fail('Denied body')},cancel(){disposals++;return Promise.resolve()}}}
 const error=await run({sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>{reads++;return response}}).then(()=>assert.fail('Denied source succeeded'),e=>e)
 assert.equal(error.httpStatus,403);assert.equal(error.status,403);assert.equal(error.nativeCollectionEvidence.nativeReads[0].receipts[0].status,403)
 assert.equal(reads,1);assert.equal(bodyReads,0);assert.equal(disposals,1)
})
for(const [entry,start]of entries)for(const reason of [null,0,Object.freeze({caller:'source-option'})])test(entry+' source getter caller reason outranks known expiry: '+String(reason),async t=>{
 let clock=0,later=0,reads=0;const caller=new AbortController();t.mock.method(performance,'now',()=>clock)
 await assert.rejects(start({signal:caller.signal,fetchImpl:async()=>{reads++},requestIntervalMs:0,get sourceTimeoutMs(){clock=150;caller.abort(reason);return 100},get requestTimeoutMs(){later++;throw Error('after expired source')}}),e=>e===reason);assert.equal(later,0);assert.equal(reads,0)
})
for(const spent of [90,100,150])test('a later option throwing at '+spent+'ms preserves timely error or known source deadline',async t=>{
 let clock=0,reads=0;const secondary=Object.freeze({later:'getter'});t.mock.method(performance,'now',()=>clock)
 const error=await run({sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>{reads++},get requestTimeoutMs(){clock=spent;throw secondary}}).then(()=>assert.fail('Unexpected getter success'),e=>e)
 if(spent<100)assert.equal(error,secondary);else assert.equal(error?.name,'TimeoutError');assert.equal(reads,0)
})
async function metadataCase(t,{status=403,stage='headers',spent=0,reason,abort=false,cleanup=false,url=HOME}={}){
 let clock=0,reads=0,bodyReads=0,disposals=0;const caller=new AbortController(),secondary=Object.freeze({metadata:stage});t.mock.method(performance,'now',()=>clock)
 const fail=()=>{clock=spent;if(abort)caller.abort(reason);throw secondary},response={get status(){if(stage==='status')return fail();return status},get url(){if(stage==='url')return fail();return url},get headers(){return fail()},body:{getReader(){bodyReads++;assert.fail('Unreadable denied metadata cannot read entity')},cancel(){disposals++;if(cleanup)clock=150;return Promise.resolve()}}}
 const error=await run({signal:caller.signal,sourceTimeoutMs:100,requestTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>{reads++;return response}}).then(()=>assert.fail('Unexpected metadata success'),e=>e)
 return {error,secondary,receipt:error?.nativeCollectionEvidence?.nativeReads?.[0]?.receipts?.[0],reads,bodyReads,disposals}
}
for(const status of [401,429])for(const stage of ['url','headers'])test('known'+status+' survives unreadable '+stage+' without inventing metadata',async t=>{
 const r=await metadataCase(t,{status,stage});assert.equal(r.error.httpStatus,status);assert.equal(r.receipt.status,status);assert.equal(r.error.cause,r.secondary);assert.equal(r.error.responseMetadataComplete,false);assert.equal(r.error.responseUrl,stage==='url'?null:HOME);assert.equal(r.reads,1);assert.equal(r.bodyReads,0);assert.equal(r.disposals,1)
})
for(const stage of ['url','headers'])for(const spent of [100,150])test('actually late '+stage+' metadata at '+spent+'ms keeps timeout ownership',async t=>{
 const r=await metadataCase(t,{stage,spent});assert.equal(r.error.name,'TimeoutError');assert.equal(r.error.httpStatus,undefined);assert.equal(r.reads,1);assert.equal(r.bodyReads,0);assert.equal(r.disposals,1)
})
for(const stage of ['url','headers'])for(const reason of [null,0,Object.freeze({caller:'metadata'})])test(stage+' metadata preserves exact caller '+String(reason),async t=>{
 const r=await metadataCase(t,{stage,reason,abort:true,spent:150});assert.equal(r.error,reason);assert.equal(r.reads,1);assert.equal(r.bodyReads,0);assert.equal(r.disposals,1)
})
for(const [status,stage]of [[200,'headers'],[403,'status']])test('no denial is invented for unobserved status or known'+status+' metadata failure',async t=>{
 const r=await metadataCase(t,{status,stage});assert.equal(r.error,r.secondary);assert.equal(r.error.httpStatus,undefined);assert.equal(r.bodyReads,0);assert.equal(r.disposals,1)
})
test('known other response URL keeps authority conflict when denial headers throw',async t=>{
 const r=await metadataCase(t,{url:'https://example.com/not-the-native-board'});assert.equal(r.error.httpStatus,403);assert.equal(r.error.responseIdentityQualified,false);assert.equal(r.error.failureKind,'parser_or_contract_error');assert.equal(r.error.softFailure,false);assert.equal(r.receipt.finalURL,'https://example.com/not-the-native-board');assert.equal(r.bodyReads,0)
})
for(const stage of ['url','headers'])test('known timely denial with unreadable '+stage+' survives cleanup-only expiry',async t=>{
 const r=await metadataCase(t,{stage,cleanup:true});assert.equal(r.error.httpStatus,403);assert.equal(r.receipt.status,403);assert.equal(r.bodyReads,0);assert.equal(r.disposals,1)
})
