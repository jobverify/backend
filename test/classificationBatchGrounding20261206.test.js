import assert from 'node:assert/strict';
import test from 'node:test';
import { batchEligibilityInput, resolveBatchEligibility } from '../src/services/jobBatchEligibility.js';
import { validateBatchExtraction } from '../src/services/batchEligibilityExtraction.js';

const now = new Date('2026-12-06T00:00:00+05:30');
const supported = { status: 'supported', graduationYears: [], graduationMaxYear: null,
  graduationEvidence: [], experienceRanges: [] };
const graduation = (evidence, years, maximum = null) => ({ ...supported, graduationYears: years,
  graduationMaxYear: maximum, graduationEvidence: [evidence] });
const experience = (evidence, minimumYears, maximumYears = null) => ({ ...supported, experienceRanges: [
  { minimumYears, maximumYears, isOpenEnded: maximumYears === null, alternative: false, evidence },
] });

test('mixed graduation ranges and lists preserve every explicitly eligible cohort', () => {
  for (const [description, years] of [
    ['Graduates from 2021 to 2023 and 2025 are eligible.', [2021, 2022, 2023, 2025]],
    ['Graduates from 2021-2023 and 2025-2026 are eligible.', [2021, 2022, 2023, 2025, 2026]],
    ['2020, 2022-2024 or 2026 graduates are eligible.', [2020, 2022, 2023, 2024, 2026]],
  ]) {
    const result = resolveBatchEligibility(batchEligibilityInput({ title: 'Engineer', sourceDescription: description }, { now }));
    assert.equal(result.status, 'explicit', description);
    assert.deepEqual(result.eligibleBatches, years, description);
  }
});

test('reversed or malformed mixed ranges do not publish a partially parsed cohort list', () => {
  for (const text of ['Graduates from 2021-2023 and 2026-2025 are eligible.',
    'Graduates from 2021-2023-2025 are eligible.', 'Graduates from 2021-2023 and 2025- are eligible.',
    'Graduates from 2021-2023 and 2025-202 are eligible.']) {
    const input = batchEligibilityInput({ title: 'Engineering Intern', sourceDescription: text }, { now });
    assert.equal(resolveBatchEligibility(input).needsExtraction, true, text);
  }
});

test('graduation extraction rejects unrelated literal dates in the same quote', () => {
  for (const [evidence, unrelated] of [
    ['Applicants must graduate in 2024; the vacancy was posted in 2026.', 2026],
    ['Applicants must graduate by June 2024 and have completed an internship between 2020 and 2022.', 2020],
    ['Applicants must graduate by June 2024 and have completed an internship between 2020 and 2022.', 2022],
    ['Graduates from 2024 are eligible; interviews begin in 2026.', 2026],
  ]) {
    assert.throws(() => validateBatchExtraction(graduation(evidence, [unrelated]), evidence), { code: 'INVALID_BATCH_EXTRACTION' }, evidence);
    assert.deepEqual(validateBatchExtraction(graduation(evidence, [2024]), evidence).graduationYears, [2024]);
  }
});

