import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';
import { refreshJobBatchEligibility } from '../scripts/lib/batchEligibilityPhase.js';
import { batchEligibilityInput } from '../src/services/jobBatchEligibility.js';
import { batchHash } from '../src/utils/jobBatchEligibility.js';
import { batchExtractionChunks, extractBatchChunk, validateBatchExtraction } from '../src/services/batchEligibilityExtraction.js';

process.env.MONGO_URI = 'mongodb://127.0.0.1:1/classification-batch-regression-guard';
const { jobs, referenceDate } = JSON.parse(gunzipSync(readFileSync(
  new URL('./test-data/classificationBatchFailures20261205.json.gz', import.meta.url))));
const now = new Date(referenceDate);

test('the repaired batch phase saves all eleven outcomes and refreshes old cohort caches', { timeout: 60000 }, async t => {
  const mongo = await MongoMemoryServer.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  await Job.insertMany(jobs.map(job => ({ ...job, status: 'active', fingerprint: `batch-20261205-${job._id}` })));

  const legacy = await Job.findOne({ company: 'Syncfusion' }).lean();
  const input = batchEligibilityInput(legacy, { now });
  const inputHash = batchHash({ sourceHash: input.sourceHash, jobType: input.jobType, profile: input.profile,
    anchorYear: input.anchorYear, nativeYears: input.nativeYears, nativeMaximum: input.nativeMaximum,
    version: 'academic-batches-v3' });
  await Job.updateOne({ _id: legacy._id }, { $set: { batchEligibility: {
    version: 'academic-batches-v3', inputHash, sourceHash: input.sourceHash, mode: 'policy', status: 'unknown',
    basis: 'not_stated', result: { eligibleBatches: [], eligibleBatchRange: null, eligibleBatchesProvenance: null },
  } } });

  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const facts = JSON.parse(JSON.parse(options.body).messages[1].content);
    const fact = facts.find(fact => fact.text.includes('graduate by June 2023'));
    assert.ok(fact, 'unrelated source dates must not invoke a model');
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ years: [2023], maximumYear: null, sourceIds: [fact.id] }),
    } }] });
  });
  const rows = [];
  const result = await refreshJobBatchEligibility({ mode: 'policy', now: () => now, onResult: row => rows.push(row),
    extractorFactory: async () => ({ async extract({ text }) {
      const combined = { status: 'not_stated', graduationYears: [], graduationMaxYear: null,
        graduationEvidence: [], experienceRanges: [] };
      for (const chunk of batchExtractionChunks(text)) {
        const value = validateBatchExtraction(await extractBatchChunk({ endpoint: 'http://mock.test' }, chunk, {}), text);
        if (value.status === 'supported') combined.status = 'supported';
        combined.graduationYears.push(...value.graduationYears);
        combined.graduationEvidence.push(...value.graduationEvidence);
        combined.experienceRanges.push(...value.experienceRanges);
      }
      return validateBatchExtraction(combined, text);
    } }),
  });
  assert.equal(result.assigned, 11);
  assert.equal(result.failed, 0);
  assert.equal(result.pending, 0);
  assert.equal(result.cached, 0);
  assert.equal(result.explicit, 6);
  assert.equal(result.inferred, 4);
  assert.equal(result.unknown, 1);
  assert.equal(rows.length, 11);
  for (const job of await Job.find().lean()) {
    assert.ok(['explicit', 'inferred', 'unknown'].includes(job.batchEligibility.status), job.title);
    assert.equal(job.classification, undefined, 'the batch phase must preserve job classifications');
    if (job.company === 'Syncfusion') assert.deepEqual(job.eligibleBatches, [2021, 2022, 2023]);
    if (job.company === 'Volvo Group') assert.deepEqual(job.eligibleBatches, [2027]);
    if (job.company === 'Zycus Infotech') assert.deepEqual(job.eligibleBatches, [2026]);
    if (job.company === 'V2soft') assert.deepEqual(job.eligibleBatches, []);
  }
  const repeated = await refreshJobBatchEligibility({ mode: 'policy', now: () => now,
    extractorFactory: () => assert.fail('unchanged completed outcomes must be cached') });
  assert.equal(repeated.cached, 11);
  assert.equal(repeated.failed, 0);
});
