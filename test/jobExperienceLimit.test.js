import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIFICATION_POLICY } from '../src/services/jobClassificationPolicy.js';
import { jobMatchesSavedFilters } from '../src/services/jobFilterMatcher.js';
import { jobMatchesBroadcastFilters } from '../src/services/telegramBroadcastSettingsService.js';
import { resolvePostScrapeClassification } from '../src/services/postScrapeClassification.js';

test('personal alerts and match-all broadcasts exclude higher requirements while retaining overlapping ranges', () => {
  for (const [minimumYears, experienceYears, eligible] of [
    [10, [10], true], [8, [8, 9, 10, 11, 12, 13, 14, 15], true],
    [12, [12, 13, 14, 15], false], [10.5, [11], false],
    [null, [11, 12], false], [null, [10, 11], true], [null, [], true],
  ]) {
    const job = { company: 'Limit Fixture', jobType: 'Full-time Experienced', experienceYears: [15],
      classification: { authoritative: true, mode: 'policy', status: 'accepted', policyVersion: CLASSIFICATION_POLICY.version,
        resolved: { jobType: 'Full-time Experienced', experienceProfile: { minimumYears }, experienceYears } } };
    assert.equal(jobMatchesSavedFilters({ job, filters: { company: ['Limit Fixture'] } }), eligible, String(minimumYears));
    assert.equal(jobMatchesBroadcastFilters(job, { matchAll: true }), eligible, String(minimumYears));
    assert.equal(jobMatchesBroadcastFilters(job, { filters: { company: ['Limit Fixture'] } }), eligible, String(minimumYears));
  }
});

test('employer requirements take precedence over cohort and internship experience defaults', () => {
  const prediction = { modelLabel: 'Full-time Experienced', fullDescriptionCovered: true, windows: 1,
    scores: { 'Full-time Experienced': .97, 'Full-time Fresher': .01, Intern: .01, Contract: .01 } };
  for (const [title, description, cohorts, eligible] of [
    ['Senior Software Engineer', 'A full-time role requiring 8–15 years of professional experience.', [2015], true],
    ['Software Engineer', 'A full-time role developing reliable software services.', [2010], true],
    ['Engineering Intern', 'An internship requiring at least 12 years of professional experience.', [], false],
    ['Software Engineer', 'A full-time role requiring at least 12 years of professional experience.', [2026], false],
    ['Software Engineer', 'Work Experience: Freshers or 12-15 years of experience in software engineering. Build and maintain reliable production services.', [], true],
  ]) {
    const source = { title, company: 'Limit Fixture', sourceDescription: description,
      eligibleBatches: cohorts, eligibleBatchesProvenance: 'source' };
    const classification = resolvePostScrapeClassification(source, prediction, { mode: 'policy', now: new Date('2026-12-19T06:00:00Z') });
    const job = { ...source, ...classification.resolved, classification };
    assert.equal(jobMatchesSavedFilters({ job, filters: { company: ['Limit Fixture'] }, ignoreProfileEligibility: true }), eligible, title + ': ' + description);
    assert.equal(jobMatchesBroadcastFilters(job, { matchAll: true }), eligible, title + ': ' + description);
  }
});
