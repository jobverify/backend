import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
import {KARBONN_CATALOG} from './catalog.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/registered-product-20261207.json.gz',import.meta.url))))
async function replayOwnedHold(provider,options){
 const RealDate=globalThis.Date,originalFetch=globalThis.fetch
 let index=0
 globalThis.Date=class SourceDate extends RealDate{constructor(...args){super(...(args.length?args:[fixture.sourceClock]))}}
 globalThis.fetch=async(url,init)=>{
  const row=fixture.responses[index++];assert.ok(row,'No extra endpoint outside the actual public capture')
  assert.equal(String(url),row.requestedUrl);assert.equal(init.method,row.method);assert.equal(init.body??null,row.requestBody)
  assert.equal(init.redirect,row.redirect);assert.equal(init.credentials,row.credentials)
  assert.deepEqual(Object.fromEntries([...new Headers(init.headers)].sort(([a],[b])=>a.localeCompare(b))),row.requestHeaders)
  const bytes=Buffer.from(row.bodyBase64,'base64')
  assert.equal(bytes.length,row.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256)
  return Object.defineProperty(new Response(bytes,{status:row.status,headers:row.headers}),'url',{value:row.url})
 }
 try{
  let observed
  try{await createCatalogScraper(provider).run(options)}catch(error){observed=error}
  assert.ok(observed)
  assert.equal(observed.name,'CurrentNativeInventoryUnavailableError')
  const outcome=JSON.parse(JSON.stringify({name:observed.name,message:observed.message,softFailure:observed.softFailure,failureKind:observed.failureKind,
   abortRetries:observed.abortRetries,sourceScopeComplete:observed.sourceScopeComplete,lifecycleCleanupAllowed:observed.lifecycleCleanupAllowed,
   nativeCollectionEvidence:observed.nativeCollectionEvidence}))
  assert.equal(index,8);assert.deepEqual(outcome,fixture.outcome);assert.deepEqual(classifyScraperError(observed),fixture.classification)
 }finally{globalThis.Date=RealDate;globalThis.fetch=originalFetch}
}
test('registered default preserves both observed source rounds and all serialized contract/audit fields without generic rediscovery',
 ()=>replayOwnedHold(getScraperCatalog().find(row=>row.source==='karbonn')))
test('source catalog preserves the reviewed hold without generic rediscovery',()=>replayOwnedHold(KARBONN_CATALOG))
test('an explicit recovery transport cannot override the current source-owned rejection',async()=>{
 let recoveryCalls=0
 await replayOwnedHold(getScraperCatalog().find(row=>row.source==='karbonn'),{softFailureRecovery:{fetchImpl:async()=>{
  recoveryCalls++;throw new Error('Unreviewed recovery transport must not run')
 }}})
 assert.equal(recoveryCalls,0)
})
