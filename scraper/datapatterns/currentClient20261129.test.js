import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createDataPatternsScraper} from './script.js'
import {selectReviewedCandidateClient} from '../darwinbox/reviewedCandidateClient.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-client-20261129.json.gz',import.meta.url))))
const review=JSON.parse(readFileSync(new URL('./reviewedNativeScope.json',import.meta.url),'utf8')),origin='https://datapatterns.darwinbox.in',source='datapatterns'
const client=fixture.packets.find(packet=>/\/main\.ff6ebae425393f3c\.js$/.test(packet.url)),shell=fixture.packets.find(packet=>packet.url.startsWith(origin)&&packet.headers['content-type']?.startsWith('text/html'))
const body=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8'),sha=data=>createHash('sha256').update(data).digest('hex')
async function stopped(t,{registered=false,edit=(text)=>text}={}){
 t.mock.method(globalThis,'fetch',()=>assert.fail('Only genuine captured carrier responses are permitted'))
 const calls=[],stop=Object.freeze({reason:'stop before uncaptured anonymous public session seed'}),provider=getScraperCatalog().find(row=>row.source===source)
 const scraper=registered?createCatalogScraper(provider):createDataPatternsScraper();let error
 try{await scraper.run({fetchImpl:async(value,init)=>{
  const url=String(value);calls.push(url);assert.equal(init.method,'GET')
  if(url===origin+'/ms/candidatev2/main/careers/allJobs')throw stop
  const packet=fixture.packets.find(row=>row.url===url);assert.ok(packet,'Only exact captured corporate/shell/main URLs may be replayed: '+url)
  return Object.defineProperty(new Response(edit(body(packet),url),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalURL})
 }})}catch(caught){error=caught}
 return{calls,error,stop}
}
test('DataPatterns current9 original carriers retain whole bytes without implying native inventory or a reviewed shell',()=>{
 assert.equal(fixture.packets.length,9);for(const packet of fixture.packets){const raw=Buffer.from(packet.bodyBase64,'base64');assert.equal(sha(raw),packet.bodySHA256);assert.equal(raw.length,packet.bodyBytes);assert.equal(packet.bodyComplete,true);assert.equal(packet.method,'GET')}
 assert.equal(fixture.provenance.publisherExecuted,false);assert.equal(fixture.provenance.nativeAPIRequests,0);assert.equal(fixture.provenance.scopeComplete,false);assert.equal(fixture.provenance.lifecycleCleanupAllowed,false)
 assert.equal(client.bodySHA256,'0f7764e2515faf0e7719a1cee1dda973885744a9b1fb6a2dd66bda364fe7d22b');assert.ok(body(shell).includes('main.ff6ebae425393f3c.js'))
})
test('DataPatterns selects only the exact current client using the existing POST listing protocol while retaining the prior shell hold',()=>{
 const release=selectReviewedCandidateClient({source,origin,review},[client.url]);assert.ok(release)
 assert.equal(release.clientSha256,client.bodySHA256);assert.equal(release.apiContract,'candidate-v2-post-alljobs-v1');assert.equal(release.rendererSha256,'0b8f0c170d8e77ad96a38b379825cdb70ceff4f6623432800603e601cf782c26');assert.notEqual(release.rendererSha256,shell.bodySHA256)
 assert.equal(selectReviewedCandidateClient({source,origin,review},[client.url.replace('datapatterns.darwinbox.in','foreign.invalid')]),undefined)
})
for(const registered of[false,true])test('DataPatterns '+(registered?'registered':'native')+' current carriers pass the exact reviewed client and stop before uncaptured session/API traffic',async t=>{
 const result=await stopped(t,{registered});assert.equal(result.error,result.stop);assert.ok(result.calls.includes(client.url));assert.equal(result.calls.filter(url=>url===origin+'/ms/candidatev2/main/careers/allJobs').length,1);assert.equal(result.calls.some(url=>url.startsWith(origin+'/ms/candidateapi/')),false)
})
test('DataPatterns altered complete current main bytes remain held before the public session or API',async t=>{
 const result=await stopped(t,{edit:(text,url)=>url===client.url?text+'\n/* unreviewed altered programme */':text})
 assert.match(result.error?.message??'',/reviewed public API client changed/);assert.ok(result.calls.includes(client.url));assert.equal(result.calls.some(url=>url.endsWith('/careers/allJobs')||url.startsWith(origin+'/ms/candidateapi/')),false)
})
for(const[name,edit,reason]of[['unknown client',text=>text.replace('main.ff6ebae425393f3c.js','main.ffffffffffffffff.js'),/active candidate client changed/],['foreign base',text=>text.replace('href="/ms/candidatev2/"','href="https://foreign.invalid/ms/candidatev2/"'),/candidate base identity changed/]])test('DataPatterns '+name+' in the current shell remains held before client/session/API reads',async t=>{
 const result=await stopped(t,{edit:(text,url)=>url===shell.url?edit(text):text});assert.match(result.error?.message??'',reason);assert.equal(result.calls.includes(client.url),false);assert.equal(result.calls.some(url=>url.endsWith('/careers/allJobs')||url.startsWith(origin+'/ms/candidateapi/')),false)
})
test('DataPatterns retains its exact previously reviewed source-local POST release',()=>{
 const url=origin+'/ms/candidatev2/main.f5e76c3f4b395062.js',release=selectReviewedCandidateClient({source,origin,review},[url]);assert.ok(release)
 assert.equal(release.clientSha256,'fca478943f06f1e5ce96b92bb2184c39c65c75e92d859eb7ec4738e9995f9766');assert.equal(release.apiContract,'candidate-v2-post-alljobs-v1')
})
