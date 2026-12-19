import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog} from '../../scraper-support/providers/index.js'
test('Crest has one current configured-inventory registration with explicit country inference',()=>{
 const all=getScraperCatalog(),p=all.find(p=>p.source==='crestdatasystems')
 assert.equal(all.filter(row=>row.source==='crestdatasystems').length,1);assert.equal(p.adapter,'script');assert.equal(p.atsPlatform,'wordpress-public-job-career')
 assert.equal(p.jobsBoardUrl,'https://www.crestdata.ai/careers/open-positions/')
 assert.equal(p.verifiedPublicJobCount,8);assert.equal(p.verifiedIndiaJobCount,5);assert.equal(p.verifiedOn,'2026-12-06')
 assert.equal(p.sourceScopeComplete,true);assert.equal(p.runtimeQualification,'verified-current-ordinary-http')
 assert.equal(p.verifiedInventoryStatus,'complete-inventory');assert.match(p.sourceScopeNotes,/sourceNativeCountry remains null/)
 assert.equal(all.filter(r=>r.jobsBoardUrl===p.jobsBoardUrl).length,1)
})