test('graduation intervals cannot come from unrelated dated experience', () => {
  const evidence = 'Candidates graduating in 2024 must have worked from 2020-2022.';
  assert.throws(() => validateBatchExtraction(graduation(evidence, [2021]), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
  assert.deepEqual(validateBatchExtraction(graduation(evidence, [2024]), evidence).graduationYears, [2024]);
});

test('source-bound graduation lists, ranges and calendar dates remain valid', () => {
  for (const [evidence, years] of [
    ['Graduates between 2021 and 2023 are eligible.', [2021, 2022, 2023]],
    ['Graduates from 2021 to 2023 and 2025 are eligible.', [2021, 2022, 2023, 2025]],
    ['Only 2024 and 2026 engineering graduates are eligible.', [2024, 2026]],
    ['Candidates must graduate on 15 May 2024.', [2024]],
    ['Students expected to graduate towards the end of 2024 are eligible.', [2024]],
    ['Expected graduation: May 2024.', [2024]],
    ['Graduation must be completed by June 2024.', [2024]],
    ['Candidates must graduate from an accredited university in May 2024.', [2024]],
    ['Candidates must graduate with a bachelor degree in computer science by May 2024.', [2024]],
    ['Candidates must graduate with a bachelor degree in Computer Science or Engineering by May 2024.', [2024]],
    ['Candidates must graduate with a bachelor degree in Computer Science and Engineering by May 2024.', [2024]],
    ['Graduation date: 05/2024.', [2024]],
  ]) assert.deepEqual(validateBatchExtraction(graduation(evidence, years), evidence).graduationYears, years, evidence);
});

test('calendar-qualified graduation intervals retain both endpoints and interior cohorts', () => {
  for (const [evidence, years] of [
    ['Candidates must graduate between May 2024 and June 2026.', [2024, 2025, 2026]],
    ['Candidates must graduate from May 2024 to June 2026.', [2024, 2025, 2026]],
    ['Candidates must graduate during the academic year 2024.', [2024]],
  ]) assert.deepEqual(validateBatchExtraction(graduation(evidence, years), evidence).graduationYears, years, evidence);
});

test('an open graduation maximum must be stated on the graduation constraint', () => {
  const evidence = 'Graduates from 2024 are eligible; interviews must occur prior to May 2026.';
  assert.throws(() => validateBatchExtraction(graduation(evidence, [], 2024), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
  const valid = 'Candidates graduating in 2024 or earlier are eligible.';
  assert.equal(validateBatchExtraction(graduation(valid, [], 2024), valid).graduationMaxYear, 2024);
});

test('experience extraction cannot use team sizes or other non-duration numbers', () => {
  for (const [evidence, minimum] of [
    ['At least 2 years of professional experience managing 10 engineers is required.', 10],
    ['Applicants need 3 years of professional experience on 24 projects.', 24],
    ['At least 2 years of professional experience: 10 engineers managed.', 10],
    ['2 or more years of professional experience: 10 engineers managed.', 10],
    ['2 and above years of professional experience: 10 engineers managed.', 10],
    ['2 and over years of professional experience: 10 engineers managed.', 10],
  ]) assert.throws(() => validateBatchExtraction(experience(evidence, minimum, minimum), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
  const valid = '2 or more years of professional experience: 10 engineers managed.';
  assert.equal(validateBatchExtraction(experience(valid, 2), valid).experienceRanges[0].minimumYears, 2);
});

test('institution wording cannot borrow the year of a separate requirement', () => {
  for (const evidence of [
    'Candidates must graduate from a university and have completed an internship by 2026.',
    'Candidates must graduate with a bachelor degree and attend interviews in 2026.',
  ]) assert.throws(() => validateBatchExtraction(graduation(evidence, [2026]), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
});

test('each experience duration keeps its own year or month unit', () => {
  const evidence = 'At least 3 years of professional experience, including 18 months in leadership.';
  assert.throws(() => validateBatchExtraction(experience(evidence, 0.25), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
  assert.throws(() => validateBatchExtraction(experience(evidence, 18), evidence), { code: 'INVALID_BATCH_EXTRACTION' });
  assert.equal(validateBatchExtraction(experience(evidence, 3), evidence).experienceRanges[0].minimumYears, 3);
  const months = 'At least 18 months of professional experience managing 20 projects.';
  assert.equal(validateBatchExtraction(experience(months, 1.5), months).experienceRanges[0].minimumYears, 1.5);
});

test('spelled-out plus durations retain an open experience minimum', () => {
  for (const [evidence, minimum] of [
    ['Applicants need 2 plus years of professional experience.', 2],
    ['Applicants need 18 plus months of professional experience.', 1.5],
  ]) {
    for (const maximum of [null, minimum]) {
      const result = validateBatchExtraction(experience(evidence, minimum, maximum), evidence).experienceRanges[0];
      assert.equal(result.minimumYears, minimum);
      assert.equal(result.maximumYears, null);
      assert.equal(result.isOpenEnded, true);
    }
  }
  const unrelated = 'Applicants need 2 years of professional experience plus benefits.';
  assert.throws(() => validateBatchExtraction(experience(unrelated, 2), unrelated), { code: 'INVALID_BATCH_EXTRACTION' });
});
