import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './script.js'
import HIVER_CATALOG from './catalog.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {parseBoundedProgram} from '../../scraper-support/utils/remoteScriptData.js'
import {getScraperCatalog} from '../../scraper-support/providers/index.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-deployment-20261207.json.gz',import.meta.url))))
const BOARD='https://hiverhq.pinpointhq.com/',FEED=BOARD+'postings.json'
const feed=JSON.parse(Buffer.from(fixture.packets.find(packet=>packet.requestedURL===FEED).bodyBase64,'base64').toString('utf8'))
const expected=[['623018','2026-11-19T15:10:26+00:00'],['623066','2026-11-19T16:14:54+00:00'],['628724','2026-12-01T08:16:32+00:00'],['630477','2026-12-03T05:19:03+00:00'],['630478','2026-12-03T05:19:35+00:00'],['630479','2026-12-03T05:20:38+00:00']]
const selectedIDs=new Set(expected.map(([id])=>id))
const plain=value=>JSON.parse(JSON.stringify(value))
const assets=fixture.packets.filter(packet=>packet.requestedURL.startsWith('https://d2n5ied94mazop.cloudfront.net/'))
const bodyEdit=(packet,change)=>{const before=Buffer.from(packet.bodyBase64,'base64').toString('utf8'),after=change(before);assert.notEqual(after,before,'Control changes actual original bytes');packet.bodyBase64=Buffer.from(after).toString('base64')}
function literalEdit(packet,predicate,key,change){
 bodyEdit(packet,html=>{
  const document=readNativeDocument(html),carriers=document.nodes(node=>node.tag==='script'&&predicate(node))
  assert.equal(carriers.length,1)
  const raw=carriers[0].raw,object=parseBoundedProgram('('+raw+')').body[0].expression
  assert.equal(object.type,'ObjectExpression')
  const properties=object.properties.filter(property=>(property.key.value??property.key.name)===key)
  assert.equal(properties.length,1);const value=properties[0].value;assert.equal(value.type,'Literal')
  const changed=change(value.value);assert.notEqual(changed,value.value)
  const edited=raw.slice(0,value.start-1)+JSON.stringify(changed)+raw.slice(value.end-1)
  assert.equal(html.split(raw).length,2)
  return html.replace(raw,edited)
 })
}
async function replay(change=()=>{},options={}){
 const calls=[],visits=new Map()
 const jobs=await run({now:()=>fixture.capturedAt,requestIntervalMs:0,...options,fetchImpl:async url=>{
  const original=fixture.packets.find(packet=>packet.requestedURL===url);assert.ok(original,'Only original declared public URLs: '+url)
  const visit=(visits.get(url)??0)+1;visits.set(url,visit);assert.ok(visit<=2,'At most opening and closing reads')
  const packet=structuredClone(original);change(packet,url,visit);calls.push(url)
  const response=new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:packet.url});return response
 }})
 return{jobs,calls}
}
const coverageGap=error=>error.softFailure===true&&error.failureKind==='coverage_gap'&&error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false

