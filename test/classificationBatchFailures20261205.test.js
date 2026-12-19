import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { batchEligibilityInput, resolveBatchEligibility } from '../src/services/jobBatchEligibility.js';
import { hasGraduationYearEvidence } from '../src/utils/jobBatchEligibility.js';
import { batchEvidenceFacts, batchExtractionChunks, extractBatchChunk, validateBatchExtraction } from '../src/services/batchEligibilityExtraction.js';

const { jobs, referenceDate } = JSON.parse(gunzipSync(readFileSync(
  new URL('./test-data/classificationBatchFailures20261205.json.gz', import.meta.url))));
const now = new Date(referenceDate);
const abstention = { status: 'not_stated', graduationYears: [], graduationMaxYear: null,
  graduationEvidence: [], experienceRanges: [] };
const graduation = (evidence, years) => ({ ...abstention, status: 'supported',
  graduationYears: years, graduationEvidence: [evidence] });

test('between-cohort validation accepts interior years without inventing list members', () => {
  const evidence = 'Graduates between 2021 and 2023 with a minimum of 60% in all academics.';
  assert.deepEqual(validateBatchExtraction(graduation(evidence, [2021, 2022, 2023]), evidence).graduationYears,
    [2021, 2022, 2023]);
  assert.throws(() => validateBatchExtraction(graduation(evidence, [2024]), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
  const list = 'Graduates from 2021 and 2023 are eligible.';
  assert.throws(() => validateBatchExtraction(graduation(list, [2022]), list), { code: 'INVALID_BATCH_EXTRACTION' });
});

test('a graduation quote cannot borrow an interval from an internship requirement', () => {
  const evidence = 'Applicants must graduate by June 2024 and have completed an internship between 2020 and 2022.';
  assert.throws(() => validateBatchExtraction(graduation(evidence, [2021]), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
  assert.deepEqual(validateBatchExtraction(graduation(evidence, [2024]), evidence).graduationYears, [2024]);
});

test('the four archived Syncfusion cohort ranges resolve before model extraction', () => {
  for (const job of jobs.filter(job => job.company === 'Syncfusion')) {
    const result = resolveBatchEligibility(batchEligibilityInput(job, { now }));
    assert.equal(result.status, 'explicit', job.title);
    assert.deepEqual(result.eligibleBatches, [2021, 2022, 2023], job.title);
    assert.equal(result.eligibleBatchesProvenance, 'source');
  }
});

test('processing batches, walk-in dates, legislation and embedded metadata are not graduation cohorts', () => {
  for (const job of jobs.filter(job => ['Amazon', 'V2soft', 'Volvo Group', 'Egis Group'].includes(job.company))) {
    const text = batchEligibilityInput(job, { now }).text;
    for (const chunk of batchExtractionChunks(text)) for (const fact of batchEvidenceFacts(chunk)) {
      assert.equal(hasGraduationYearEvidence(fact.text), false, `${job.company}: ${fact.text}`);
    }
  }
});

test('false cohort dates cannot pass source validation even when quoted verbatim', () => {
  for (const [text, years] of [
    ['The Apprentices Act, 1961 (amended in 1973) offers engineering graduates practical training.', [1961, 1973]],
    ['Move batch processing to streaming and onboard businesses in 2026.', [2026]],
    ['Walk-in on 19 Dec 2021. Use Spring Batch.', [2021]],
    ['Graduate Degree in Electronics Engineering {"datePosted":"2026-02-10"}', [2026]],
  ]) {
    assert.throws(() => validateBatchExtraction(graduation(text, years), text), { code: 'INVALID_BATCH_EXTRACTION' });
  }
});

test('graduation date headings and completion requirements still block category defaults', () => {
  for (const text of ['Graduation date: May 2024.', 'Expected graduation: May 2024.', 'Graduation must be completed by June 2024.',
    'Candidates graduating during May 2024 are eligible.']) {
    const input = batchEligibilityInput({ title: 'Engineering Intern', sourceDescription: text }, { now });
    assert.equal(resolveBatchEligibility(input).needsExtraction, true, text);
    assert.equal(resolveBatchEligibility(input, abstention).status, 'unknown', text);
    assert.deepEqual(validateBatchExtraction(graduation(text, [2024]), text).graduationYears, [2024]);
  }
});

test('the archived engineering-graduate cohort resolves independently of walk-in details', () => {
  const job = jobs.find(job => job.company === 'Zycus Infotech');
  const result = resolveBatchEligibility(batchEligibilityInput(job, { now }));
  assert.equal(result.status, 'explicit');
  assert.deepEqual(result.eligibleBatches, [2026]);
});

test('bullet-separated graduation evidence stays within the existing quote limit', async t => {
  const job = jobs.find(job => job.company === 'Bain & Company');
  const text = batchEligibilityInput(job, { now }).text;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const facts = JSON.parse(JSON.parse(options.body).messages[1].content);
    const fact = facts.find(fact => fact.text.includes('graduate by June 2023'));
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ years: [2023], maximumYear: null, sourceIds: [fact.id] }),
    } }] });
  });
  const value = validateBatchExtraction(await extractBatchChunk({ endpoint: 'http://mock.test' }, text, {}), text);
  assert.deepEqual(value.graduationYears, [2023]);
  assert.deepEqual(value.graduationEvidence, ['Must be a 3rd year on track to graduate by June 2023']);
});

