import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,CAREERS_HOME_URL,JOB_SEARCH_URL} from './script.js'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {readInventoryEvidence,isVerifiedEmptyEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-listing-20261206.json.gz',import.meta.url))))
const bodies=new Map(capture.responses.map(row=>[row.requestedUrl,Buffer.from(row.rawBodyBase64,'base64').toString('utf8')]))
const landing=bodies.get(CAREERS_HOME_URL),listing=bodies.get(JOB_SEARCH_URL)
const changeModel=(html,mutate)=>{
 const doc=document(html),script=doc.nodes(node=>node.tag==='script'&&node.raw?.includes('ReactDOMClient.hydrateRoot'))[0]
 const match=script.raw.match(/^(\s*ReactDOMClient\.hydrateRoot\(react_[a-f\d]+,\s*React\.createElement\(LayoutWrapper,)(\{[\s\S]*\})(\)\);?\s*)$/)
 const model=JSON.parse(match[2]);mutate(model.siteLayoutProps.child.components.items[0],model)
 return html.slice(0,script.openEnd)+match[1]+JSON.stringify(model)+match[3]+html.slice(script.closeStart)
}
const replay=async({opening=listing,closing=opening,home=landing}={})=>{
 let lists=0
 const jobs=await run({fetchText:async url=>{
  if(url===CAREERS_HOME_URL)return home
  assert.equal(url,JOB_SEARCH_URL,'No native detail is needed for a fully foreign listing')
  return lists++===0?opening:closing
 }})
 return {jobs,lists,evidence:readInventoryEvidence(jobs)}
}

test('all 38 current native rows and the closing census prove zero India vacancies',async()=>{
 const {jobs,lists,evidence}=await replay()
 assert.equal(jobs.length,0)
 assert.equal(lists,2)
 assert.equal(isVerifiedEmptyEvidence(evidence),true)
 assert.equal(evidence.indiaFacetCount,0)
 assert.equal(jobs.nativeCollectionEvidence.globalJobCount,38)
 assert.deepEqual(jobs.nativeCollectionEvidence.countryCounts,{Norway:8,Canada:30})
})

test('the registered scraper preserves the verified India zero and global inventory',async()=>{
 const provider=getScraperCatalog().find(row=>row.source==='akersolutionsindia')
 const jobs=await createCatalogScraper(provider).run({fetchText:async url=>{
  assert.ok(bodies.has(url),'No uncaptured request: '+url)
  return bodies.get(url)
 }})
 assert.equal(jobs.length,0)
 assert.equal(isVerifiedEmptyEvidence(readInventoryEvidence(jobs)),true)
 assert.equal(jobs.nativeCollectionEvidence.globalJobCount,38)
})

for(const [label,mutate] of [
 ['a truncated embedded array',block=>block.jobs.pop()],
 ['a duplicate native id',block=>block.jobs[37].title.href=block.jobs[36].title.href],
 ['a missing country',block=>block.jobs[37].country=null],
 ['a worldwide country label',block=>block.jobs[37].country='Worldwide'],
 ['an active location filter',block=>block.filters[1].defaultValue='Bergen'],
 ['an active text query',block=>block.defaultSearchTerm='Engineer'],
 ['an external vacancy URL',block=>block.jobs[37].title.href='https://example.org/careers/job-search?jobPostId=22222'],
 ['a model/visible row disagreement',block=>block.jobs[0].title.linkText='Different role'],
 ])test(label+' cannot authorize an empty India inventory',async()=>{
  const {evidence}=await replay({opening:changeModel(listing,mutate)})
  assert.equal(isVerifiedEmptyEvidence(evidence),false)
 })

test('a changed closing census does not authorize empty cleanup',async()=>{
 const {evidence}=await replay({closing:changeModel(listing,block=>block.jobs[37].deadline='December 31, 2027')})
 assert.equal(isVerifiedEmptyEvidence(evidence),false)
})

test('a hidden replacement model cannot authorize empty cleanup',async()=>{
 const doc=document(listing),script=doc.nodes(node=>node.tag==='script'&&node.raw?.includes('ReactDOMClient.hydrateRoot'))[0]
 const hidden=listing.slice(0,script.start)+'<template>'+doc.outer(script)+'</template>'+listing.slice(script.end)
 const {evidence}=await replay({opening:hidden})
 assert.equal(isVerifiedEmptyEvidence(evidence),false)
})

test('an India row must enter the native-detail path instead of empty verification',async()=>{
 const changed=changeModel(listing,block=>block.jobs[37].country='India')
 let detailRequested=false
 await assert.rejects(run({fetchText:async url=>{
  if(url===CAREERS_HOME_URL)return landing
  if(url===JOB_SEARCH_URL)return changed
  detailRequested=true
  throw Error('Expected native India detail request')
 }}),/Expected native India detail request/)
 assert.equal(detailRequested,true)
})
