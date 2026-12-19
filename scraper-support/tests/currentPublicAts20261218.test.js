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