test('20261207 genuine publication accepts six typed India roles and retains all eight original feed rows',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.deepEqual(jobs.map(job=>[job.jobId,job.postingDate]),expected)
 assert.deepEqual(plain(audit.opening.rows),feed.data);assert.deepEqual(plain(audit.closing.rows),feed.data)
 assert.equal(audit.opening.originalTypedPostingModels.length,6)
 assert.deepEqual(audit.opening.held.map(item=>item.row.id),['628718','628881'])
 assert.equal(audit.originalResponses.length,48);assert.equal(calls.length,48);assert.equal(new Set(calls).size,24)
 assert.equal(assets.length,15)
 for(const asset of assets)assert.equal(calls.filter(url=>url===asset.requestedURL).length,2,'All fifteen whole declared programs/styles are checked twice')
 for(const row of feed.data.filter(row=>!selectedIDs.has(row.id)))assert.ok(!calls.includes(row.url),'Unselected foreign records remain held in runtime evidence')
 assert.ok(!calls.some(url=>/applications\/new/.test(url)),'Only application declarations are read')
 assert.ok(!calls.some(url=>url.includes('64a310b6-2717-4478-bd32-d299502f5e89')),'Closed historical role is never substituted')
 for(const job of jobs){
  const row=feed.data.find(row=>row.id===job.jobId),packet=fixture.packets.find(packet=>packet.requestedURL===row.url)
  const document=readNativeDocument(Buffer.from(packet.bodyBase64,'base64').toString('utf8'))
  const schema=JSON.parse(document.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json')[0].raw)
  const stage=JSON.parse(document.nodes(node=>node.tag==='script'&&node.attrs['data-component-name']==='External::Jobs::Stagescarousel')[0].raw)
  assert.deepEqual(plain(job.sourceNativeModel),row);assert.deepEqual(plain(job.sourceNativeJobPosting),schema);assert.deepEqual(plain(job.sourceNativeHiringConditions),stage)
  for(const field of ['description','key_responsibilities','skills_knowledge_expertise','benefits'])if(typeof row[field]==='string'&&row[field].trim())assert.ok(job.sourceDescription.includes(row[field]),'Whole original section retained: '+job.jobId+'/'+field)
  for(const item of stage.stages)assert.ok(job.sourceDescription.includes(item.description),'Whole original stage retained: '+job.jobId+'/'+item.externalName)
  assert.equal(schema.jobLocation.address.addressCountry,'IN');assert.equal(schema.applicantLocationRequirements.name,'India');assert.equal(schema.hiringOrganization.name,'Hiver')
  assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceWholeOriginalCriteriaRetained,true)
  assert.equal(job.sourceRenderedFullCriteriaQualified,false);assert.equal(job.sourceRenderedApplicationQualified,false)
  assert.equal(job.sourceScopeComplete,false);assert.equal(job.sourceListingComplete,false);assert.equal(job.sourceCompanyCoverageComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
 }
 assert.deepEqual(audit.opening,audit.closing);assert.equal(audit.independentNativeClosingReconciled,true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.verifiedZero,false)
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false)
})

