import test from 'node:test'
import assert from 'node:assert/strict'
import {originals,capturedTransport,responseFor} from './currentTestSupport20261219.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
globalThis.fetch=async()=>{throw Error('Uncaptured Kreeti network forbidden')}
const {run}=await import('./script.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const provider=getScraperCatalog().find(row=>row.source==='kreetitechnologies')
const opts={requestIntervalMs:0,now:()=> '2026-12-19T00:00:00Z'}
const edit=(packet,transform)=>({...packet,bodyBase64:Buffer.from(transform(Buffer.from(packet.bodyBase64,'base64').toString())).toString('base64')})
test('actual registered injected current route retains three non-vacancy observations and holds',async()=>{
 const transport=capturedTransport(),jobs=await createCatalogScraper(provider).run({...opts,fetchImpl:transport.fetchImpl})
 assert.equal(transport.calls.length,20);assert.equal(jobs.length,0)
 assert.deepEqual(readSourceObservationEvidence(jobs,'kreetitechnologies'),{source:'kreetitechnologies',recordKind:'mixed',observedRecordCount:3,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
})
for(const [name,index,change]of[
 ['corporate executable edit',0,s=>s.replace('G-CCRR36BDY3','G-UNREVIEWED')],
 ['native body event',2,s=>s.replace('<body>','<body onload="location.href=\'https://example.com\'">')],
 ['native hidden publisher',2,s=>s.replace('No Open Positions','<span hidden>No Open Positions</span>')],
 ['native vacancy',2,s=>s.replace('No Open Positions','Software Engineer - India')],
 ['native foreign script',2,s=>s.replace('</body>','<math><script>location.href="x"</script></math></body>')],
 ['native style',3,s=>s.replace('</head>','<style>.jobs{display:none}</style></head>')],
 ['native refresh',1,s=>s.replace('</head>','<meta http-equiv="refresh" content="0;url=https://example.com"></head>')],
 ['own JS changed',5,s=>s+'\nwindow.location="https://example.com"'],
 ['own CSS changed',6,s=>s+'\nbody{display:none}'],
 ['consent body changed',9,s=>s+'\n// unreviewed'],
])test('holds changed current context: '+name,async()=>{
 const transport=capturedTransport(p=>p.url===originals[index].url?edit(p,change):p)
 await assert.rejects(run({...opts,fetchImpl:transport.fetchImpl}),/requires review|unreviewed/)
 assert(transport.calls.length<=10)
})
test('closing changed publication cannot authorize cleanup',async()=>{
 const transport=capturedTransport((p,count)=>count===13?edit(p,s=>s.replace('No Open Positions','New role')):p)
 await assert.rejects(run({...opts,fetchImpl:transport.fetchImpl}),/requires review/);assert.equal(transport.calls.length,13)
})
test('unknown corporate rejection retains complete original before branch admission',async()=>{
 const transport=capturedTransport(p=>edit(p,s=>s+'\n'))
 const error=await run({...opts,fetchImpl:transport.fetchImpl}).then(()=>assert.fail('must reject'),e=>e)
 assert.match(error.message,/current corporate publisher document requires review/)
 assert.equal(error.currentPublicationOriginals.length,1);assert.equal(error.currentPublicationOriginals[0].bodyComplete,true)
})
test('current metadata-free callbacks are rejected after retaining first physical original',async()=>{
 const transport=capturedTransport();await assert.rejects(run({...opts,fetchImpl:transport.fetchImpl,fetchText:()=>assert.fail('legacy callback executed')}),/legacy callbacks are historical only/)
 assert.equal(transport.calls.length,1)
})
test('caller cap is exact and cannot publish incomplete zero',async()=>{
 const transport=capturedTransport();await assert.rejects(run({...opts,fetchImpl:transport.fetchImpl,maxRequests:3}),/excessive/);assert.equal(transport.calls.length,3)
})
for(const reason of [null,0,false,'opaque',Object.freeze({caller:true})])test('exact opaque caller abort survives options getter: '+String(reason),async()=>{
 const controller=new AbortController();let reads=0
 const options={signal:controller.signal,get fetchImpl(){controller.abort(reason);return()=>{reads++;assert.fail('read after abort')}}}
 await assert.rejects(run(options),error=>error===reason);assert.equal(reads,0)
})
for(const getter of ['sourceTimeoutMs','fetchImpl','now','fetchText'])test('entry clock includes synchronous '+getter+' getter work',async t=>{
 let clock=0,reads=0;t.mock.method(performance,'now',()=>clock)
 const options={...opts,sourceTimeoutMs:10,fetchImpl:()=>{reads++;assert.fail('expired read')}}
 Object.defineProperty(options,getter,{get(){clock=20;return getter==='sourceTimeoutMs'?10:getter==='now'?opts.now:getter==='fetchImpl'?()=>{reads++}:undefined}})
 await assert.rejects(run(options),error=>error.name==='TimeoutError');assert.equal(reads,0)
})
test('synchronous observation callback work expires before first physical read',async t=>{
 let clock=0,reads=0;t.mock.method(performance,'now',()=>clock)
 await assert.rejects(run({...opts,sourceTimeoutMs:10,now:()=>{clock=20;return opts.now()},fetchImpl:()=>{reads++}}),e=>e.name==='TimeoutError');assert.equal(reads,0)
})
for(const status of [401,403,429])test('known timely HTTP '+status+' never reads body and survives cleanup crossing deadline',async t=>{
 let clock=0,cancel=0,bodyReads=0,reads=0;t.mock.method(performance,'now',()=>clock)
 const headers=new Headers({'content-type':'text/html'}),response={status,url:originals[0].url,headers,body:{cancel(){cancel++;clock=200;return Promise.resolve()},getReader(){bodyReads++;assert.fail('denied body read')}}}
 const error=await run({...opts,sourceTimeoutMs:100,requestTimeoutMs:100,fetchImpl:async()=>{reads++;clock=5;return response}}).then(()=>assert.fail('denial admitted'),e=>e)
 assert.equal(error.httpStatus,status);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(reads,1);assert.equal(cancel,1);assert.equal(bodyReads,0)
})
for(const [sourceTimeoutMs,requestTimeoutMs]of[[100,100],[1000,10]])test('late denied headers obey elapsed source/request deadline '+sourceTimeoutMs+'/'+requestTimeoutMs,async t=>{
 let clock=0,cancel=0;t.mock.method(performance,'now',()=>clock)
 const response={status:403,url:originals[0].url,headers:new Headers({'content-type':'text/html'}),body:{cancel(){cancel++;return Promise.resolve()}}}
 await assert.rejects(run({...opts,sourceTimeoutMs,requestTimeoutMs,fetchImpl:async()=>{clock=150;return response}}),e=>e.name==='TimeoutError');assert.equal(cancel,1)
})
test('last-response natural source close checks exact caller reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({at:'source-close'}),transport=capturedTransport();let calls=0
 const jobsPromise=run({...opts,signal:controller.signal,fetchImpl:async(url,init)=>{calls++;if(calls===20)init.signal.addEventListener('abort',()=>controller.abort(reason),{once:true});return transport.fetchImpl(url,init)}})
 await assert.rejects(jobsPromise,e=>e===reason);assert.equal(calls,20)
})
test('source final synchronous work is checked after final body completion',async t=>{
 let clock=0,reads=0;t.mock.method(performance,'now',()=>clock)
 const transport=capturedTransport()
 await assert.rejects(run({...opts,sourceTimeoutMs:100,fetchImpl:async(url,init)=>{const response=await transport.fetchImpl(url,init);if(++reads===20){const reader=response.body.getReader.bind(response.body);response.body.getReader=()=>{const r=reader(),read=r.read.bind(r);r.read=async()=>{const item=await read();if(item.done)clock=150;return item};return r}}return response}}),e=>e.name==='TimeoutError')
 assert.equal(reads,20)
})
test('plain original transport response is preserved',()=>{const r=responseFor(originals[0]);assert.equal(r.url,originals[0].url);assert.equal(r.status,200)})
test('never-settling denied-body cleanup is bounded and owns a later rejection',async()=>{
 let rejectCancel,cancellations=0,reads=0,unhandled=0
 const listener=()=>{unhandled++};process.on('unhandledRejection',listener)
 try{
  const error=await run({...opts,sourceTimeoutMs:40,requestTimeoutMs:30,fetchImpl:async()=>{reads++;return {status:403,url:originals[0].url,headers:new Headers({'content-type':'text/html'}),body:{cancel(){cancellations++;return new Promise((_,reject)=>{rejectCancel=reject})},getReader(){assert.fail('denied entity read')}}}}}).then(()=>assert.fail('denial admitted'),e=>e)
  assert.equal(error.httpStatus,403);assert.equal(cancellations,1);assert.equal(reads,1)
  rejectCancel(Error('late rejected cleanup'));await new Promise(setImmediate);assert.equal(unhandled,0)
 }finally{process.removeListener('unhandledRejection',listener)}
})
test('pre-aborted caller starts no transport and observes its original opaque reason',async()=>{
 const controller=new AbortController();controller.abort(0);let reads=0
 await assert.rejects(run({signal:controller.signal,get fetchImpl(){reads++;return assert.fail('getter read after caller abort')}}),e=>e===0);assert.equal(reads,0)
})
