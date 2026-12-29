import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,HOMEPAGE_URL,LIFE_AT_ONIDA_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const sha=b=>createHash('sha256').update(b).digest('hex'),body=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8')
const archivedCapture = new URL('./test-data/current-publisher-20261129.json.gz', import.meta.url)
const titles = {
 [HOMEPAGE_URL]: 'Onida - TVs, ACs &amp; Home Appliances | India Ka Onida',
 [LIFE_AT_ONIDA_URL]: 'Life at Onida | Culture, Careers &amp; Employee Experiences',
}
const fixturePage = (url, content = '') => `
 <!doctype html><html><head><title>${titles[url]}</title>
 <link rel="canonical" href="${url}">
 <meta property="og:site_name" content="Onida"><meta property="og:url" content="${url}">
 <meta property="og:title" content="${titles[url]}"></head>
 <body><a href="https://onida.com/life-at-onida">Life @ Onida</a>${content}</body></html>
`
const historicalMarkup = '<h1>life@onida</h1><a class="common_cta" href="#">Discover Current Openings Now</a>'
const packets = fs.existsSync(archivedCapture) ? JSON.parse(gunzipSync(fs.readFileSync(archivedCapture))).packets
 : [HOMEPAGE_URL, LIFE_AT_ONIDA_URL].map(url => {
  const html = Buffer.from(fixturePage(url, url === LIFE_AT_ONIDA_URL ? historicalMarkup : ''))
  return { url, finalUrl: url, status: 200, bodyComplete: true, bodyBase64: html.toString('base64'), bodySHA256: sha(html) }
 })
for(const p of packets){assert.equal(p.bodyComplete,true);assert.equal(sha(Buffer.from(p.bodyBase64,'base64')),p.bodySHA256)}
const lifeLabel='Discover Current Openings Now'
function mutateActive(html,predicate,change){const doc=readNativeDocument(html,{sourceRanges:true}),nodes=doc.nodes(predicate);assert.ok(nodes.length,'mutation must affect genuine active nodes');for(const n of nodes.sort((a,b)=>b.sourceStart-a.sourceStart))html=html.slice(0,n.sourceStart)+change(html.slice(n.sourceStart,n.sourceEnd),n)+html.slice(n.sourceEnd);return html}
function cta(html,change){const doc=readNativeDocument(html);return mutateActive(html,n=>n.tag==='a'&&doc.text(n)===lifeLabel,change)}
function harness(changes={}){const calls=[];return{calls,async run(options={}){const previous=globalThis.fetch,serve=async(url,init={})=>{calls.push(String(url));const p=packets.find(p=>p.url===String(url));if(!p)throw Object.assign(Error('UNOBSERVED_ROUTE '+url),{abortRetries:true});assert.equal(init.method||'GET','GET');const change=changes[url]||{},html=change.html??body(p),r=new Response(html,{status:change.status??p.status,headers:{'content-type':'text/html',...change.headers}});Object.defineProperty(r,'url',{value:change.finalUrl??p.finalUrl});return r};globalThis.fetch=serve;try{return await run({requestIntervalMs:0,fetchImpl:(...args)=>serve(...args),...options})}finally{globalThis.fetch=previous}}}}
test('legacy CTA markup still yields partial discovery after exactly two declared GETs',async()=>{
 const h=harness();let audit;const jobs=await h.run({onAudit:a=>{audit=a}});assert.deepEqual(h.calls,[HOMEPAGE_URL,LIFE_AT_ONIDA_URL]);assert.equal(jobs.length,0);const e=readInventoryEvidence(jobs),s=readSourceObservationEvidence(jobs,'onida');assert.equal(e.status,'discovery-only');assert.equal(e.firstParty,true);assert.equal(e.listingComplete,false);assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(s.recordKind,'hiring-signals');assert.equal(s.observedRecordCount,1);assert.equal(s.observedVacancyCount,0);assert.equal(s.companyIndiaTotal,null);assert.equal(s.companyGlobalTotal,null);assert.equal(audit.sourceNativeRaw[0].label,lifeLabel);assert.equal(audit.sourceNativeRaw[0].declaredTarget,'#');assert.equal(audit.externalProgrammesReviewed,false);assert.equal(audit.qualifiedIndiaJobs,0);assert.equal(audit.applicationURLRead,false)
})

