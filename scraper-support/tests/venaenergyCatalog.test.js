import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { loadConfig } from '../utils/loadConfig.js'
import { extractWorkdayStructuredDetail } from '../myworkday/engine.js'
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../providers/index.js'

const testsDir = path.dirname(fileURLToPath(import.meta.url))

test('registers Vena Energy against the official Vena Group careers page and public Workday source', () => {
  const catalog = getScraperCatalog()
  const provider = catalog.find((item) => item.source === 'venaenergy')

  assert.ok(provider)
  assert.equal(provider.companyName, 'Vena Energy')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.atsPlatform, 'workday')
  assert.equal(provider.companyCareerPage, 'https://venagroup.com/careers/')
  assert.equal(provider.companyDomain, 'venagroup.com')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.baseUrl, 'https://venaenergy.wd102.myworkdayjobs.com/External')
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)

  const scraper = buildScrapers().find((candidate) => candidate.name === 'venaenergy')
  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /venaenergy.workday[\\/]jobs\.json$/)
})

test('checks the unfiltered Vena Energy public Workday board before selecting roles with native India evidence', () => {
  const config = loadConfig(path.join(testsDir, '../../scraper/venaenergy.workday'))

  assert.equal(config.listingStrategy, 'jobs-api')
  assert.equal(
    config.jobsApiUrl,
    'https://venaenergy.wd102.myworkdayjobs.com/wday/cxs/venaenergy/External/jobs',
  )
  assert.equal(
    config.detailUrlBase,
    'https://venaenergy.wd102.myworkdayjobs.com/External',
  )
  assert.equal(config.locationCountry, null)
  assert.equal(config.searchText, undefined)
  assert.equal(config.officialCareersUrl, 'https://venagroup.com/careers/')
  assert.equal(config.inventoryScope, 'complete-board-country-proof')
})

test('company coverage resolves Vena Energy directly through the provider catalog', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'row,company_name\n1,Vena Energy\n',
    catalog: getScraperCatalog(),
  })

  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Vena Energy', 'venaenergy', 'Vena Energy']],
  )
  assert.equal(report.unmatchedCount, 0)
})

test('typed official CXS country punctuation qualifies the Seoul office without reusing a requisition label', () => {
  const country = { descriptor: 'Korea, Republic of', id: '7a5a2aadf9d34086a2bfbfd408bc28da' }
  const payload = { jobPostingInfo: { location: 'Seoul, Korea', country,
    jobRequisitionLocation: { descriptor: 'HQ Korea', country: { ...country, alpha2Code: 'KR' } },
    jobDescription: '<p>Manage the electrical engineering design and review the project site commissioning criteria.</p>',
  } }
  const checked = extractWorkdayStructuredDetail(payload)
  assert.deepEqual(checked.locations, ['Seoul, Korea'])
  assert.deepEqual(checked.indiaScopeLocations, [])
  const description = country.descriptor
  const untyped = extractWorkdayStructuredDetail({ jobPostingInfo: { ...payload.jobPostingInfo, country: description } })
  assert.equal(untyped.indiaScopeLocations, null)
  const conflicting = extractWorkdayStructuredDetail({ jobPostingInfo: { ...payload.jobPostingInfo,
    country: { ...country, alpha2Code: 'IN' } } })
  assert.equal(conflicting.indiaScopeLocations, null)
})

test('CXS keeps agreeing India fields and holds a conflicting official country for the same office', () => {
  const india = { descriptor: 'India', id: 'c4f78be1a8f14da0ab49ce1162348a5e', alpha2Code: 'IN' }
  const payload = { jobPostingInfo: { location: 'Bengaluru Office, India', country: india,
    jobRequisitionLocation: { descriptor: 'Bengaluru Office', country: india },
    jobDescription: '<p>Manage wind engineering at the assigned office and validate the published design criteria.</p>',
  } }
  assert.deepEqual(extractWorkdayStructuredDetail(payload).indiaScopeLocations, ['Bengaluru Office, India'])
  const conflicting = extractWorkdayStructuredDetail({ jobPostingInfo: { ...payload.jobPostingInfo,
    country: { descriptor: 'Korea, Republic of', alpha2Code: 'KR' } } })
  assert.equal(conflicting.indiaScopeLocations, null)
})
