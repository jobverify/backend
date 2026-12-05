import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parseCurrentIndex,parseCurrentRole,runCurrentNative} from './currentNative20261119.js'
import {sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261129.json.gz',import.meta.url))))
const pages=new Map(fixture.records.map(r=>[r.requestedUrl,r]))
const currentRedirect=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-role-redirect-20261129.json.gz',import.meta.url))))
const text=url=>Buffer.from(pages.get(url).bodyBase64,'base64').toString()
const listings=()=>parseCurrentIndex(text(fixture.indexURL))
const listing=()=>listings()[0]
const response=(url,body=text(url),status=pages.get(url).status,headers=pages.get(url).headers)=>{
 const value=new Response(body,{status,headers});Object.defineProperty(value,'url',{value:pages.get(url).url});return value
}
const run=(change=()=>null)=>{
 const calls=[],counts=new Map()
 return {calls,promise:runCurrentNative({now:fixture.observedAt,requestIntervalMs:0,fetchImpl:async url=>{
  calls.push(url);assert.ok(pages.has(url),'Undeclared historical or unobserved current request '+url)
  const count=(counts.get(url)??0)+1;counts.set(url,count)
  return change(url,count)??response(url)
 }})}
}
const mutate=(html,change)=>html.replace(/(<script\b[^>]*id="__NEXT_DATA__"[^>]*>)([\s\S]*?)(<\/script>)/,(_,a,s,b)=>{
 const next=JSON.parse(s);change(next);return a+JSON.stringify(next)+b
})
const assertCurrent=()=>{const row=listing();assert.doesNotThrow(()=>parseCurrentRole(text(row.sourceUrl),row,fixture.observedAt));return row}

test('EPAM November29 genuine first role keeps native India identity, full raw terms and backend holds',()=>{
 const row=listing(),fact=parseCurrentRole(text(row.sourceUrl),row,fixture.observedAt)
 assert.equal(fact.jobId,'blt0w05iksdgjayysxl');assert.equal(fact.title,'Lead Advent Geneva Developer')
 assert.equal(fact.country,'India');assert.equal(fact.nativeEmployerDisplayName,'EPAM')
 assert.deepEqual(fact.sourceNativeRecord,row.nativeRecord);assert.ok(fact.jobDescription.length>100)
 assert.ok(fact.sourceMissingCriteria.length>0);assert.equal(fact.sourceDetailComplete,false)
 assert.equal(fact.backendApplicationActivationVerified,false);assert.equal(fact.lifecycleCleanupAllowed,false)
 assert.equal(fact.applyUrl,row.sourceUrl);assert.equal(fact.sourceNativeApplicationControl.attrs.id,'cta_job_apply_unauthorized')
})

test('EPAM November29 all ten native SSR roles reconcile their complete own publication models',()=>{
 const rows=listings();assert.equal(rows.length,10)
 for(const row of rows){const fact=parseCurrentRole(text(row.sourceUrl),row,fixture.observedAt)
  assert.equal(fact.title,row.title);assert.equal(fact.country,'India');assert.equal(fact.sourceDetailComplete,false)
  assert.equal(fact.sourceScopeComplete,false);assert.equal(fact.backendApplicationActivationVerified,false)
  assert.equal(fact.sourceNativeOwnRoleRecord.uid,row.nativeRecord.uid)
 }
})

test('EPAM November29 production binds exact current assets before returning the partial native cohort',async()=>{
 const task=run(),jobs=await task.promise
 assert.equal(jobs.length,10);assert.equal(task.calls.length,72)
 assert.ok(task.calls.includes('https://careers.epam.com/_next/static/chunks/pages/_app-3eaced1436e6558a.js'))
 assert.ok(task.calls.includes('https://careers.epam.com/_next/static/css/a32a2fc37aebad92.css'))
 assert.ok(!task.calls.some(url=>url.includes('_app-d31b')||url.includes('q-LgJCy1q4KoyYNU4SRgM')||url.includes('webpack-6a9b')))
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.fullCriteriaRecovered,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.every(row=>row.sourceClosingReconciled&&row.sourceListingComplete===false))
})

test('EPAM November29 unknown or mixed app/build declarations stop before any asset request',async()=>{
 for(const change of [html=>html.replace('_app-3eaced1436e6558a.js','_app-0000000000000000.js'),
  html=>mutate(html,next=>{next.buildId='unreviewed-build'}),
  html=>html.replace('_app-3eaced1436e6558a.js','_app-d31b34b8b60659c4.js')]){
  const task=run(url=>url===fixture.indexURL?response(url,change(text(url))):null)
  await assert.rejects(task.promise,/native.*(?:program|build|bootstrap|declaration)/i)
  assert.deepEqual(task.calls,[fixture.indexURL])
 }
})

test('EPAM November29 changed application CMS rules remain held with a genuine positive control',()=>{
 const row=assertCurrent(),html=text(row.sourceUrl)
 const changed=mutate(html,next=>{next.props.pageProps.commonCmsProps.applicationFlowData.apply_forms_consents[0].wizard_types.push('unknownWizard')})
 assert.throws(()=>parseCurrentRole(changed,row,fixture.observedAt),/original-cms-or-application-rules-changed/)
})

test('EPAM November29 inert, extra, foreign or decorated script declarations stay held',()=>{
 const row=assertCurrent(),html=text(row.sourceUrl),app='/_next/static/chunks/pages/_app-3eaced1436e6558a.js'
 for(const candidate of [html.replace('src="'+app+'"','src="'+app+'?changed=1"'),
  html.replace('src="'+app+'"','src="https://other.example'+app+'"'),
  html.replace('src="'+app+'"','hidden src="'+app+'"'),
  html.replace('</body>','<script src="https://other.example/new.js"></script></body>')]){
  assert.throws(()=>parseCurrentRole(candidate,row,fixture.observedAt))
 }
})

