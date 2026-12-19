import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/published-product-20261205.json.gz',import.meta.url))))
const landing='https://karbonnr-bel.com/'
function scenario(change=()=>{}){
 const calls=[],counts=new Map()
 return {calls,options:{requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const packet=fixture.responses.find(row=>row.url===String(url));assert.ok(packet,'Only the original own redirect chain')
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const count=(counts.get(String(url))||0)+1;counts.set(String(url),count);calls.push(String(url))
  const row={url:packet.responseUrl,status:packet.status,headers:{...packet.headers},body:Buffer.from(packet.bodyBase64,'base64').toString('utf8')}
  change(row,{url:String(url),count,calls})
  return Object.defineProperty(new Response(row.body,{status:row.status,headers:row.headers}),'url',{value:row.url})
 }}}
}
test('published product page reaches a typed unresolved recruiting hold after both complete own redirect rounds',async()=>{
 const options=scenario()
 await assert.rejects(run(options.options),error=>{
  assert.equal(error.name,'CurrentNativeInventoryUnavailableError')
  assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:false,failureKind:'source_inventory_unavailable'})
  const audit=error.nativeCollectionEvidence
  assert.equal(audit.retainedResponses.length,8)
  assert.equal(audit.nativeOpeningModel.productLandingProfile,'published-rebel-and-rebel-pro')
  assert.equal(audit.nativeOpeningModel.productMarketingHandoffs.length,3)
  assert.equal(audit.nativeEmployerLegalContinuityQualified,false)
  assert.equal(audit.observedVacancyCount,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
  assert.equal(audit.verifiedEmpty,false);assert.equal(audit.lifecycleCleanupAllowed,false)
  assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.applicationSubmitted,false)
  assert.equal(audit.closingFullNativeModelMatches,true)
  return true
 })
 assert.deepEqual(options.calls,fixture.responses.map(row=>row.url).concat(fixture.responses.map(row=>row.url)))
})
for(const [label,edit]of [
 ['wrong brand',text=>text.replaceAll('Karbonn','Other Brand')],
 ['contradictory publisher metadata',text=>text.replace('property="og:site_name" content="Karbonn"','property="og:site_name" content="Other Brand"')],
 ['foreign canonical publisher metadata',text=>text.replace('property="og:url" content="https://karbonnr-bel.com"','property="og:url" content="https://other.invalid"')],
 ['inactive brand logos',text=>text.replaceAll('alt="Karbonn"','hidden alt="Karbonn"')],
 ['inactive product heading',text=>text.replace('<h1 ','<h1 hidden ')],
 ['unreviewed retail destination',text=>text.replaceAll('https://www.amazon.in/dp/B0HMRVGQLQ','https://other.invalid/job')],
 ['missing product navigation',text=>text.replaceAll('href="/rebel-pro"','href="/other-product"')],
 ['unreviewed support identity',text=>text.replaceAll('support@jainaindia.com','hr@other.invalid')],
])test(label+' rejects a substituted product identity',async()=>{
 let edited=false
 const options=scenario((row,ctx)=>{if(ctx.url===landing){const changed=edit(row.body);assert.notEqual(changed,row.body);row.body=changed;edited=true}})
 await assert.rejects(run(options.options),error=>error.failureKind==='parser_or_contract_error')
 assert.equal(edited,true)
})
test('changed current redirect cannot quietly enter the product-only hold',async()=>{
 const options=scenario((row,ctx)=>{if(ctx.url==='https://karbonn.in/')row.headers.location='https://other.invalid/'})
 await assert.rejects(run(options.options));assert.equal(options.calls.length,2)
})
test('new recruitment hints and opaque programs remain fully retained and unqualified',async()=>{
 const options=scenario((row,ctx)=>{if(ctx.url===landing&&ctx.count===2)row.body=row.body.replace('</body>','<a href="/careers/">Careers</a><script type="application/ld+json">{"@type":"JobPosting","identifier":"unreviewed"}</script><script>window.newOpaqueProgram=1</script></body>')})
 await assert.rejects(run(options.options),error=>{
  assert.equal(error.failureKind,'source_inventory_unavailable')
  const audit=error.nativeCollectionEvidence
  assert.equal(audit.closingFullNativeModelMatches,false)
  assert.equal(audit.verifiedEmpty,false);assert.equal(audit.companyIndiaTotal,null)
  assert.equal(audit.nativeClosingModel.currentLanding.activeRecruitmentDeclarations.length,1)
  assert.ok(audit.nativeClosingModel.currentLanding.fullJSONModels.some(row=>row.value?.identifier==='unreviewed'))
  assert.ok(audit.nativeClosingModel.currentLanding.wholeExecutableDeclarations.some(row=>row.raw.includes('newOpaqueProgram')))
  return true
 })
})
test('current publisher access denial stops after the first own request',async()=>{
 const options=scenario(row=>{row.status=403})
 await assert.rejects(run(options.options),error=>error.status===403)
 assert.equal(options.calls.length,1)
})
test('caller abort at the final own response cannot become an inventory-unavailable result',async()=>{
 const controller=new AbortController(),reason=Object.freeze({owner:'karbonn-current-product'})
 const options=scenario((_row,ctx)=>{if(ctx.calls.length===8)controller.abort(reason)})
 await assert.rejects(run({...options.options,signal:controller.signal}),error=>error===reason)
})
