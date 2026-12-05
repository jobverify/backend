import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run as runOlaElectric} from '../olaelectric/script.js'
import {ORIGIN,DASHBOARD_URL,NOAUTH_TOKEN_URL,assetContract,corporateContract,nativeSurfaceContract,reviewed,sha256,surfaceAssets} from './nativeContract.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261129.json.gz',import.meta.url))))
const prior=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261121.json.gz',import.meta.url))))
const packet=url=>fixture.packets.find(row=>row.url===url)
const body=row=>Buffer.from(row.bodyBase64,'base64').toString('utf8')
const dashboard=body(packet(DASHBOARD_URL)),version=fixture.reviewedNativeVersion
const main=packet(ORIGIN+'/main.69f93766617eac766097.chunk.js')
const changed=fixture.packets.filter(row=>/^https:\/\/olacareers\.turbohire\.co\/(?:runtime-main\.|main\.|40\.).*\.js$/.test(row.url))
async function inspect(change=(_packet,value)=>value){
 const reads=[],boundary=Object.freeze({unobservedAnonymousTokenRead:true});let error
 try{await runOlaElectric({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  reads.push({url,method:init.method});assert.equal(init.method,'GET');assert.equal(init.body,undefined)
  if(url===NOAUTH_TOKEN_URL)throw boundary
  const row=packet(url);assert.ok(row,'Only captured current original opening requests: '+url)
  const raw=Buffer.from(row.rawHeadersBase64??row.storedRedactedHeadersBase64,'base64').toString('latin1'),headers=new Headers()
  for(const line of raw.trim().split(/\r?\n\r?\n/).at(-1).split(/\r?\n/).slice(1)){
   const at=line.indexOf(':');if(at>0&&!/^set-cookie:/i.test(line))headers.append(line.slice(0,at),line.slice(at+1).trim())
  }
  const value=change(row,{body:body(row),status:row.status,finalUrl:row.finalUrl})
  return Object.defineProperty(new Response(value.body,{status:value.status,headers}),'url',{value:value.finalUrl})
 }})}catch(cause){error=cause}
 return{reads,boundary,error}
}

