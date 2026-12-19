import assert from 'node:assert/strict';
import test from 'node:test';

const policy = await import('../src/services/autoApplyAnswers.js').catch(() => ({}));
const field = (key, label, kind = 'text', required = true, options = []) => ({ key, label, kind, required, options, maxLength: 5000 });
const details = { name: 'Ada Example', firstName: 'Ada', lastName: 'Example', email: 'ada@example.test', phone: '+919876543210', location: 'Bengaluru', linkedin: 'https://www.linkedin.com/in/ada', website: '' };

test('application profiles validate user-provided contact data and bound stored answers', () => {
  assert.equal(typeof policy.normalizeAutoApplyProfile, 'function');
  const profile = policy.normalizeAutoApplyProfile({ details: { ...details, name: ' Ada Example ' }, savedAnswers: [] });
  assert.equal(profile.details.name, 'Ada Example');
  for (const input of [
    { details: { ...details, email: 'not-an-email' } },
    { details: { ...details, linkedin: 'javascript:alert(1)' } },
    { details: { ...details, password: 'do-not-store' } },
    { details, savedAnswers: Array.from({ length: 51 }, () => ({})) },
  ]) assert.throws(() => policy.normalizeAutoApplyProfile(input), error => error.statusCode === 400);
});

test('known contact fields are filled while unknown required answers pause the job', () => {
  assert.equal(typeof policy.resolveAutoApplyAnswers, 'function');
  const manifest = { fields: [field('first', 'First name'), field('last', 'Last Name'), field('email', 'Email', 'email'), field('phone', 'Phone number', 'tel'), field('why', 'Why this employer?', 'textarea'), field('optional', 'Other information', 'textarea', false), field('resume', 'Resume', 'file')] };
  const result = policy.resolveAutoApplyAnswers(manifest, { details, savedAnswers: [] }, 'lever');
  assert.deepEqual(result.answers, { first: 'Ada', last: 'Example', email: 'ada@example.test', phone: '+919876543210', why: '', optional: '' });
  assert.deepEqual(result.missing, ['why']);
  assert.equal(result.ready, false);
  assert.equal(policy.resolveAutoApplyAnswers({ fields: manifest.fields.filter(item => item.key !== 'why') }, { details }, 'lever').ready, true);
});

test('saved screening answers require the same provider, question, input kind and options', () => {
  assert.equal(typeof policy.resolveAutoApplyAnswers, 'function');
  const options = [{ label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }];
  const manifest = { fields: [field('sponsor', 'Do you require sponsorship?', 'select', true, options)] };
  const saved = { provider: 'lever', question: 'Do you require sponsorship?', kind: 'select', options, value: 'no' };
  const snapshot = { details, savedAnswers: [saved] };
  assert.equal(policy.resolveAutoApplyAnswers(manifest, snapshot, 'lever').answers.sponsor, 'no');
  assert.equal(policy.resolveAutoApplyAnswers(manifest, snapshot, 'greenhouse').ready, false);
  for (const changed of [
    { ...saved, question: 'Are you authorized to work?' },
    { ...saved, kind: 'radio' },
    { ...saved, options: [{ label: 'Yes', value: 'no' }, { label: 'No', value: 'yes' }] },
  ]) assert.equal(policy.resolveAutoApplyAnswers(manifest, { details, savedAnswers: [changed] }, 'lever').ready, false);
});

test('remembered answers retain explicit refusals and never invent consent from employer defaults', () => {
  assert.equal(typeof policy.savedAutoApplyAnswers, 'function');
  const manifest = { fields: [field('name', 'Full name'), field('consent', 'Contact me about future jobs', 'checkbox', false), field('required', 'I accept the employer terms', 'checkbox'), field('extra', 'Additional information', 'textarea', false)] };
  const savedAnswers = policy.savedAutoApplyAnswers(manifest, { name: details.name, consent: false, required: true, extra: '' }, 'lever');
  assert.equal(savedAnswers.some(item => item.question === 'Full name'), false);
  assert.equal(savedAnswers.find(item => item.question === 'Contact me about future jobs').value, false);
  const result = policy.resolveAutoApplyAnswers(manifest, { details, savedAnswers }, 'lever');
  assert.equal(result.answers.consent, false);
  assert.equal(result.answers.required, true);
  assert.equal(policy.resolveAutoApplyAnswers(manifest, { details, savedAnswers: [] }, 'lever').ready, false);
});

test('employer-specific screening answers cannot leak into another employer application', () => {
  const manifest = { fields: [field('why', 'Why this employer?', 'textarea')] };
  const savedAnswers = policy.savedAutoApplyAnswers(manifest, { why: 'I use Example products.' }, 'lever', 'jobs.lever.co/example');
  assert.equal(policy.resolveAutoApplyAnswers(manifest, { details, savedAnswers }, 'lever', 'jobs.lever.co/example').ready, true);
  assert.equal(policy.resolveAutoApplyAnswers(manifest, { details, savedAnswers }, 'lever', 'jobs.lever.co/another').ready, false);
});
