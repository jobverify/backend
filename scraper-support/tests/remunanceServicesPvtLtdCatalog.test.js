import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('Remunance Services Pvt. Ltd. is present in the shared catalog when we restore the full-company dry-run set', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'remunanceservicespvtltd')

  assert.equal(provider?.source, 'remunanceservicespvtltd')
  assert.equal(provider?.companyName, 'Remunance Services Pvt. Ltd.')
  assert.equal(provider?.companyCareerPage, 'https://remunance.com/careers/')
  assert.equal(provider?.atsPlatform, 'elfsight-job-board')
  assert.equal(provider?.verifiedOn, '2026-12-29')
  assert.equal(provider?.nativeObservedRecordCount, 25)
  assert.equal(provider?.nativeIndiaRecoveredCount, 21)
  assert.equal(provider?.observedEligibleCount, 17)
  assert.equal(provider?.verifiedPublicJobCount, null)
  assert.equal(provider?.verifiedIndiaJobCount, null)
  assert.equal(provider?.lifecycleCleanupAllowed, false)
  assert.match(provider?.verifiedSurfaceSummary, /25 visible roles.*Four Remote postings lack country evidence/i)
})

test('Remunance Services Pvt. Ltd. matches company coverage from the shared scraper catalog', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Remunance Services Pvt. Ltd.,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.equal(report.matched[0]?.source, 'remunanceservicespvtltd')
})

test('Remunance Services Pvt. Ltd. is runnable through the shared scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'remunanceservicespvtltd')

  assert.equal(scraper?.name, 'remunanceservicespvtltd')
})
