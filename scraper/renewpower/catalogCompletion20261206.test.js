import assert from 'node:assert/strict'
import test from 'node:test'
import {getScraperCatalog} from '../../scraper-support/providers/index.js'
import {OFFICIAL_LISTING_URL} from './currentOfficial20261206.js'

test('ReNew catalog identifies the registered official careers reader',()=>{
 const provider=getScraperCatalog().find(row=>row.source==='renewpower')
 assert.equal(provider.adapter,'script')
 assert.equal(provider.companyCareerPage,OFFICIAL_LISTING_URL)
 assert.equal(provider.verifiedJobsSearchUrl,OFFICIAL_LISTING_URL)
 assert.equal(provider.atsPlatform,'successfactors')
 assert.equal(provider.inventoryVerification.surface,OFFICIAL_LISTING_URL)
})

test('ReNew catalog retains current missing-criteria holds without inventing totals',()=>{
 const provider=getScraperCatalog().find(row=>row.source==='renewpower')
 assert.equal(provider.inventoryVerification.status,'coverage-gap')
 assert.equal(provider.inventoryVerification.listingComplete,false)
 assert.match(provider.inventoryVerification.reason,/criteria|description/)
 assert.equal(provider.verifiedLiveActiveJobCount,null)
 assert.equal(provider.verifiedLiveIndiaJobCount,null)
})
