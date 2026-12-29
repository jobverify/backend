import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('Dagster registers the exact current Prefect board scope and holds company-wide counts', () => {
  const provider = getScraperCatalog().find(row => row.source === 'dagster')
  assert.equal(provider.companyCareerPage, 'https://dagster.io/company/careers')
  assert.equal(provider.ashbyPublicBoardUrl, 'https://jobs.ashbyhq.com/prefect')
  assert.equal(provider.verifiedInventoryStatus, 'complete-configured-board')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
})

test('Dagster is runnable through the scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'dagster')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /dagster[\\/]jobs\.json$/)
})
