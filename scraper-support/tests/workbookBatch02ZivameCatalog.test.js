import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('Zivame registration preserves the current public publisher access boundary', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'zivame')
  const scraper = buildScrapers().find((item) => item.name === 'zivame')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'Zivame')
  assert.equal(provider.companyCareerPage, 'https://www.zivame.com/careers')
  assert.equal(provider.companyDomain, 'zivame.com')
  assert.equal(provider.atsPlatform, 'official-company-careers')
  assert.equal(provider.paginationStrategy, 'publisher-entry-with-exact-declared-careers-handoff')
  assert.equal(
    provider.extractionStrategy,
    'original-zivame-homepage-status+declared-official-careers-scope',
  )
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(scraper.provider.modulePath, provider.modulePath)
  assert.match(provider.modulePath, /[\\/]zivame[\\/]script\.js$/i)
})

test('the registered Zivame reader keeps the original denial and never opens its body', async () => {
  const scraper = buildScrapers().find(item => item.name === 'zivame')
  const calls = []
  let bodyReads = 0
  await assert.rejects(scraper.run({
    async fetchImpl(url, init) {
      calls.push([url, init.redirect, init.credentials])
      return {
        status: 403, url, headers: new Headers({ 'content-type': 'text/html; charset=UTF-8' }), bodyUsed: false,
        body: {
          getReader() {
            bodyReads++
            throw new Error('denied body must stay unread')
          },
          async cancel() {},
        },
      }
    },
  }), error => error.httpStatus === 403 && error.failureKind === 'blocked_or_access_denied'
    && error.lifecycleCleanupAllowed === false
    && error.nativeCollectionEvidence.originalResponses.length === 1
    && error.nativeCollectionEvidence.originalResponses[0].bodyComplete === false)
  assert.deepEqual(calls, [['https://www.zivame.com/', 'manual', 'omit']])
  assert.equal(bodyReads, 0)
})
