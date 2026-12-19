import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Uncaptured test network forbidden')}
const {run,createInnovalDigitalSolutionsScraper}=await import('./script.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const saved=(p,body=Buffer.from(p.bodyBase64,'base64'))=>Object.defineProperty(new Response(body,{status:200,headers:p.headers}),'url',{value:p.finalUrl})
test('Innoval current imported portal declaration retains unknown inventory with all original evidence',async()=>{
 let calls=0
 const jobs=await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const p=fixture.originals[calls++%19];assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return saved(p)}})
 assert.equal(calls,38);assert.equal(jobs.length,0);const audit=jobs.nativeCollectionEvidence;assert.equal(audit.observedRecordCount,0);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.wholeBrowserProgrammeDependencyQualified,false)
 for(const phase of['opening','closing']){assert.equal(audit[phase].originals.length,19);for(const[i,p]of fixture.originals.entries())assert.equal(audit[phase].originals[i].body,Buffer.from(p.bodyBase64,'base64').toString())}
 const evidence=readInventoryEvidence(jobs);assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null);assert.equal(evidence.lifecycleCleanupAllowed,false);assert.equal(audit.fullNativeModelClosingEqual,true)
})
test('Innoval rejects mixed strict and legacy transports before either callback runs',async()=>{
 let calls=0;const callback=async()=>{calls++;throw Error('Callbacks must remain unused')}
 await assert.rejects(createInnovalDigitalSolutionsScraper().run({fetchImpl:callback,fetchPage:callback}),error=>error instanceof TypeError&&/mix/i.test(error.message));assert.equal(calls,0)
})
test('Innoval honors an already aborted opaque caller before any public read',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'innoval-pre-abort'});caller.abort(reason);let calls=0
 await assert.rejects(run({signal:caller.signal,fetchImpl:async()=>{calls++;throw Error('No read expected')}}),error=>error===reason);assert.equal(calls,0)
})
for(const [name,index,mutate]of[
 ['corporate employer',0,body=>body.replace('Innoval Digital Solutions','Another Employer')],
 ['declared stylesheet',1,body=>body+'\n.job-openings{display:none}'],
 ['complete client programme',4,body=>body+'\n/* changed programme */'],
 ['native card membership',18,body=>body.replace('id="job-openings"','id="other-container"')],
 ['closing native document',37,body=>body+'\n<!-- changed closing context -->'],
])test('Innoval rejects changed '+name+' with its full rejected original retained',async()=>{
 let calls=0,changed
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{const current=calls++,p=fixture.originals[current%19];assert.equal(url,p.url);const body=Buffer.from(p.bodyBase64,'base64').toString();if(current===index)changed=mutate(body);return saved(p,current===index?changed:body)}}),error=>{
  assert.match(error.message,/whole current declared/);const phase=index<19?'opening':'closing';assert.equal(error.nativeCollectionEvidence[phase].originals.at(-1).body,changed);assert.equal(error.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false);return true
 });assert.equal(calls,index+1)
})
for(const status of[401,403,429])test('Innoval preserves genuine HTTP '+status+' and never consumes its denied entity',async()=>{
 let calls=0,reads=0,cancels=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){reads++;throw Error('Denied entity must remain unread')},cancel(){cancels++;return Promise.resolve()}}}}}),error=>error.httpStatus===status&&error.failureKind==='blocked_or_access_denied');assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})
for(const legacy of['fetchPage','fetchText','fetchJson','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText','probeUrl'])test('Innoval rejects mixed '+legacy+' before any transport',async()=>{
 let calls=0;const callback=()=>{calls++;throw Error('No callbacks expected')};await assert.rejects(run({fetchImpl:callback,[legacy]:callback}),error=>error instanceof TypeError&&/mix/.test(error.message));assert.equal(calls,0)
})
for(const strict of[false,0,'callback',{}])test('Innoval rejects invalid non-null strict transport '+JSON.stringify(strict),async()=>{
 await assert.rejects(run({fetchImpl:strict}),error=>error instanceof TypeError&&/must be a function/.test(error.message))
})
test('Innoval advertises the declared resource MIME type on every physical GET',async()=>{
 let calls=0;await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const p=fixture.originals[calls++%19];assert.equal(url,p.url);const type=p.headers['content-type'];assert.equal(init.headers.Accept,/text\/html/.test(type)?'text/html':/text\/css/.test(type)?'text/css':'application/javascript,text/javascript');return saved(p)}});assert.equal(calls,38)
})
test('Innoval does not follow an unprofiled redirect or send a second request',async()=>{
 let calls=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return Object.defineProperty(new Response(null,{status:301,headers:{location:'https://other.example/careers','content-type':'text/html'}}),'url',{value:url})}}));assert.equal(calls,1)
})
test('Innoval requires actual original JavaScript MIME metadata',async()=>{
 let calls=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{const index=calls++,p=fixture.originals[index];assert.equal(url,p.url);return saved(index===4?{...p,headers:{...p.headers,'content-type':'text/plain'}}:p)}}),/MIME changed/);assert.equal(calls,5)
})
