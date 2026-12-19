import assert from 'node:assert/strict';
import test from 'node:test';
import Job from '../src/models/Job.js';
import { readHiringSnapshot } from '../src/services/hiringObservationService.js';
import { buildJobFilterConditions } from '../src/services/jobFilterMatcher.js';

const now = new Date('2026-12-19T06:00:00Z');

test('experience counts use the same year queries as the job filter within the inventory facet', async t => {
  let pipeline;
  t.mock.method(Job, 'aggregate', stages => {
    pipeline = stages;
    return { exec: async () => [] };
  });
  await readHiringSnapshot({ experiencedJobsEnabled: false }, now);
  const facets = pipeline.find(stage => stage.$facet).$facet;
  for (const value of ['0', '1', '10', 'unspecified']) {
    assert.deepEqual(facets[`experience_${value}`], [
      { $match: buildJobFilterConditions({ experienceYear: value }) }, { $count: 'count' },
    ]);
  }
  assert.deepEqual(facets.totals, [{ $count: 'count' }]);
  for (const year of [11, 12, 13, 14, 15]) assert.equal(facets[`experience_${year}`], undefined);
});

test('snapshot presents individual experience filter years in ascending order', async t => {
  t.mock.method(Job, 'aggregate', () => ({ exec: async () => [{
    totals: [{ count: 14 }],
    experience_5: [{ count: 2 }], experience_unspecified: [{ count: 1 }],
    experience_0: [{ count: 4 }], experience_15: [{ count: 1 }],
    experience_1: [{ count: 3 }], experience_3: [{ count: 2 }], experience_8: [{ count: 2 }],
  }] }));
  const snapshot = await readHiringSnapshot({}, now);
  assert.deepEqual(snapshot.experience, [
    { value: '0', label: '0 years', count: 4 },
    { value: '1', label: '1 year', count: 3 },
    { value: '3', label: '3 years', count: 2 },
    { value: '5', label: '5 years', count: 2 },
    { value: '8', label: '8 years', count: 2 },
    { value: 'unspecified', label: 'No experience specified', count: 1 },
  ]);
  assert.equal(snapshot.experience.reduce((sum, row) => sum + row.count, 0), snapshot.totalJobs);
});

test('experience counts preserve jobs matching multiple year filters', async t => {
  t.mock.method(Job, 'aggregate', () => ({ exec: async () => [{
    totals: [{ count: 2 }],
    experience_0: [{ count: 1 }], experience_1: [{ count: 2 }], experience_2: [{ count: 1 }],
  }] }));
  const snapshot = await readHiringSnapshot({}, now);
  assert.deepEqual(snapshot.experience, [
    { value: '0', label: '0 years', count: 1 },
    { value: '1', label: '1 year', count: 2 },
    { value: '2', label: '2 years', count: 1 },
  ]);
});

test('an empty inventory has no experience bars', async t => {
  t.mock.method(Job, 'aggregate', () => ({ exec: async () => [] }));
  const snapshot = await readHiringSnapshot({}, now);
  assert.equal(snapshot.totalJobs, 0);
  assert.deepEqual(snapshot.experience, []);
});
