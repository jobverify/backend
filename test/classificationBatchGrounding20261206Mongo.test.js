import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';
import { refreshJobBatchEligibility } from '../scripts/lib/batchEligibilityPhase.js';
import { batchEligibilityInput } from '../src/services/jobBatchEligibility.js';
import { batchHash } from '../src/utils/jobBatchEligibility.js';

process.env.MONGO_URI = 'mongodb://127.0.0.1:1/batch-grounding-regression-guard';
const now = new Date('2026-12-06T00:00:00+05:30');

test('the policy upgrade refreshes cached mixed ranges instead of retaining missing cohorts', { timeout: 60000 }, async t => {
  const mongo = await MongoMemoryServer.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  const saved = await Job.create({ title: 'Engineer', company: 'Batch Grounding Regression', status: 'active',
    fingerprint: 'mixed-range-cache-20261206',
    sourceDescription: 'Graduates from 2021 to 2023 and 2025 are eligible.',
    eligibleBatches: [2021, 2022, 2023], eligibleBatchRange: null, eligibleBatchesProvenance: 'source',
    batchEligibility: { basis: 'source_text' } });
  const input = batchEligibilityInput(saved.toObject(), { now });
  const inputHash = batchHash({ sourceHash: input.sourceHash, jobType: input.jobType, profile: input.profile,
    anchorYear: input.anchorYear, nativeYears: input.nativeYears, nativeMaximum: input.nativeMaximum,
    version: 'academic-batches-v4' });
  await Job.updateOne({ _id: saved._id }, { $set: { batchEligibility: {
    version: 'academic-batches-v4', inputHash, sourceHash: input.sourceHash, mode: 'policy', status: 'explicit',
    basis: 'source_text', result: { eligibleBatches: [2021, 2022, 2023], eligibleBatchRange: null, eligibleBatchesProvenance: 'source' },
  } } });
  const options = { mode: 'policy', now: () => now,
    extractorFactory: () => assert.fail('a clear mixed cohort list does not require model execution') };
  const result = await refreshJobBatchEligibility(options);
  assert.equal(result.cached, 0);
  assert.equal(result.failed, 0);
  assert.equal(result.explicit, 1);
  const refreshed = await Job.findById(saved._id).lean();
  assert.deepEqual(refreshed.eligibleBatches, [2021, 2022, 2023, 2025]);
  assert.equal(refreshed.eligibleBatchesProvenance, 'source');
  assert.equal((await refreshJobBatchEligibility(options)).cached, 1);
});
