import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createAcciojobScraper} from './script.js'

const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-products-20261219.json.gz',import.meta.url))))
const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-20261103.json.gz',import.meta.url)))).responses
const stylesheets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-authority-css-20261219.json.gz',import.meta.url)))).packets
// These compatibility controls deliberately combine current corporate originals
// and separately acquired current CSS with the old native fixture. They are
// not a current native acquisition or opening/closing CSS proof.
function mixedTransport(change){
 const calls=[]
 return {calls,fetchImpl:async(url)=>{
  calls.push(url)
  const packet=current.originals.find(p=>p.url===url)??stylesheets.find(p=>p.url===url),old=historical[url]
  assert.ok(packet||old,'Only fixture-observed public URLs')
  const original=packet?Buffer.from(packet.bodyBase64,'base64').toString('utf8'):old.body
  assert.equal(createHash('sha256').update(original).digest('hex'),packet?.sha256??old.sha256)
  const body=change?.(url,original,calls)??original
  return Object.defineProperty(new Response(body,{status:packet?.status??old.status,headers:packet?.headers??{'content-type':old.contentType}}),'url',{value:packet?.finalUrl??old.finalUrl})
 }}
}

test('Accio retains the current advertised job product without blocking the separate employee board',async()=>{
 const t=mixedTransport(),r=await createAcciojobScraper().collect(t)
 assert.equal(r.nativeEmployeeBoard.listingComplete,false)
 assert.equal(r.nativeEmployeeBoard.reportedTotal,null)
 assert.equal(r.employeeAuthority.visibilityQualified,false)
 assert.equal(r.studentPlacementProduct.classification,'unqualified-advertised-jobs-surface')
 assert.match(r.studentPlacementProduct.visibleText,/Handpicked daily by our placement team/)
 assert.match(r.studentPlacementProduct.visibleText,/Free AccioJob hiring drives/)
 assert.equal(r.studentPlacementProduct.employerScopeQualified,false)
 assert.ok(r.scopeGaps.includes('advertised-jobs-surface-employer-scope-unresolved'))
 assert.equal(r.sourceScopeComplete,false);assert.equal(r.lifecycleCleanupAllowed,false)
 assert.equal(r.inventoryEvidence.reportedTotal,null)
 assert.equal(r.ownHiringSignals.length,1)
 assert.ok(t.calls.includes('https://acciojob.keka.com/careers'))
 assert.ok(!t.calls.some(url=>/naukri|linkedin|placement\.acciojob/.test(url)))
})

test('Accio preserves possible own recruitment on a changed advertised jobs surface as unresolved',async()=>{
 const t=mixedTransport((url,body)=>url==='https://acciojob.com/jobs'?'<html><head><title>AccioJob careers</title></head><body><h1>Work at AccioJob</h1><p>Senior engineer, Pune. Own employee recruitment details have changed.</p></body></html>':body)
 const r=await createAcciojobScraper().collect(t)
 assert.equal(r.studentPlacementProduct.classification,'unqualified-advertised-jobs-surface')
 assert.match(r.studentPlacementProduct.visibleText,/Own employee recruitment/)
 assert.equal(r.studentPlacementProduct.employerScopeQualified,false)
 assert.equal(r.inventoryEvidence.listingComplete,false)
 assert.equal(r.inventoryEvidence.reportedTotal,null)
 assert.equal(r.lifecycleCleanupAllowed,false)
})

test('Accio retains opening and closing advertised-product changes without certifying company scope',async()=>{
 let products=0
 const t=mixedTransport((url,body)=>{
  if(url!=='https://acciojob.com/jobs'||++products===1)return body
  const changed=body.replace('Handpicked daily by our placement team','Handpicked each day by our placement team')
  assert.notEqual(changed,body,'The control must change literal publisher text')
  return changed
 })
 const r=await createAcciojobScraper().collect(t)
 assert.ok(r.scopeGaps.includes('advertised-jobs-surface-changed-during-collection'))
 assert.ok(r.advertisedJobSurfaces.length>1)
 assert.match(r.advertisedJobSurfaces[0].visibleText,/Handpicked daily/)
 assert.match(r.advertisedJobSurfaces.at(-1).visibleText,/Handpicked each day/)
 assert.equal(r.sourceScopeComplete,false);assert.equal(r.lifecycleCleanupAllowed,false)
})
