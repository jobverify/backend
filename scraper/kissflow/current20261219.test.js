import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Uncaptured Kissflow test network forbidden')}
const {run,createKissflowScraper}=await import('./script.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const saved=(packet,body=Buffer.from(packet.bodyBase64,'base64'))=>Object.defineProperty(new Response(body,{status:200,headers:packet.headers}),'url',{value:packet.finalUrl})
test('Kissflow current native acquisition retains two unqualified roles without inferring country',async()=>{
 let calls=0
 const jobs=await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const packet=fixture.originals[calls++%3];assert.equal(url,packet.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return saved(packet)}})
 assert.equal(calls,6);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.observedRecordCount,2);assert.equal(audit.observedVacancyCount,2);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.wholeBrowserProgrammeDependencyQualified,false)
 assert.deepEqual(audit.heldRecords.map(record=>record.title),['Solution Advisor','Client Director'])
 for(const record of audit.heldRecords){assert.equal(record.country,null);assert.equal(record.sourceCountryInferredFromCity,false);assert.equal(record.sourceDetailComplete,false);assert.ok(record.criteriaContext.raw.includes('Key Responsibilities'))}
 assert.ok(audit.heldRecords[1].criteriaContext.raw.includes('Required Experience'))
 for(const phase of['opening','closing']){assert.equal(audit[phase].originals.length,3);for(const[index,packet]of fixture.originals.entries())assert.equal(audit[phase].originals[index].body,Buffer.from(packet.bodyBase64,'base64').toString())}
 const evidence=readInventoryEvidence(jobs);assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null);assert.equal(evidence.lifecycleCleanupAllowed,false);assert.equal(audit.fullNativeModelClosingEqual,true)
})
test('Kissflow rejects mixed strict and historical transports before any callback runs',async()=>{
 let calls=0;const callback=async()=>{calls++;throw Error('Callbacks must stay unused')}
 await assert.rejects(createKissflowScraper().run({fetchImpl:callback,fetchText:callback}),error=>error instanceof TypeError&&/mix/i.test(error.message));assert.equal(calls,0)
})
test('Kissflow preserves an already aborted opaque caller before any read',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'kissflow-pre-abort'});caller.abort(reason);let calls=0
 await assert.rejects(run({signal:caller.signal,fetchImpl:async()=>{calls++;throw Error('No read expected')}}),error=>error===reason);assert.equal(calls,0)
})
for(const[name,index,mutate]of[
 ['corporate employer',0,body=>body.replace('Careers - Kissflow','Careers - Another Company')],
 ['hidden listing context',0,body=>body.replace('class="job_list_box row"','class="job_list_box row" hidden')],
 ['role country',1,body=>body.replace('Delhi&amp;Mumbai','Delhi&amp;Mumbai, India')],
 ['complete required experience section',2,body=>body.replace('Required Experience','Unreviewed Experience')],
 ['inline programme',0,body=>body.replace('</body>','<script>document.body.hidden=true</script></body>')],
 ['declared external stylesheet',0,body=>body.replace('template_main-v2.min.css','template_changed.min.css')],
 ['closing role',5,body=>body+'\n<!-- changed closing original -->'],
])test('Kissflow holds changed '+name+' and retains its complete rejected original',async()=>{
 let calls=0,changed
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{const current=calls++,packet=fixture.originals[current%3];assert.equal(url,packet.url);const body=Buffer.from(packet.bodyBase64,'base64').toString();if(current===index){changed=mutate(body);assert.notEqual(changed,body)}return saved(packet,current===index?changed:body)}}),error=>{
  assert.match(error.message,/whole current native document|publisher telemetry/);const phase=index<3?'opening':'closing';assert.equal(error.nativeCollectionEvidence[phase].originals.at(-1).body,changed);assert.equal(error.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false);return true
 });assert.equal(calls,index+1)
})
for(const status of[401,403,429])test('Kissflow keeps physical HTTP '+status+' without consuming the denied body',async()=>{
 let calls=0,reads=0,cancels=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){reads++;throw Error('Denied body stays unread')},cancel(){cancels++;return Promise.resolve()}}}}}),error=>error.httpStatus===status&&error.failureKind==='blocked_or_access_denied');assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})
for(const key of['fetchPage','fetchText','fetchJson','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText','probeUrl'])test('Kissflow rejects mixed '+key+' before either transport',async()=>{
 let calls=0;const callback=()=>{calls++;throw Error('No callback expected')}
 await assert.rejects(run({fetchImpl:callback,[key]:callback}),error=>error instanceof TypeError&&/mix/.test(error.message));assert.equal(calls,0)
})
for(const strict of[false,0,'callback',{}])test('Kissflow rejects invalid strict transport '+JSON.stringify(strict),async()=>{
 await assert.rejects(run({fetchImpl:strict}),error=>error instanceof TypeError&&/must be a function/.test(error.message))
})
for(const value of[false,0,'callback'])for(const reason of[false,0,Object.freeze({owner:'kissflow-option-caller'})])test('Kissflow caller identity beats invalid legacy getter '+String(value)+' / '+String(reason),async()=>{
 const caller=new AbortController();let calls=0,signalReads=0,legacyReads=0,strictReads=0
 const options={get signal(){signalReads++;return caller.signal},get fetchText(){legacyReads++;caller.abort(reason);return value},get fetchImpl(){strictReads++;return()=>{calls++;throw Error('No transport expected')}}}
 await assert.rejects(run(options),error=>error===reason);assert.equal(calls,0);assert.equal(signalReads,1);assert.equal(legacyReads,1);assert.equal(strictReads,1)
})
for(const value of[false,0,'callback'])test('Kissflow validates non-function explicit legacy value '+String(value),async()=>{
 await assert.rejects(run({fetchText:value}),error=>error instanceof TypeError&&/explicit legacy/.test(error.message))
})
test('Kissflow never follows an unprofiled redirect',async()=>{
 let calls=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return Object.defineProperty(new Response(null,{status:301,headers:{location:'https://other.example/careers','content-type':'text/html'}}),'url',{value:url})}}));assert.equal(calls,1)
})
test('Kissflow requires genuine original HTML response metadata',async()=>{
 let calls=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;const packet=fixture.originals[0];assert.equal(url,packet.url);return saved({...packet,headers:{...packet.headers,'content-type':'text/plain'}})}}),/MIME changed/);assert.equal(calls,1)
})
test('Kissflow sends typed HTML Accept and no credential-bearing request headers',async()=>{
 let calls=0
 await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const packet=fixture.originals[calls++%3];assert.equal(url,packet.url);assert.equal(init.headers.Accept,'text/html');assert.equal(new Headers(init.headers).has('authorization'),false);assert.equal(new Headers(init.headers).has('cookie'),false);return saved(packet)}});assert.equal(calls,6)
})
test('Kissflow default dispatch acquires current originals using the same held scope',async()=>{
 const previous=globalThis.fetch;let calls=0
 globalThis.fetch=async url=>{const packet=fixture.originals[calls++%3];assert.equal(url,packet.url);return saved(packet)}
 try{const jobs=await run({requestIntervalMs:500});assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,2);assert.equal(calls,6)}finally{globalThis.fetch=previous}
})