test('20261207 caller limit preserves all original observations and six qualified details before output limiting',async()=>{
 const {jobs,calls}=await replay(()=>{},{maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(calls.length,48)
 assert.deepEqual(plain(jobs.nativeCollectionEvidence.opening.rows),feed.data)
 assert.equal(jobs.nativeCollectionEvidence.opening.originalTypedPostingModels.length,6)
})

test('20261207 unreviewed version and mixed historical/current deployment cannot select a profile',async t=>{
 for(const version of ['unreviewed-release-20261208','634afcfa5174bab45121cffb2fae154b1c7e851b-1795123014'])await t.test(version,async()=>{
  await assert.rejects(replay((packet,url)=>{if(url===BOARD)packet.headers['x-pinpoint-version']=version}),coverageGap)
 })
})

test('20261207 all fifteen exact whole renderer/controller/style inputs remain fail closed',async t=>{
 for(const asset of assets)await t.test(new URL(asset.requestedURL).pathname.split('/').at(-1),async()=>{
  await assert.rejects(replay((packet,url)=>{if(url===asset.requestedURL)bodyEdit(packet,raw=>raw+'\n/* changed original bytes */\n')}),error=>coverageGap(error)&&/renderer\/controller\/style bytes changed/.test(error.message))
 })
})

test('20261207 critical native CSP, MIME, navigation and response URL remain bound',async t=>{
 const cases=[
  ['board CSP',BOARD,packet=>{packet.headers['content-security-policy']+="; frame-ancestors 'none'"}],
  ['feed MIME',FEED,packet=>{packet.headers['content-type']='text/html; charset=utf-8'}],
  ['asset navigation',assets[0].requestedURL,packet=>{packet.headers.location='https://example.invalid/elsewhere'}],
  ['detail response URL',feed.data[0].url,packet=>{packet.url=BOARD}],
 ]
 for(const [name,target,edit]of cases)await t.test(name,async()=>{await assert.rejects(replay((packet,url)=>{if(url===target)edit(packet)}),coverageGap)})
})

test('20261207 complete own-country and employer metadata cannot be changed by deployment refresh',async t=>{
 const target=feed.data.find(row=>row.id==='630477').url
 for(const [name,before,after]of [
  ['workplace country','"addressCountry":"IN"','"addressCountry":"US"'],
  ['applicant country','"name":"India"','"name":"United States"'],
  ['employer','"name":"Hiver"','"name":"Another employer"'],
 ])await t.test(name,async()=>{
  await assert.rejects(replay((packet,url)=>{if(url===target)bodyEdit(packet,raw=>raw.replace(before,after))}),coverageGap)
 })
})

const qa=feed.data.find(row=>row.id==='630477'),addition='<div>Additional certification required.</div>'
const qaOriginalHTML=Buffer.from(fixture.packets.find(packet=>packet.requestedURL===qa.url).bodyBase64,'base64').toString('utf8')
const qaBenefitComponent=JSON.parse(readNativeDocument(qaOriginalHTML).nodes(node=>node.tag==='script'&&node.attrs['data-component-name']==='External::Careerspage::Renderrichtrixcontent')[3].raw).htmlString
function criterionChange(packet,url){
 if(url===FEED)bodyEdit(packet,raw=>{const value=JSON.parse(raw);value.data.find(row=>row.id===qa.id).benefits+=addition;return JSON.stringify(value)})
 if(url===qa.url){
  literalEdit(packet,node=>node.attrs.type==='application/ld+json','description',value=>value+addition)
  literalEdit(packet,node=>node.attrs['data-component-name']==='External::Careerspage::Renderrichtrixcontent'&&JSON.parse(node.raw).htmlString===qaBenefitComponent,'htmlString',value=>value+addition)
 }
}
test('20261207 matching whole ordinary criterion updates are preserved across feed, detail and typed description',async()=>{
 const {jobs}=await replay(criterionChange),job=jobs.find(job=>job.jobId===qa.id)
 assert.ok(job.sourceDescription.includes(qa.benefits+addition))
 assert.equal(job.sourceNativeModel.benefits,qa.benefits+addition)
 assert.ok(job.sourceNativeJobPosting.description.endsWith(addition))
 assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceRenderedFullCriteriaQualified,false)
})

test('20261207 internally matching closing-only whole criterion drift fails independent complete reconciliation',async()=>{
 await assert.rejects(replay((packet,url,visit)=>{if(visit===2)criterionChange(packet,url)}),error=>coverageGap(error)&&/fresh closing complete original observations/.test(error.message))
})

test('20261207 a new whole authored authority block stays held even when all criterion carriers agree',async()=>{
 const deadline='<div>Applications close on 31 December 2026.</div>'
 await assert.rejects(replay((packet,url)=>{
  if(url===FEED)bodyEdit(packet,raw=>{const value=JSON.parse(raw);value.data.find(row=>row.id===qa.id).benefits+=deadline;return JSON.stringify(value)})
  if(url===qa.url){
   literalEdit(packet,node=>node.attrs.type==='application/ld+json','description',value=>value+deadline)
   literalEdit(packet,node=>node.attrs['data-component-name']==='External::Careerspage::Renderrichtrixcontent'&&JSON.parse(node.raw).htmlString===qaBenefitComponent,'htmlString',value=>value+deadline)
  }
 }),coverageGap)
})

test('20261207 unselected full original row drift is retained and prevents closing reconciliation',async()=>{
 await assert.rejects(replay((packet,url,visit)=>{if(url===FEED&&visit===2)bodyEdit(packet,raw=>{const value=JSON.parse(raw);value.data.find(row=>row.id==='628881').unreviewedOriginalMetadata='changed';return JSON.stringify(value)})}),error=>coverageGap(error)&&/fresh closing complete original observations/.test(error.message))
})

test('20261207 appending a deployment preserves both historical profile byte identities',()=>{
 const expected={
  'currentProfile20261115.json':'88cfd240269b7014ccbbb7f539ae98b09b8b9d59b494b9f3998dffaf1f7b34ce',
  'currentProfile20261121.json':'99c137ce060b73d2c755228476238b8d9cdc9a2f629cc783440ba34c3b3d5b41',
 }
 for(const [name,hash]of Object.entries(expected))assert.equal(createHash('sha256').update(fs.readFileSync(new URL('./'+name,import.meta.url))).digest('hex'),hash)
})

test('20261207 exported and registered metadata retain unknown company totals and current native ownership',()=>{
 const provider=getScraperCatalog().find(row=>row.source==='hiver')
 for(const metadata of [HIVER_CATALOG,provider]){
  assert.equal(metadata.authoritativeCurrentPublication,true);assert.equal(metadata.verifiedOn,'2026-12-18')
  assert.equal(metadata.verifiedJobCount,null);assert.equal(metadata.verifiedPublicJobCount,null);assert.equal(metadata.verifiedIndiaJobCount,null)
  assert.equal(metadata.sourceScopeComplete,false);assert.equal(metadata.lifecycleCleanupAllowed,false)
  assert.match(metadata.verifiedSurfaceSummary,/eight original observations; six own typed India/)
 }
 assert.equal(provider.verifiedSurfaceSummary,HIVER_CATALOG.verifiedSurfaceSummary)
 assert.equal(provider.extractionStrategy,HIVER_CATALOG.extractionStrategy)
})