test('Ola current deployment fixture retains20 genuine complete opening originals with explicit credential-header limits',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.nativePublisherJavaScriptExecuted,false);assert.equal(fixture.applicationActions,false)
 assert.equal(fixture.nativeInventoryRecovered,false);assert.equal(fixture.separatelyCapturedClosingDocuments,false);assert.equal(fixture.packets.length,20)
 for(const row of fixture.packets){assert.equal(sha256(Buffer.from(row.bodyBase64,'base64')),row.bodySHA256);assert.equal(row.bodyComplete,true);assert.equal(row.status,200);assert.equal(row.finalUrl,row.url)}
 assert.equal(changed.length,3);assert.equal(main.bodySHA256,'87579548dbb0d5f6e32b9a8e67fabb3c3b5192021439435d084f201ba45bb884')
})
test('Ola accepts exactly the coherent current four-script native shell and preserves the explicit company qualification hold',()=>{
 assert.deepEqual(nativeSurfaceContract(dashboard).nativeClientURLs,version.scriptURLs)
 const selected=reviewed.nativeClientVersions.find(row=>row.scriptURLs.includes(main.url));assert.ok(selected)
 assert.equal(selected.companyScopeUnqualified,true);assert.equal(selected.reviewedAt,'2026-11-29')
})
for(const source of ['ola','olaelectric'])test(source+' selects exactly the ten complete current native programmes while retaining the historical versions',()=>{
 const scripts=surfaceAssets(source,dashboard).filter(row=>row.kind==='js'&&row.url.startsWith(ORIGIN+'/'))
 assert.deepEqual(scripts.map(row=>row.url).sort(),[...version.assetURLs].sort())
 for(const row of scripts){const observed=packet(row.url);assert.ok(observed);assert.equal(row.sha256,observed.bodySHA256)}
 const oldDashboard=prior.responses.find(row=>row.kind==='dashboard').body
 assert.notDeepEqual(nativeSurfaceContract(oldDashboard).nativeClientURLs,version.scriptURLs)
})
for(const row of changed)test('Ola admits only complete exact new native asset '+new URL(row.url).pathname,()=>{
 assert.doesNotThrow(()=>assetContract(row.url,body(row)))
 assert.throws(()=>assetContract(row.url,body(row)+'\nwindow.unreviewedApplicationRule=true'),/asset bytes changed/)
})
test('Ola Electric actual current default reads the20 captured opening resources and stops at the unobserved anonymous token boundary',async()=>{
 const result=await inspect();assert.equal(result.error,result.boundary)
 assert.equal(result.reads.length,21);assert.equal(result.reads.at(-1).url,NOAUTH_TOKEN_URL)
 assert.equal(result.reads.some(row=>row.method==='POST'||/\/api\/publicjobs\//.test(row.url)),false)
})
for(const [label,change]of [
 ['unknown runtime',html=>html.replace('runtime-main.f27b28d2ce9cfa24fdd7.js','runtime-main.ffffffffffffffffffff.js')],
 ['old main with current runtime',html=>html.replace('main.69f93766617eac766097.chunk.js','main.0fbeb7233f472c0db0a8.chunk.js')],
 ['old runtime with current main',html=>html.replace('runtime-main.f27b28d2ce9cfa24fdd7.js','runtime-main.ab093536bfff1b8a581e.js')],
 ['inert current runtime',html=>html.replace('src="/runtime-main.f27b28d2ce9cfa24fdd7.js"','type="text/plain" src="/runtime-main.f27b28d2ce9cfa24fdd7.js"')],
 ['an added executable',html=>html.replace('</body>','<script src="/unreviewed-hiring.js"></script></body>')],
 ['changed inline configuration',html=>html.replace('$GOOGLE_LD','{"jobLocation":"India"}')],
 ['foreign base',html=>html.replace('</head>','<base href="https://foreign.invalid/"></head>')],
 ['additional iframe',html=>html.replace('</body>','<iframe src="https://foreign.invalid/apply"></iframe></body>')],
])test('Ola current deployment continues to reject '+label,()=>{
 const value=change(dashboard);assert.notEqual(value,dashboard)
 assert.throws(()=>nativeSurfaceContract(value),/native|executable|configuration|base\/frame/)
})
test('Ola Electric current native client HTTP403 or changed final identity stops before token or listing recovery',async()=>{
 for(const [edit,status]of [[value=>({...value,status:403,body:'Forbidden'}),403],[value=>({...value,finalUrl:'https://foreign.invalid/main.js'}),null]]){
  const result=await inspect((row,value)=>row.url===main.url?edit(value):value)
  assert.match(result.error?.message??'',status===403?/^Ola public HTTP 403; stopped without retry$/:/^Ola native source: public response redirect changed$/);assert.notEqual(result.error,result.boundary)
  if(status===403){assert.equal(result.error.status,403);assert.equal(result.error.code,'OLA_PUBLIC_HTTP');assert.equal(result.error.abortRetries,true);assert.equal(result.error.failureKind,'public_access_denied')}
  assert.equal(result.reads.some(row=>row.url===NOAUTH_TOKEN_URL||row.method==='POST'),false)
  assert.equal(result.reads.filter(row=>row.url===main.url).length,1)
 }
})
test('Ola and current Ola Electric corporate delegations keep every employer and dynamic hiring scope hold',()=>{
 const corporate=[['ola',prior.responses.find(row=>row.kind==='corporate').body],['olaelectric',body(packet('https://www.olaelectric.com/careers'))]]
 for(const [source,html]of corporate){
  const result=corporateContract(html,source)
  assert.equal(result.delegationVisible,true)
  assert.ok(result.reasons.includes('shared-tenant-brand-and-legal-employer-scope-unresolved'))
  assert.ok(result.reasons.includes('corporate-dynamic-hiring-paths-not-exhaustively-bound'))
 }
})
