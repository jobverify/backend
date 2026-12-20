import assert from 'node:assert/strict';
import test from 'node:test';
import { finalizeClassificationRun } from '../src/services/classificationRunCompletion.js';

test('successful policy handoff refreshes every available company after job cleanup', async () => {
  const steps = [];
  const jobFilter = { firstSeenPipelineId: 'new-jobs-only' };
  const result = await finalizeClassificationRun({ completed: 2, cached: 5 }, {
    mode: 'policy', jobFilter,
    cleanupExperience: async summary => { steps.push('cleanup'); return { ...summary, experienceCleanup: { deletedCount: 1 } }; },
    refreshCompanies: async options => { steps.push('companies'); assert.equal(options.jobFilter, undefined); return { totalCompanies: 20, classifiedCompanies: 19, unclassifiedCompanies: 1 }; },
  });
  assert.deepEqual(steps, ['cleanup', 'companies']);
  assert.equal(result.companyClassification.totalCompanies, 20);
  assert.equal(result.companyClassification.classifiedCompanies, 19);
  assert.equal(result.experienceCleanup.deletedCount, 1);
});

test('shadow, failed, cancelled, and individual shard runs never publish company profiles', async () => {
  for (const [summary, options] of [
    [{}, { mode: 'shadow' }], [{ errorType: 'MongoServerError' }, { mode: 'policy' }],
    [{}, { mode: 'policy', exitCode: 1 }], [{ cancelled: true }, { mode: 'policy' }],
    [{}, { mode: 'policy', shardCount: 4 }],
    [{}, { mode: 'policy', signal: AbortSignal.abort() }],
  ]) {
    const result = await finalizeClassificationRun(summary, { ...options,
      cleanupExperience: () => assert.fail('incomplete run must not finalize'),
      refreshCompanies: () => assert.fail('incomplete run must not publish'),
    });
    assert.deepEqual(result, summary);
  }
});

test('normal job-budget stops still refresh currently available companies and database failures propagate', async () => {
  const result = await finalizeClassificationRun({ budgetExhausted: true }, { mode: 'policy',
    cleanupExperience: async summary => summary, refreshCompanies: async () => ({ totalCompanies: 3 }),
  });
  assert.equal(result.companyClassification.totalCompanies, 3);
  await assert.rejects(() => finalizeClassificationRun({}, { mode: 'policy', cleanupExperience: async summary => summary,
    refreshCompanies: async () => { throw new Error('database unavailable'); },
  }), /database unavailable/);
});