const currentMarkup = `<h1>life@onida</h1>
 <div id="lao-bc"><a href="#"><span>Careers</span></a></div>
 <div id="lao-cta"><a class="elementor-button elementor-button-link elementor-size-sm" href="#">
 <span>${lifeLabel}</span></a></div>`

test('the current Onida widgets preserve the active same-page invitation', async () => {
 const h = harness({ [LIFE_AT_ONIDA_URL]: { html: fixturePage(LIFE_AT_ONIDA_URL, currentMarkup) } })
 const jobs = await h.run()
 assert.deepEqual(h.calls, [HOMEPAGE_URL, LIFE_AT_ONIDA_URL])
 assert.equal(jobs.length, 0)
 assert.equal(readInventoryEvidence(jobs).status, 'discovery-only')
 assert.equal(jobs.nativeCollectionEvidence.sourceNativeRaw[0].declaredTarget, '#')
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})

test('a moved or scripted anchor cannot inherit the reviewed Onida widget contract', async () => {
 const changedMarkup = [
  currentMarkup.replace('id="lao-cta"', 'id="other-widget"'),
  currentMarkup.replace('id="lao-bc"', 'id="other-widget"'),
  currentMarkup.replace('elementor-size-sm"', 'elementor-size-sm" data-url="/current-openings/"'),
 ]
 for (const markup of changedMarkup) {
  const h = harness({ [LIFE_AT_ONIDA_URL]: { html: fixturePage(LIFE_AT_ONIDA_URL, markup) } })
  await assert.rejects(h.run(), { failureKind: 'coverage_gap', abortRetries: true })
  assert.deepEqual(h.calls, [HOMEPAGE_URL, LIFE_AT_ONIDA_URL])
 }
})
test('hidden legacy menu placeholders cannot replace the real active employer handoff',async()=>{
 const original=body(packets.find(p=>p.url===HOMEPAGE_URL)),html=mutateActive(original,n=>n.tag==='a'&&n.attrs.href==='https://onida.com/life-at-onida',raw=>'<template>'+raw+'</template>'),h=harness({[HOMEPAGE_URL]:{html}});await assert.rejects(h.run(),/Onida current publisher/);assert.deepEqual(h.calls,[HOMEPAGE_URL])
})
test('inert title or canonical metadata cannot establish publisher identity',async()=>{
 const original=body(packets.find(p=>p.url===HOMEPAGE_URL))
 for(const predicate of [n=>n.tag==='title',n=>n.tag==='link'&&n.attrs.rel==='canonical']){const html=mutateActive(original,predicate,raw=>'<template>'+raw+'</template>'),h=harness({[HOMEPAGE_URL]:{html}});await assert.rejects(h.run(),/Onida current publisher/);assert.deepEqual(h.calls,[HOMEPAGE_URL])}
})
test('wrong-company title, canonical, base and refresh metadata fail before a second request',async()=>{
 const original=body(packets.find(p=>p.url===HOMEPAGE_URL)),variants=[mutateActive(original,n=>n.tag==='title',()=>'<title>Different Company</title>'),mutateActive(original,n=>n.tag==='link'&&n.attrs.rel==='canonical',()=>'<link rel="canonical" href="https://other.example/">'),original.replace(/<\/head>/i,'<base href="https://other.example/"></head>'),original.replace(/<\/head>/i,'<meta http-equiv="refresh" content="0;url=https://other.example/"></head>')]
 for(const html of variants){const h=harness({[HOMEPAGE_URL]:{html}});await assert.rejects(h.run(),/Onida current publisher/);assert.deepEqual(h.calls,[HOMEPAGE_URL])}
})
test('removing or hiding the genuine main CTA leaves no current vacancy or empty-inventory authority',async()=>{
 const original=body(packets.find(p=>p.url===LIFE_AT_ONIDA_URL))
 for(const change of [()=>'',raw=>'<template>'+raw+'</template>']){const h=harness({[LIFE_AT_ONIDA_URL]:{html:cta(original,change)}});await assert.rejects(h.run(),/Onida current publisher/);assert.deepEqual(h.calls,[HOMEPAGE_URL,LIFE_AT_ONIDA_URL])}
})
test('real, decorated, credential-bearing and scripted CTA targets require a fresh declared contract',async()=>{
 const original=body(packets.find(p=>p.url===LIFE_AT_ONIDA_URL))
 for(const target of ['/current-openings/','https://onida.com/careers/','#roles','?location=India#','https://user:pass@onida.com/current-openings/','javascript:window.open("https://other.example/jobs")']){const h=harness({[LIFE_AT_ONIDA_URL]:{html:cta(original,raw=>raw.replace('href="#"',`href='${target}'`))}});await assert.rejects(h.run(),/Onida current publisher/);assert.deepEqual(h.calls,[HOMEPAGE_URL,LIFE_AT_ONIDA_URL])}
})
test('a second active CTA or an event handler cannot silently change partial discovery',async()=>{
 const original=body(packets.find(p=>p.url===LIFE_AT_ONIDA_URL))
 for(const change of [raw=>raw+raw,raw=>raw.replace('<a ','<a onclick="window.open(\'/current-openings/\')" ')]){const h=harness({[LIFE_AT_ONIDA_URL]:{html:cta(original,change)}});await assert.rejects(h.run(),/Onida current publisher/);assert.deepEqual(h.calls,[HOMEPAGE_URL,LIFE_AT_ONIDA_URL])}
})
test('new active JobPosting metadata or a native board anchor cannot be presented as no observed vacancies',async()=>{
 const original=body(packets.find(p=>p.url===LIFE_AT_ONIDA_URL))
 for(const inserted of ['<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer"}</script>','<a href="https://jobs.example/roles">Current openings</a>']){const html=original.replace(/<\/body>/i,inserted+'</body>'),h=harness({[LIFE_AT_ONIDA_URL]:{html}});await assert.rejects(h.run(),/Onida current publisher/);assert.deepEqual(h.calls,[HOMEPAGE_URL,LIFE_AT_ONIDA_URL])}
})
test('successful current transport still requires the exact final URL and HTML MIME',async()=>{
 for(const [change,expected]of [[{finalUrl:'https://other.example/'},/unexpected final URL/],[{headers:{'content-type':'application/json'}},/unexpected response MIME/]]){const h=harness({[HOMEPAGE_URL]:change});await assert.rejects(h.run(),expected);assert.deepEqual(h.calls,[HOMEPAGE_URL])}
})
test('a denial retains original status and stops before employer discovery continues',async()=>{
 const h=harness({[HOMEPAGE_URL]:{status:403}});await assert.rejects(h.run(),error=>{assert.equal(error.status,403);assert.equal(error.httpStatus,403);assert.equal(error.abortRetries,true);return true});assert.deepEqual(h.calls,[HOMEPAGE_URL])
})
test('observer sync throw and async rejection cannot replace simultaneous caller cancellation',async()=>{
 for(const asynchronous of [false,true]){const h=harness(),caller=new AbortController(),reason=Object.freeze({caller:'Onida audit cancellation',asynchronous}),observer=Object.freeze({observer:'failure'});await assert.rejects(h.run({signal:caller.signal,onAudit:()=>{caller.abort(reason);if(asynchronous)return Promise.reject(observer);throw observer}}),error=>error===reason);assert.deepEqual(h.calls,[HOMEPAGE_URL,LIFE_AT_ONIDA_URL])}
})
test('observer failures without cancellation retain exact identity, and observer mutation cannot alter retained evidence',async()=>{
 for(const asynchronous of [false,true]){const observer=Object.freeze({observer:'Onida audit failure',asynchronous});await assert.rejects(harness().run({onAudit:()=>{if(asynchronous)return Promise.reject(observer);throw observer}}),error=>error===observer)}
 const jobs=await harness().run({onAudit:a=>{a.sourceNativeRaw[0].declaredTarget='https://other.example';a.lifecycleCleanupAllowed=true}});assert.equal(jobs.nativeCollectionEvidence.sourceNativeRaw[0].declaredTarget,'#');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('an already-cancelled caller keeps its opaque reason without any public read',async()=>{
 const h=harness(),caller=new AbortController(),reason=Object.freeze({caller:'stop before Onida reads'});caller.abort(reason);await assert.rejects(h.run({signal:caller.signal}),error=>error===reason);assert.equal(h.calls.length,0)
})
