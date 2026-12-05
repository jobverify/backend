import assert from 'node:assert/strict'
import test from 'node:test'
import { runCurrentKayak } from './currentNative20261120.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence, SOURCE_OBSERVATION_EVIDENCE } from '../../scraper-support/utils/sourceObservationEvidence.js'

for (const key of ['maxJobs', 'maxPages']) test(`KAYAK ${key} zero preserves unknown observations without any acquisition`, async () => {
  let requests = 0
  const jobs = await runCurrentKayak({ [key]: 0, requestIntervalMs: 0, fetchImpl: async () => {
    requests++
    throw Error('A zero cap must not acquire a public entity')
  } })
  assert.equal(requests, 0)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.observedRecordCount, null)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.fullPublicModelsClosingReconciled, false)
  assert.equal(jobs.nativeCollectionEvidence.transport.requests, 0)
  assert.equal(readSourceObservationEvidence(jobs, 'kayak'), null)
  assert.equal(Object.hasOwn(jobs, SOURCE_OBSERVATION_EVIDENCE), false)
  const inventory = readInventoryEvidence(jobs)
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.listingComplete, false)
  assert.equal(inventory.firstParty, false)
  assert.equal(inventory.pagesFetched, 0)
  assert.equal(inventory.reportedTotal, null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
})
