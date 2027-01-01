import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog,createCatalogScraper} from '../providers/index.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'

test('Clearco follows the advertised current roles page and reconciles the complete bound native inventory',async()=>{
 const provider=getScraperCatalog().find(p=>p.source==='clearco')
 const calls=[]
 const jobs=await createCatalogScraper(provider).run({fetchPage:async url=>{
 calls.push(url)
 return {status:200,url,html:url===provider.companyCareerPage
 ? '<a href="/careers/open-roles">Open roles</a>'
 : '<iframe src="https://jobs.ashbyhq.com/clearco/embed"></iframe>'}
 },fetchJson:async()=>({apiVersion:'1',jobs:[{id:'canada-role',title:'Software Engineer',isListed:true,
 location:'Canada',address:{postalAddress:{addressCountry:'CA'}},descriptionPlain:'Build and maintain production software.',
 jobUrl:'https://jobs.ashbyhq.com/clearco/canada-role',applyUrl:'https://jobs.ashbyhq.com/clearco/canada-role/application'}]})})
 assert.deepEqual(calls,[provider.companyCareerPage,'https://www.clear.co/careers/open-roles'])
 assert.equal(jobs.length,0)
 assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,1)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0)
})

test('Clearco retains an explicit incomplete result when its current employer advertises another recruiting channel',async()=>{
 const provider=getScraperCatalog().find(p=>p.source==='clearco')
 const jobs=await createCatalogScraper(provider).run({fetchPage:async url=>({status:200,url,
 html:url===provider.companyCareerPage?'<a href="/careers/open-roles">Open roles</a>':'<iframe src="https://jobs.ashbyhq.com/clearco/embed"></iframe><a href="https://other.workable.com/">Other careers</a>'}),
 fetchJson:async()=>({apiVersion:'1',jobs:[]})})
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null)
})

async function replayClearco(opening, closing) {
 const provider = getScraperCatalog().find(row => row.source === 'clearco')
 const feedCalls = []
 const jobs = await createCatalogScraper(provider).run({
  fetchPage: async url => ({ status: 200, url, html: url === provider.companyCareerPage
   ? '<a href="/careers/open-roles">Open roles</a>'
   : '<iframe src="https://jobs.ashbyhq.com/clearco/embed"></iframe>' }),
  fetchJson: async (url, options) => {
   feedCalls.push({ url, cache: options.cache })
   return { apiVersion: '1', jobs: feedCalls.length === 1 ? opening : closing }
  },
 })
 assert.deepEqual(feedCalls.map(call => call.cache), [undefined, 'no-store'])
 assert.equal(feedCalls[0].url, feedCalls[1].url)
 return jobs
}

const clearcoRole = {
 id: 'engineering', title: 'Software Engineer', isListed: true, publishedAt: '2026-12-10T12:00:00.000Z',
 location: 'Toronto, Canada', address: { postalAddress: { addressCountry: 'CA', addressLocality: 'Toronto' } },
 secondaryLocations: [{ location: 'Bengaluru, India', address: { postalAddress: { addressCountry: 'IN', addressLocality: 'Bengaluru' } } }],
 descriptionPlain: 'Build and maintain production software for the payments team.',
 jobUrl: 'https://jobs.ashbyhq.com/clearco/engineering', applyUrl: 'https://jobs.ashbyhq.com/clearco/engineering/application',
}

test('Paired Ashby reads retain a role with a secondary India worksite', async () => {
 const jobs = await replayClearco([clearcoRole], [structuredClone(clearcoRole)])
 assert.equal(jobs.length, 1)
 assert.equal(jobs[0].jobId, 'engineering')
 assert.equal(jobs[0].applyUrl, clearcoRole.applyUrl)
 assert.equal(jobs[0].lifecycleCleanupAllowed, false)
 const evidence = readInventoryEvidence(jobs)
 assert.equal(evidence.status, 'complete-inventory')
 assert.equal(evidence.indiaFacetCount, 1)
 assert.match(evidence.reason, /closing-native-roster-reconciled/)
})

test('Paired Ashby reads hold both new openings and jobs whose native location changed', async () => {
 for (const opening of [[], [clearcoRole]]) {
  const closing = opening.length ? [{ ...clearcoRole, secondaryLocations: [] }] : [clearcoRole]
  const jobs = await replayClearco(opening, closing)
  assert.deepEqual([...jobs], [])
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.match(evidence.reason, /native-roster-changed/)
 }
})
