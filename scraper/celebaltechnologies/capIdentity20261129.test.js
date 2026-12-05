import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'
import { readInventoryEvidence, sourceLifecycleCleanupForbidden } from '../../scraper-support/utils/inventoryEvidence.js'
import { readSourceObservationEvidence, SOURCE_OBSERVATION_EVIDENCE } from '../../scraper-support/utils/sourceObservationEvidence.js'

for (const key of ['maxJobs', 'maxPages']) test(`Celebal ${key} zero preserves unobserved counts without acquiring employer documents`, async () => {
  let requests = 0
  const jobs = await run({ [key]: 0, fetchText: async () => {
    requests++
    throw Error('Zero cap cannot acquire a public document')
  } })
  assert.equal(requests, 0)
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.observedRecordCount, null)
  assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount, null)
  assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal, null)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal, null)
  assert.equal(readSourceObservationEvidence(jobs, 'celebaltechnologies'), null)
  assert.equal(Object.hasOwn(jobs, SOURCE_OBSERVATION_EVIDENCE), false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs), true)
  assert.equal(readInventoryEvidence(jobs).reportedTotal, null)
  assert.equal(readInventoryEvidence(jobs).listingComplete, false)
})

test('Celebal current native API preserves its opaque route identity without claiming a formal requisition', async () => {
  // Genuine retained November25 capture, used as historical offline evidence.
  const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261125/current-native.json.gz', import.meta.url))))
  const seen = new Map()
  const jobs = await run({ maxJobs: 1, now: () => fixture.capturedAt, fetchText: async url => {
    const ordinal = seen.get(url) ?? 0
    seen.set(url, ordinal + 1)
    const packet = fixture.packets.filter(packet => packet.url === url)[ordinal]
    assert.ok(packet, 'Only the genuine retained packet sequence may be read')
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    assert.equal(createHash('sha256').update(bytes).digest('hex'), packet.bodySHA256)
    return bytes.toString('utf-8')
  } })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].requisitionId, null)
  assert.equal(jobs[0].sourceNativePostingId, jobs[0].sourceNativeRecord.id)
  assert.equal(jobs[0].jobId, jobs[0].sourceNativeRecord.id)
  assert.equal(jobs.nativeCollectionEvidence.observedRecordCount, 31)
  assert.equal(jobs.nativeCollectionEvidence.observations.length, 31)
  assert.equal(jobs[0].sourceScopeComplete, false)
  assert.equal(jobs[0].lifecycleCleanupAllowed, false)
})