test('EPAM November29 unreviewed style declarations cannot hide current criteria or the application control',()=>{
 const row=assertCurrent(),html=text(row.sourceUrl)
 for(const candidate of [html.replace('a32a2fc37aebad92.css','0000000000000000.css'),
  html.replace('</head>','<style>#cta_job_apply_unauthorized{display:none}</style></head>'),
  html.replace('</head>','<style>[data-testid="description-container"]{display:none}</style></head>')]){
  assert.throws(()=>parseCurrentRole(candidate,row,fixture.observedAt),/style/)
 }
})

test('EPAM November29 hidden or missing criteria retain only the independently published partial role',()=>{
 const row=assertCurrent(),html=text(row.sourceUrl)
 for(const candidate of [html.replace('class="Description_container__VxWne"','hidden class="Description_container__VxWne"'),
  html.replace('data-testid="description-container"','data-testid="missing-description"')]){
  const fact=parseCurrentRole(candidate,row,fixture.observedAt)
  assert.equal(fact.sourceDetailComplete,false);assert.equal(fact.jobDescription,null)
  assert.equal(fact.country,'India');assert.equal(fact.backendApplicationActivationVerified,false)
 }
})

test('EPAM November29 native country, publication, employer and application contradictions stay held',()=>{
 const row=assertCurrent(),html=text(row.sourceUrl)
 for(const change of [r=>{r.country[0].name='Canada'},r=>{r.tenant='foreign'},r=>{r.is_hidden=true},
  r=>{r.application_type='external'},r=>{r.validThrough='2020-01-01'},r=>{r.relocation=true}]){
  const changed=structuredClone(row);change(changed.nativeRecord)
  assert.throws(()=>parseCurrentRole(html,changed,fixture.observedAt))
 }
 for(const candidate of [html.replace('id="cta_job_apply_unauthorized"','disabled id="cta_job_apply_unauthorized"'),
  html.replace('<h1 ','<h1 hidden ')])assert.throws(()=>parseCurrentRole(candidate,row,fixture.observedAt))
})

test('EPAM November29 whole app, CSS, webpack and discovery controller byte changes stay held',async()=>{
 assertCurrent()
 for(const suffix of ['_app-3eaced1436e6558a.js','a32a2fc37aebad92.css','webpack-e441071f41aa0b41.js','%5Bslug%5D-7fdaa81dfe49924f.js']){
  const task=run(url=>url.endsWith(suffix)?response(url,text(url)+'\n/* unreviewed */'):null)
  await assert.rejects(task.promise,/(?:program|styling|renderer).*bytes changed/)
 }
})

test('EPAM November29 missing original HTTP, MIME changes and closing model contradictions stay held',async()=>{
 assertCurrent()
 const target=listing().sourceUrl
 for(const kind of ['http','mime','closing-role','closing-build']){
  const task=run((url,count)=>{
   if(kind==='http'&&url.includes('/pages/_app-'))return response(url,'Unavailable',503)
   if(kind==='mime'&&url.includes('/pages/_app-'))return response(url,text(url),200,{'content-type':'text/html'})
   if(kind==='closing-role'&&url===target&&count===2)return response(url,text(url).replace('class="Description_container__VxWne"','hidden class="Description_container__VxWne"'))
   if(kind==='closing-build'&&url===fixture.indexURL&&count===2)return response(url,mutate(text(url),next=>{next.buildId='unreviewed-closing-build'}))
   return null
  })
  await assert.rejects(task.promise)
 }
})

test('EPAM November29 actual closing308 to generic jobs stays an unavailable role without a redirect or inventory result',async()=>{
 assertCurrent()
 const packet=currentRedirect,body=Buffer.from(packet.bodyBase64,'base64')
 assert.equal(packet.status,308);assert.equal(body.length,8);assert.equal(packet.headers.location,'/en/jobs')
 const task=run((url,count)=>url===packet.requestedUrl&&count===2?response(url,body,packet.status,packet.headers):null)
 await assert.rejects(task.promise,error=>error.abortRetries===true&&/original HTTP 308/.test(error.message))
 assert.ok(!task.calls.includes('https://careers.epam.com/en/jobs'))
 assert.equal(task.calls.filter(url=>url===packet.requestedUrl).length,2)
})

test('EPAM November29 index app authority excludes credentials, query/hash, inert wrappers and ambiguity before asset reads',async()=>{
 const app='/_next/static/chunks/pages/_app-3eaced1436e6558a.js',original=text(fixture.indexURL)
 const script=original.match(/<script\b[^>]*src="\/_next\/static\/chunks\/pages\/_app-3eaced1436e6558a\.js"[^>]*><\/script>/)?.[0]
 assert.ok(script)
 for(const changed of [original.replace(app,app+'?version=unreviewed'),original.replace(app,app+'#unreviewed'),
  original.replace(app,'https://credentials@careers.epam.com'+app),
  ...['template','object','noscript','svg','math'].map(tag=>original.replace(script,'<'+tag+'>'+script+'</'+tag+'>')),
  original.replace(script,script+script)]){
  const task=run(url=>url===fixture.indexURL?response(url,changed):null)
  await assert.rejects(task.promise,/native.*program.*(?:declaration|unqualified)/)
  assert.deepEqual(task.calls,[fixture.indexURL])
 }
})
