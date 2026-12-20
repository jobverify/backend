import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,CAREERS_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packets=['home','listing'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+name+'-20261220.json.gz',import.meta.url))))),urls=[CAREERS_URL,'https://www.cdn77.jobs/nabidky'],bodies=packets.map(packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8'))
const response=(packet,body=Buffer.from(packet.bodyBase64,'base64'))=>Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
const provider=()=>getScraperCatalog().find(row=>row.source==='cdn77')
for(const registered of [false,true])test((registered?'registered':'public')+' current homepage follows its literal listing and retains all16 observed foreign cards',async t=>{
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{requests.push(url);assert(urls.includes(url),'Undeclared acquisition '+url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response(packets[urls.indexOf(url)])})
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run())
 assert.deepEqual(requests,[...urls,...urls]);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observations=readSourceObservationEvidence(jobs,'cdn77')
 assert.equal(audit.rawRecords.length,16);assert(audit.rawRecords.every(row=>row.country==='Czechia'&&row.location.endsWith('Česko')));assert.equal(audit.snapshotMembershipStable,true);assert.equal(audit.browserActivationVerified,false)
 assert.equal(audit.originalDocuments.length,4);for(const [index,document] of audit.originalDocuments.entries())assert.equal(document.originalHTML,bodies[index%2])
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.pagesFetched,4);assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 assert.equal(observations.observedRecordCount,16);assert.equal(observations.observedVacancyCount,16);assert.equal(observations.companyIndiaTotal,null)
 const outcome=assessSoftFailureAcquisition(provider(),jobs).runnerOutcome;assert.equal(outcome.rawRecords,16);assert.equal(outcome.success,false);assert.equal(outcome.failureKind,'coverage_gap');assert.equal(outcome.eligibleJobs,0)
})
test('registered current identity rejection retains every received page and cannot start recovery',async t=>{
 for(const failAt of [0,1]){
  const controller=new AbortController(),requests=[],changed=bodies[failAt].replace(/<title>[^<]*<\/title>/,'<title>Changed identity</title>')
  t.mock.method(globalThis,'fetch',async url=>{requests.push(url);if(requests.length>failAt+1){controller.abort(0);throw 0};return response(packets[requests.length-1],requests.length-1===failAt?changed:bodies[0])})
  let error;try{await createCatalogScraper(provider()).run({signal:controller.signal})}catch(value){error=value}
  assert.deepEqual(requests,urls.slice(0,failAt+1));assert.match(error.message,/identity/i);assert.equal(error.nativeCollectionEvidence.originalDocuments.length,failAt+1);assert.equal(error.nativeCollectionEvidence.originalDocuments.at(-1).originalHTML,changed)
 }
})
test('denial is typed, terminal and unread',async t=>{
 let reads=0,cancels=0,calls=0
 const denied=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status:403,headers:{'content-type':'text/html'}}),'url',{value:urls[0]})
 denied.body.getReader=()=>{reads++;throw Error('Denied bytes must remain unread')}
 t.mock.method(globalThis,'fetch',async()=>{calls++;return denied})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})
test('opaque and falsy caller cancellation has priority before any read',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('No acquisition after cancellation')})
 for(const reason of [Object.freeze({cancelled:true}),null,0]){let thrown=false;try{await run({signal:AbortSignal.abort(reason)})}catch(error){thrown=true;assert.equal(error,reason)}assert.equal(thrown,true)}
})
test('caller cancellation after the homepage prevents listing acquisition',async t=>{
 const controller=new AbortController(),reason=Object.freeze({cancelled:true}),requests=[]
 t.mock.method(globalThis,'fetch',async url=>{requests.push(url);controller.abort(reason);return response(packets[0])})
 let thrown=false;try{await run({signal:controller.signal})}catch(error){thrown=true;assert.equal(error,reason)}assert.equal(thrown,true);assert.deepEqual(requests,[urls[0]])
})
const controlled=async()=>{const {readCurrentListing}=await import('./currentNative20261220.js');return readCurrentListing}
test('listing cards cannot borrow a hidden title or a neighboring card title',async()=>{
 const parse=await controlled()
 for(const html of [bodies[1].replace('<h3 class=','<h3 style="display:none" class='),bodies[1].replace(/<h3[^>]*>[\s\S]*?<\/h3>/,'')])assert.throws(()=>parse(html),/card|title|count/i)
})
test('count/card mismatch is held and current card country is not inferred from city',async()=>{
 const parse=await controlled()
 assert.throws(()=>parse(bodies[1].replace('>16</span>','>17</span>')),/count/i)
 const value=parse(bodies[1].replaceAll(', Česko',''));assert.equal(value.cards.length,16);assert(value.cards.every(card=>card.country===null))
})
test('changed closing membership retains both cohorts and refuses completeness',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async url=>{calls++;return response(packets[urls.indexOf(url)],calls===4?bodies[1].replaceAll('492754-security-engineer','999999-security-engineer'):bodies[urls.indexOf(url)])})
 await assert.rejects(run(),error=>{assert.match(error.message,/membership|closing/i);assert.equal(error.nativeCollectionEvidence.originalDocuments.length,4);assert.equal(error.nativeCollectionEvidence.snapshots.length,2);return true});assert.equal(calls,4)
})
test('missing literal homepage declaration stops before the listing',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(packets[0],bodies[0].replaceAll('href="/nabidky"','href="/unrelated"'))})
 await assert.rejects(run(),/declared|listing/i);assert.equal(calls,1)
})
test('source budget includes reading supported entry options',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(packets[0])})
 const options={sourceTimeoutMs:10,get fetchText(){const until=performance.now()+40;while(performance.now()<until){/* Spend the supported option-read budget. */}return undefined}}
 await assert.rejects(run(options),error=>error.name==='TimeoutError');assert.equal(calls,0)
})
