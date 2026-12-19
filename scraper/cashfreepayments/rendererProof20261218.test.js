import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentCashfree} from './currentKula.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('./test-data/'+name+'.json.gz',import.meta.url))))
const fixture=load('configured-publication-20261206'),linked=load('linked-20261218'),current=load('renderer-20261218')
const oldRenderer='https://careers-cdn.kula.ai/_next/static/chunks/7327-e7c0489aa3696b7c.js'
const oldRole='https://careers.kula.ai/cashfree/4585-frontend-engineer-1?jobs=true'
const second='https://careers.kula.ai/cashfree/18060-product-manager-2?jobs=true'
async function replay({mixed=true,changedClosing=false,corrupt=false}={}){
 const calls=[],counts=new Map();let audit
 const jobs=await runCurrentCashfree({onAudit:value=>{audit=value},fetchPage:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  if(url===current.url)return {url,status:200,html:current.body+(corrupt?'/* unreviewed renderer mutation */':'')}
  const receipts=fixture.responses.filter(row=>new URL(row.requestedUrl).href===url),row=receipts[Math.min(count-1,receipts.length-1)]
  assert.ok(row,'Only retained public resources may be read: '+url)
  if(mixed&&url===second)return {url,status:200,headers:row.headers,html:linked.body.replaceAll('4585-frontend-engineer-1','18060-product-manager-2').replaceAll('Frontend Engineer-1','Product Manager-2')}
  let html=Buffer.from(row.bodyBase64,'base64').toString()
  if(changedClosing&&url===oldRole&&count===2)html=html.replaceAll('7327-e7c0489aa3696b7c.js','7327-3ff7fe7412d3bea6.js')
  return {url:row.url,status:row.status,headers:row.headers,html}
 }})
 return {jobs,audit,calls}
}
test('each distinct corporate-only Cashfree renderer must have its own fetched byte proof',async()=>{
 const result=await replay()
 assert.equal(readInventoryEvidence(result.jobs).listingComplete,true,JSON.stringify(result.audit.failures))
 assert.equal(result.calls.filter(url=>url===oldRenderer).length,1)
 assert.equal(result.calls.filter(url=>url===current.url).length,1)
 assert.deepEqual(result.audit.rendererProofs.map(row=>row.url).sort(),[oldRenderer,current.url].sort())
})
test('a second Cashfree renderer with changed bytes cannot borrow the first renderer proof or authorize cleanup',async()=>{
 const result=await replay({corrupt:true})
 assert.equal(readInventoryEvidence(result.jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(result.jobs).lifecycleCleanupAllowed,false)
 assert.ok(result.audit.failures.some(row=>row.nativeJobId==='18060'&&/renderer bytes changed/.test(row.message)))
 assert.equal(result.audit.corporateExclusions.some(row=>row.id==='18060'),false)
})
test('a distinct Cashfree renderer first declared at closing is fetched and qualified before exclusion',async()=>{
 const result=await replay({mixed:false,changedClosing:true,corrupt:true})
 assert.equal(readInventoryEvidence(result.jobs).listingComplete,false)
 assert.equal(result.calls.filter(url=>url===current.url).length,1)
 assert.ok(result.audit.failures.some(row=>row.stage==='corporate-closing-role'&&/renderer bytes changed/.test(row.message)))
 assert.equal(result.audit.corporateExclusions.some(row=>row.id==='4585'),false)
})
