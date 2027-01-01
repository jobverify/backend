import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {SEARCH_URL,listingUrl} from './nativeContract.js'
import {run} from './script.js'
test('Disney verifies the configured India facet under one source',()=>{
 const catalog=getScraperCatalog(),rows=catalog.filter(p=>p.source==='disney');assert.equal(rows.length,1)
 const p=rows[0];assert.equal(p.catalogOverride,true);assert.equal(p.adapter,'script');assert.equal(p.atsPlatform,'radancy')
 assert.equal(p.companyCareerPage,'https://join.disneycareers.com/global/en/home');assert.equal(p.jobsBoardUrl,'https://www.disneycareers.com/en/search-jobs')
 assert.equal(p.bindingEvidence.verified,true);assert.equal(p.verifiedPublicJobCount,null);assert.equal(p.verifiedIndiaJobCount,66);assert.equal(p.verifiedInventoryStatus,'complete-inventory')
 assert.equal(p.sourceScopeComplete,false);assert.equal(p.lifecycleCleanupAllowed,false);assert.equal(p.zeroResultPolicy,'evidence-required');assert.equal(catalog.filter(r=>r.jobsBoardUrl===p.jobsBoardUrl).length,1)
 const company=catalog.find(r=>r.source==='thewaltdisneycompany')
 assert.equal(company.atsPlatform,'runtime-first-party-recruitment');assert.notEqual(company.modulePath,p.modulePath)
 assert.equal(company.boardIdentityVerified,false);assert.equal(company.sourceScopeComplete,false);assert.equal(company.lifecycleCleanupAllowed,false)
})

const resultAttributes='id="search-results" data-ajax-url="/en/search-jobs/results" data-ajax-post-url="/en/search-jobs/resultspost" data-sort-criteria="0" data-sort-direction="1" data-search-type="5" data-records-per-page="10"'
const search=count=>`<title>Search our Job Opportunities at DISNEY</title><link rel="canonical" href="${SEARCH_URL}">
 <a href="https://join.disneycareers.com/global/en/home">Visit the new Disney Careers</a>
 <section ${resultAttributes} data-total-content-results="0"></section>
 <input id="india" type="checkbox" data-display="India" data-facet-type="2" data-id="1269750" data-count="${count}">
 <label for="india">India ${count}</label>`
const emptyList=JSON.stringify({filters:'',hasJobs:false,hasContent:false,results:`
 <section ${resultAttributes} data-active-facet-id="1269750" data-total-job-results="0" data-total-pages="1" data-current-page="1">
  <button data-id="1269750" data-facet-type="2" data-facet-display="Country:  India">India</button>
  <ul id="search-results-jobs" data-results-count="0"></ul>
 </section>`})

test('Disney qualifies an empty India roster only after the closing search and filter agree',async()=>{
 const scopeURL=listingUrl({count:0,content:0},1)
 const replay=closingCount=>({now:'2026-12-30T00:00:00.000Z',fetch:async(url,init)=>{
  const fresh=init.cache==='no-store'
  assert.ok([SEARCH_URL,scopeURL].includes(url))
  return{url,status:200,text:async()=>url===scopeURL?emptyList:search(fresh?closingCount:0)}
 }})
 const jobs=await run(replay(0))
 assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 await assert.rejects(run(replay(1)),/discovery scope changed/)
})