test('ambiguous, excluded and reversed cohort ranges still require conservative resolution', () => {
  for (const text of ['Graduates between 2021 and 2023 are not eligible.',
    'Graduates between 2023 and 2021 are eligible.', 'Graduates between 1900 and 2199 are eligible.',
    'Graduates between May 2021 and June 2023 are eligible.', 'Graduates between 2021 are eligible.',
    'Graduates between 2021 or 2023 are eligible.', 'Graduates between 2021 and 2023 or 2025 are eligible.']) {
    const input = batchEligibilityInput({ title: 'Engineer', sourceDescription: text }, { now });
    assert.equal(resolveBatchEligibility(input).needsExtraction, true, text);
    assert.equal(resolveBatchEligibility(input, abstention).status, 'unknown', text);
  }
});

test('splitting bullets preserves preference and exclusion headings', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('optional or excluded cohorts must not invoke extraction'));
  for (const text of ['Preferred skills: \u2022 2024 graduates \u2022 Experience with Python',
    'Optional education: \u00b7 2024 graduates \u00b7 A master degree',
    'Not eligible: * 2024 graduates * 2025 graduates', 'Preferred: * 2024 graduates',
    'Optional: * 2024 graduates', 'Desirable: * 2024 graduates', 'Excluded: * 2024 graduates']) {
    const value = await extractBatchChunk({ endpoint: 'http://mock.test' }, text, {});
    assert.deepEqual(value, /^(?:Not eligible|Excluded):/.test(text) ? { ...abstention, status: 'conflicting' } : abstention, text);
  }
});

test('deterministic cohort resolution preserves excluded constraints across sections', () => {
  for (const text of ['Not eligible:\nGraduates between 2021 and 2023', 'Excluded:\n2026 Engineering Graduates']) {
    const input = batchEligibilityInput({ title: 'Engineering Intern', sourceDescription: text }, { now });
    const result = resolveBatchEligibility(input);
    assert.equal(result.needsExtraction, true, text);
    assert.equal(resolveBatchEligibility(input, abstention).status, 'unknown', text);
    const mixed = resolveBatchEligibility(batchEligibilityInput({ title: 'Engineering Intern',
      sourceDescription: `${text}\nRequired qualifications:\n2025 graduates are eligible.` }, { now }));
    assert.equal(mixed.needsExtraction, true, 'mixed inclusion and exclusion constraints require source interpretation');
  }
});

test('a required cohort cannot override an exclusion of the same year', () => {
  const text = 'Not eligible:\n2023 graduates\nRequired qualifications:\n2023 graduates are eligible.';
  const input = batchEligibilityInput({ title: 'Engineering Intern', sourceDescription: text }, { now });
  assert.equal(resolveBatchEligibility(input).needsExtraction, true);
  assert.equal(resolveBatchEligibility(input, abstention).status, 'unknown');
});

test('extraction cannot publish positive cohorts while discarding excluded cohorts', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('mixed cohort exclusions must remain unresolved'));
  const text = 'Excluded:\n2023 graduates\nRequired qualifications:\n2023 graduates are eligible.';
  const value = await extractBatchChunk({ endpoint: 'http://mock.test' }, text, {});
  assert.equal(value.status, 'conflicting');
  const input = batchEligibilityInput({ title: 'Engineering Intern', sourceDescription: text }, { now });
  assert.equal(resolveBatchEligibility(input, value).status, 'unknown');
});

test('all eleven archived inputs reach a valid batch outcome using only a mocked response', async t => {
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body);
    const facts = JSON.parse(body.messages[1].content);
    const fact = facts.find(fact => fact.text.includes('graduate by June 2023'));
    assert.ok(fact, 'only the genuine calendar-qualified graduation clause should need a response');
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ years: [2023], maximumYear: null, sourceIds: [fact.id] }),
    } }] });
  });
  for (const job of jobs) {
    const input = batchEligibilityInput(job, { now });
    let result = resolveBatchEligibility(input);
    if (result.needsExtraction) {
      const combined = { ...abstention, graduationYears: [], graduationEvidence: [], experienceRanges: [] };
      for (const chunk of batchExtractionChunks(input.text)) {
        const value = validateBatchExtraction(await extractBatchChunk({ endpoint: 'http://mock.test' }, chunk, {}), input.text);
        if (value.status === 'supported') combined.status = 'supported';
        combined.graduationYears.push(...value.graduationYears);
        combined.graduationEvidence.push(...value.graduationEvidence);
        combined.experienceRanges.push(...value.experienceRanges);
      }
      result = resolveBatchEligibility(input, validateBatchExtraction(combined, input.text));
    }
    assert.ok(['explicit', 'inferred', 'unknown'].includes(result.status), job.title);
    if (job.company === 'V2soft') assert.equal(result.status, 'unknown');
    if (job.company === 'Volvo Group') assert.deepEqual(result.eligibleBatches, [2027]);
  }
});
