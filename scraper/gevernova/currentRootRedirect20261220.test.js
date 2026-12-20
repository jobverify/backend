import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {createParadoxPublicScraper,readParadoxPreload} from '../../scraper-support/shared/paradoxPublicInventory.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/native-root-redirect-20261220.json.gz',import.meta.url))))
const origin='https://careers.gevernova.com',index=origin+'/jobs',last=fixture.packets.at(-1),sha=b=>createHash('sha256').update(b).digest('hex'),now=new Date(fixture.sourceClocks[0].epoch)
const text=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const rewrite=(html,change)=>{const state=readParadoxPreload(html);change(state.jobSearch);return html.replace(/window\.__PRELOAD_STATE__\s*=\s*[\s\S]*?;\s*window\.__BUILD__/,`window.__PRELOAD_STATE__ = ${JSON.stringify(state)}; window.__BUILD__`)}
function transport({status=302,location='/',wrongURL=false,firstRedirect=false,detailRedirect=false,changeClosing=false,allHeld=false}={}){
 const calls=[],counts=new Map();let cancels=0,bodyReads=0,terminalSeen=false
 return{calls,get cancels(){return cancels},get bodyReads(){return bodyReads},fetch:async(url,init)=>{
  assert.equal(init.redirect,'manual');calls.push(url);const count=(counts.get(url)??0)+1;counts.set(url,count)
  const terminal=url===last.url||firstRedirect&&url===index||detailRedirect&&url.includes('/job/')
  if(terminal){terminalSeen=true;const stream=new ReadableStream({pull(){bodyReads++},cancel(){cancels++}},{highWaterMark:0});return Object.defineProperty(new Response(stream,{status,headers:{...last.headers,location}}),'url',{value:wrongURL?origin+'/other':url})}
  const found=fixture.packets.filter(packet=>packet.url===url);assert(found.length,'Uncaptured URL '+url)
  // The original interrupted run has no closing pages. Reusing an opening body
  // here is an explicit synthetic control, not an additional genuine capture.
  const packet=found[Math.min(count-1,found.length-1)];let html=text(packet)
  if(allHeld&&/^\/jobs(?:\/page\/\d+)?$/.test(new URL(url).pathname))html=rewrite(html,search=>{for(const row of search.jobs)row.isInternal='true'})
  if(changeClosing&&terminalSeen&&url===index)html=rewrite(html,search=>{search.jobs[0].title+=' changed'})
  return Object.defineProperty(new Response(html,{status:200,headers:packet.headers}),'url',{value:url})
 }}
}
async function collect(t,io,options={}){t.mock.method(globalThis,'fetch',io.fetch);return run({now,...options})}
test('initial genuine capture preserves 25 bodies and the unread declared page-ten redirect',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,26);assert.equal(last.status,302);assert.equal(last.headers.location,'/');assert.equal(last.bodyNotRead,true);assert.equal(last.bodyBase64,undefined)
 for(const packet of fixture.packets.slice(0,-1)){const bytes=Buffer.from(packet.bodyBase64,'base64');assert.equal(sha(bytes),packet.sha256);assert.equal(bytes.length,packet.bytes)}
 assert.equal(fixture.packets.filter(p=>p.nativeListing).length,9);assert(fixture.packets[0].declaredAllowedURLs.includes(last.url))
})
test('source opt-in preserves twice-read India details only after all nine synthetic closing controls reconcile',async t=>{
 const io=transport(),jobs=await collect(t,io)
 assert.equal(jobs.length,8);assert.equal(io.calls.length,35);assert(jobs.every(job=>job.source==='gevernova'&&job.country==='India'&&job.sourceDetailComplete&&job.jobDescription.length>1000&&!job.sourceScopeComplete&&!job.lifecycleCleanupAllowed))
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.observedRecordCount,90);assert.equal(audit.selectedListingPages.length,9);assert.equal(audit.paginationStop.requestedUrl,last.url);assert.equal(audit.paginationStop.reportedTotal,2108)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.selectedPaginationComplete,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(io.calls.includes(origin+'/'),false);assert.equal(io.bodyReads,0);assert.equal(io.cancels,1)
 for(const page of audit.selectedListingPages)assert.deepEqual(page.opening.jobs,page.closing.jobs)
})
for(const[label,options]of [['denial',{status:403}],['server error',{status:503}],['other redirect status',{status:307}],['login redirect',{location:'/login'}],['foreign redirect',{location:'https://example.org/'}],['changed response identity',{wrongURL:true}],['first-page redirect',{firstRedirect:true}],['detail redirect',{detailRedirect:true}]])test(label+' does not retain a prefix or follow a redirect',async t=>{
 const io=transport(options);await assert.rejects(collect(t,io),/Paradox public response HTTP/);assert.equal(io.calls.includes(origin+'/'),false);assert.equal(io.calls.includes('https://example.org/'),false);assert.equal(io.bodyReads,0)
})
test('changed closing listing remains fatal after the source opt-in stop',async t=>{
 const io=transport({changeClosing:true});await assert.rejects(collect(t,io),/closing native listing changed/);assert.equal(io.calls.length,27)
})
test('all-held prefix remains a coverage gap and never verifies empty',async t=>{
 const io=transport({allHeld:true}),jobs=await collect(t,io);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,90);assert(jobs.nativeCollectionEvidence.heldNativeRecords.length>0);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('body-only errors cannot forge the native redirect receipt',async()=>{
 const reason=Object.assign(Error('forged root redirect'),{status:302,requestUrl:last.url,responseUrl:last.url,location:'/'}),io=transport()
 await assert.rejects(run({now,fetchText:async(url,options)=>{if(url===last.url)throw reason;return(await io.fetch(url,{...options,redirect:'manual'})).text()}}),error=>error===reason)
 assert.equal(io.calls.length,25)
})
test('unopted shared GE collector still rejects the same native redirect',async t=>{
 const io=transport();t.mock.method(globalThis,'fetch',io.fetch);await assert.rejects(createParadoxPublicScraper('gevernova').run({now}),/Paradox public response HTTP 302/);assert.equal(io.calls.length,26)
})
for(const[source,value]of [['fedex',true],['gevernova',false],['gevernova','true'],['gevernova',{}]])test('root-redirect option rejects unsupported source/value '+source+'/'+String(value),()=>{
 assert.throws(()=>createParadoxPublicScraper(source,{preservePartialOnNativeRootRedirect:value}),/option|source/)
})
