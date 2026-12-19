import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {run,createJoshTechnologyGroupScraper} from './script.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const originalFetch=globalThis.fetch
test.before(()=>{globalThis.fetch=()=>{throw Error('Uncaptured test network forbidden')}})
test.after(()=>{globalThis.fetch=originalFetch})
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-20261219.json.gz',import.meta.url)))),packets=new Map(fixture.packets.map(p=>[p.url,p]))
function transport(change){const calls=[],counts=new Map();return{calls,async fetchImpl(input,init){const url=String(input),p=structuredClone(packets.get(url));assert.ok(p,'Only actual declared URL may be fetched: '+url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined);const count=(counts.get(url)??0)+1;counts.set(url,count);calls.push(url);change?.(p,count,init);return Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.finalUrl},redirected:{value:false}})}}}
const options=io=>({fetchImpl:io.fetchImpl,requestIntervalMs:0,sourceTimeoutMs:150000})
test('Josh current registered metadata path retains two typed India native observations without inventing rendered authority',async()=>{
 const io=transport(),original=globalThis.fetch;globalThis.fetch=()=>{throw Error('Default must consume supplied metadata transport')};let jobs
 try{jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='joshtechnologygroup')).run(options(io))}finally{globalThis.fetch=original}
 assert.equal(jobs.length,0);assert.equal(io.calls.length,58)
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.fullNativeModelClosingEqual,true);assert.equal(audit.observedRecordCount,2);assert.equal(audit.originalModels.opening.originals.length,29);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.deepEqual(audit.nativeRecords.map(r=>r.jobId),['U963sm','-VqtE2']);assert.equal(audit.nativeExplicitIndiaRecords,2);assert.equal(audit.heldRecords.length,2);assert.ok(audit.nativeRecords.every(r=>r.nativeCountryQualified&&r.nativeModelReviewed&&!r.sourceDetailComplete&&r.sourceCountryInferredFromCity===false))
 assert.match(audit.nativeRecords[0].nativeCriteriaText,/Total Backpapers/);assert.match(audit.nativeRecords[0].nativeCriteriaText,/Probation period is of 3 months/);assert.match(audit.nativeRecords[1].nativeCriteriaText,/M\.C\.A\./);assert.match(audit.nativeRecords[0].authoredCanonical,/www\.joshtechnologygroup/);assert.match(audit.nativeRecords[0].corporateURL,/https:\/\/joshtechnologygroup/)
})
test('Josh current rejects mixed body-only and metadata transports before any read',async()=>{
 let calls=0;await assert.rejects(run({fetchText:async()=>{calls++;return''},fetchImpl:async()=>{calls++;throw Error('mixed must not fetch')}}));assert.equal(calls,0)
})
test('Josh source cap zero makes no acquisition and does not certify company zero',async()=>{
 const io=transport(),jobs=await createJoshTechnologyGroupScraper({maxJobs:0}).run(options(io));assert.equal(io.calls.length,0);assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
export {transport,options}
const firstNative='https://api.pod.ai/v4/api/company/lateral-registrations/landing-page-details/37bcee124e/',secondID='-VqtE2'
for(const [label,mutate]of[
 ['unread image',m=>{m.positions[0].job.description+='<p><img src="https://other.example/criteria.png" alt="Mandatory requirements"></p>'}],
 ['CSS background media',m=>{m.positions[0].job.description+='<p style="background-image:url(https://other.example/criteria.png)">Additional mandatory criteria</p>'}],
 ['dotted foreign country',m=>{m.positions[0].job.locations[0].city.name='Gurugram, U.S.A.'}],
 ['fullwidth foreign country',m=>{m.positions[0].job.locations[0].city.name='Gurugram (ＵＳＡ)'}],
 ['typed country conflict',m=>{m.positions[0].job.locations[0].country.name='Japan'}],
 ['extra eligibility clause',m=>{m.eligibility_criteria+='Applicants may work globally.'}],
 ['closed role',m=>{m.registration_information.is_registrations_open=false}],
 ['unknown native field',m=>{m.additional_mandatory_conditions='Read the supplied media.'}],
])test('Josh holds affected whole native '+label+' while preserving healthy sibling and both originals',async()=>{
 const io=transport(p=>{if(p.url===firstNative){const m=JSON.parse(Buffer.from(p.bodyBase64,'base64'));mutate(m);p.bodyBase64=Buffer.from(JSON.stringify(m)).toString('base64')}}),jobs=await run(options(io)),a=jobs.nativeCollectionEvidence,changed=a.nativeRecords.find(r=>r.jobId==='U963sm'),healthy=a.nativeRecords.find(r=>r.jobId===secondID)
 assert.equal(jobs.length,0);assert.equal(changed.nativeModelReviewed,false);assert.equal(changed.nativeCountryQualified,false);assert.equal(changed.sourceDetailComplete,false);assert.equal(healthy.nativeModelReviewed,true);assert.equal(healthy.nativeCountryQualified,true);assert.equal(a.originalModels.opening.originals.length,29);assert.equal(a.originalModels.closing.originals.length,29);assert.notDeepEqual(changed.originalOpening,JSON.parse(Buffer.from(packets.get(firstNative).bodyBase64,'base64')));assert.deepEqual(changed.originalOpening,changed.originalClosing);assert.equal(a.sourceScopeComplete,false);assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
test('Josh closing native detail drift withholds contradictory current model and preserves original models',async()=>{
 const io=transport((p,n)=>{if(p.url===firstNative&&n===2){const m=JSON.parse(Buffer.from(p.bodyBase64,'base64'));m.positions[0].job.title='Changed title';p.bodyBase64=Buffer.from(JSON.stringify(m)).toString('base64')}}),jobs=await run(options(io)),a=jobs.nativeCollectionEvidence
 assert.equal(a.fullNativeModelClosingEqual,false);assert.equal(a.nativeRecords[0].nativeModelReviewed,false);assert.equal(a.nativeRecords[1].nativeModelReviewed,true);assert.notDeepEqual(a.nativeRecords[0].originalOpening,a.nativeRecords[0].originalClosing)
})
for(const [label,payload]of[
 ['body event','<body onload="unknownActiveProgram()">'],
 ['hidden image event','<body><img hidden src="x" onerror="unknownActiveProgram()">'],
 ['declarative shadow context','<body><template shadowrootmode="open"><img src="x" onerror="unknownActiveProgram()"></template>'],
 ['valid CSP context','<meta http-equiv="Content-Security-Policy" content="script-src none"></head>','</head>'],
])test('Josh unknown '+label+' holds before native API acquisition',async()=>{
 const io=transport(p=>{if(p.url==='https://joshtechnologygroup.com/')p.bodyBase64=Buffer.from(Buffer.from(p.bodyBase64,'base64').toString().replace(label==='valid CSP context'?'</head>':'<body>',payload)).toString('base64')})
 await assert.rejects(run(options(io)));assert.ok(!io.calls.some(u=>u.startsWith('https://api.pod.ai/')))
})
test('Josh unknown published global hiding CSS cannot qualify application authority',async()=>{
 const io=transport(p=>{if(p.url.endsWith('.css'))p.bodyBase64=Buffer.from(Buffer.from(p.bodyBase64,'base64').toString()+' a[href*="candidate-registrations"]{display:none!important}').toString('base64')})
 await assert.rejects(run(options(io)));assert.ok(!io.calls.some(u=>u.startsWith('https://api.pod.ai/')))
})
for(const cap of[-1,NaN,1.5,'1',Infinity])test('Josh rejects invalid cap '+String(cap)+' without any request',async()=>{const io=transport();await assert.rejects(createJoshTechnologyGroupScraper({maxJobs:cap}).run(options(io)));assert.equal(io.calls.length,0)})
for(const status of[401,403,429])test('Josh stops denied native '+status+' before body access or another request',async()=>{
 let reads=0,bodyReads=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{reads++;return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyReads++;throw Error('No denied body')},cancel(){return Promise.resolve()}}}}}),e=>e.status===status);assert.equal(reads,1);assert.equal(bodyReads,0)
})
test('Josh requests corporate HTML explicitly instead of negotiating the retained JSON redirect carrier',async()=>{
 const io=transport((p,n,init)=>{if(p.url==='https://www.joshtechnologygroup.com/'&&init.headers.Accept!=='text/html'){p.headers['content-type']='application/json';p.bodyBase64=Buffer.from('{"redirect": "https://joshtechnologygroup.com/", "status": "308"}\n').toString('base64')}}),jobs=await run(options(io));assert.equal(io.calls.length,58);assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,2)
})
