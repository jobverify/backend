import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';
import { CLASSIFICATION_POLICY } from '../src/services/jobClassificationPolicy.js';
import { applyPublicJobVisibility } from '../src/utils/publicJobVisibility.js';
import { resolvePostScrapeClassification } from '../src/services/postScrapeClassification.js';

const fixture = (name, minimumYears, years, extra = {}) => ({
  fingerprint: name, title: 'Software Engineer', company: 'Experience Fixture', source: 'experience-fixture',
  status: 'active', city: 'Bangalore', country: 'India', isPublicIndia: true,
  sourceDescription: 'Build and maintain production software. Work with the engineering team to deliver reliable services.',
  jobType: 'Full-time Experienced', experienceProfile: { minimumYears }, experienceYears: years,
  classification: { authoritative: true, complete: true, mode: 'policy', status: 'accepted',
    policyVersion: CLASSIFICATION_POLICY.version, resolved: { jobType: 'Full-time Experienced',
      experienceProfile: { minimumYears }, experienceYears: years } },
  postClassification: { status: 'completed', mode: 'policy' }, ...extra,
});

test('public inventory and post-classification cleanup preserve every role accepting ten years or less', { timeout: 60000 }, async t => {
  const mongo = await MongoMemoryServer.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  await mongoose.connect(mongo.getUri());
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  const fixtures = [
    fixture('ten', 10, [10]), fixture('eight-to-fifteen', 8, [8, 9, 10, 11, 12, 13, 14, 15]),
    fixture('fresher-alternative', 0, [0, 1, 2, 12]), fixture('unknown', null, []),
    fixture('unknown-minimum-overlap', null, [10, 11, 12]),
    ...[11, 12, 13, 14, 15, 20].map(year => fixture(`high-${year}`, year, [year])),
    fixture('fractional', 10.5, [11]), fixture('unknown-minimum-high', null, [11, 12, 13]),
    fixture('stale-legacy', 8, [8, 9, 10], { experienceProfile: { minimumYears: 15 }, experienceYears: [15] }),
    fixture('pending-high', 12, [12], { postClassification: { status: 'pending', mode: 'policy' } }),
    fixture('processing-high', 12, [12], { postClassification: { status: 'processing', mode: 'policy' } }),
    fixture('failed-high', 12, [12], { postClassification: { status: 'failed', mode: 'policy' } }),
    fixture('shadow-high', 12, [12], { postClassification: { status: 'completed', mode: 'shadow' } }),
    fixture('other-source-high', 12, [12], { source: 'other-source' }),
  ];
  const prediction = { modelLabel: 'Full-time Experienced', fullDescriptionCovered: true, windows: 1,
    scores: { 'Full-time Experienced': .97, 'Full-time Fresher': .01, Intern: .01, Contract: .01 } };
  for (const [name, title, description, cohorts] of [
    ['cohort-overlap', 'Senior Software Engineer', 'A full-time role requiring 8–15 years of professional experience.', [2015]],
    ['cohort-only', 'Software Engineer', 'A full-time role developing reliable software services.', [2010]],
    ['intern-high', 'Engineering Intern', 'An internship requiring at least 12 years of professional experience.', []],
    ['recent-cohort-high', 'Software Engineer', 'A full-time role requiring at least 12 years of professional experience.', [2026]],
    ['explicit-fresher-alternative', 'Software Engineer', 'Work Experience: Freshers or 12-15 years of experience in software engineering. Build and maintain reliable production services.', []],
  ]) {
    const source = { ...fixture(name, null, []), title, sourceDescription: description,
      eligibleBatches: cohorts, eligibleBatchesProvenance: 'source' };
    const classification = resolvePostScrapeClassification(source, prediction, { mode: 'policy', now: new Date('2026-12-19T06:00:00Z') });
    fixtures.push({ ...source, ...classification.resolved, classification });
  }
  await Job.collection.insertMany(fixtures);

  await t.test('all public queries exclude higher requirements and trust classified alternatives', async () => {
    const visible = await Job.find(applyPublicJobVisibility({ status: 'active' })).select('fingerprint').lean();
    assert.deepEqual(visible.map(job => job.fingerprint).sort(), [
      'ten', 'eight-to-fifteen', 'fresher-alternative', 'unknown', 'unknown-minimum-overlap', 'stale-legacy', 'cohort-overlap', 'cohort-only', 'explicit-fresher-alternative',
    ].sort());
  });

  await t.test('cleanup waits for a successful policy run and never changes in-flight or shadow records', async () => {
    const { finalizeClassificationExperience } = await import('../src/services/classifiedJobExperienceCleanup.js');
    const summary = { completed: 10 };
    const options = { mode: 'policy', jobFilter: { source: 'experience-fixture' } };
    for (const extra of [
      { mode: 'shadow' }, { exitCode: 1 }, { cancelled: true }, { missingShards: [3] }, { budgetExhausted: true },
    ]) {
      const { mode, exitCode, ...progress } = extra;
      await finalizeClassificationExperience({ ...summary, ...progress }, { ...options,
        ...(mode ? { mode } : {}), ...(exitCode ? { exitCode } : {}) });
      assert.equal(await Job.countDocuments({ fingerprint: 'high-12' }), 1);
    }
    const result = await finalizeClassificationExperience(summary, options);
    assert.equal(result.experienceCleanup.deletedCount, 10);
    const remaining = await Job.find({}).select('fingerprint').lean();
    assert.deepEqual(remaining.map(job => job.fingerprint).sort(), [
      'ten', 'eight-to-fifteen', 'fresher-alternative', 'unknown', 'unknown-minimum-overlap', 'stale-legacy', 'cohort-overlap', 'cohort-only', 'explicit-fresher-alternative',
      'pending-high', 'processing-high', 'failed-high', 'shadow-high', 'other-source-high',
    ].sort());
    assert.equal((await finalizeClassificationExperience(summary, options)).experienceCleanup.deletedCount, 0);
  });
});
