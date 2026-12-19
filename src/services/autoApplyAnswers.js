import { APIError } from '../middleware/errorHandler.js';
import { validEmail } from '../utils/validEmail.js';

export const AUTO_APPLY_CONTACT_LIMITS = Object.freeze({ name: 160, firstName: 80, lastName: 80, email: 254, phone: 40, location: 200, linkedin: 2048, website: 2048 });
export const MAX_SAVED_APPLICATION_ANSWERS = 50;
const kinds = new Set(['text', 'email', 'tel', 'url', 'number', 'textarea', 'select', 'radio', 'checkbox']);
const question = value => String(value || '').trim().replace(/\s+/g, ' ').replace(/\s*\*$/, '').toLowerCase();
const aliases = new Map([
  ['name', 'name'], ['full name', 'name'], ['your name', 'name'], ['your full name', 'name'],
  ['first name', 'firstName'], ['given name', 'firstName'], ['last name', 'lastName'], ['family name', 'lastName'], ['surname', 'lastName'],
  ['email', 'email'], ['e-mail', 'email'], ['email address', 'email'], ['e-mail address', 'email'],
  ['phone', 'phone'], ['phone number', 'phone'], ['mobile', 'phone'], ['mobile number', 'phone'],
  ['location', 'location'], ['current location', 'location'],
  ['linkedin', 'linkedin'], ['linkedin url', 'linkedin'], ['linkedin profile', 'linkedin'], ['linkedin profile url', 'linkedin'],
  ['website', 'website'], ['personal website', 'website'], ['portfolio', 'website'], ['portfolio url', 'website'],
]);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = message => { throw new APIError(400, message); };
const answerKey = answer => JSON.stringify([answer.provider, answer.employer || '', question(answer.question), answer.kind, answer.options || []]);

export function normalizeAutoApplyProfile(input) {
  if (!record(input) || Object.keys(input).some(key => !['details', 'savedAnswers'].includes(key)) || !record(input.details)) fail('Provide your application contact details.');
  if (Object.keys(input.details).some(key => !Object.hasOwn(AUTO_APPLY_CONTACT_LIMITS, key))) fail('The application profile contains an unknown field.');
  const details = {};
  for (const [key, limit] of Object.entries(AUTO_APPLY_CONTACT_LIMITS)) {
    const value = input.details[key] ?? '';
    if (typeof value !== 'string' || value.trim().length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) fail(`Provide a valid ${key}.`);
    details[key] = value.trim();
  }
  if (!details.name || !validEmail(details.email)) fail('Provide your name and a valid application email.');
  for (const key of ['linkedin', 'website']) {
    if (!details[key]) continue;
    try {
      const url = new URL(details[key]);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
    } catch { fail(`Provide a valid https link for ${key}.`); }
  }
  const inputAnswers = input.savedAnswers ?? [];
  if (!Array.isArray(inputAnswers) || inputAnswers.length > MAX_SAVED_APPLICATION_ANSWERS) fail(`Keep at most ${MAX_SAVED_APPLICATION_ANSWERS} saved screening answers.`);
  const seen = new Set();
  const savedAnswers = inputAnswers.map(answer => {
    if (!record(answer) || Object.keys(answer).some(key => !['provider', 'employer', 'question', 'kind', 'options', 'value'].includes(key))
      || !['lever', 'greenhouse'].includes(answer.provider) || typeof answer.question !== 'string' || !question(answer.question)
      || answer.question.length > 400 || !kinds.has(answer.kind)
      || (answer.employer !== undefined && (typeof answer.employer !== 'string' || answer.employer.length > 260))) fail('Provide a valid saved screening answer.');
    const options = answer.options ?? [];
    if (!Array.isArray(options) || options.length > 300 || options.some(option => !record(option)
      || Object.keys(option).some(key => !['label', 'value'].includes(key)) || typeof option.label !== 'string'
      || typeof option.value !== 'string' || option.label.length > 400 || option.value.length > 5000)) fail('Provide valid screening answer options.');
    if (!['select', 'radio'].includes(answer.kind) && options.length) fail('These screening answers do not accept options.');
    if (answer.kind === 'checkbox' ? typeof answer.value !== 'boolean' : typeof answer.value !== 'string' || answer.value.length > 5000) fail('Provide a valid screening answer value.');
    if (['select', 'radio'].includes(answer.kind) && answer.value && !options.some(option => option.value === answer.value)) fail('Choose a listed screening answer.');
    const normalized = { provider: answer.provider, employer: answer.employer || '', question: answer.question.trim(), kind: answer.kind,
      options: options.map(({ label, value }) => ({ label, value })), value: answer.value };
    const key = answerKey(normalized);
    if (seen.has(key)) fail('Remove duplicate saved screening questions.');
    seen.add(key);
    return normalized;
  });
  return { details, savedAnswers };
}

export function resolveAutoApplyAnswers(manifest, snapshot = {}, provider, employer = '') {
  const saved = new Map((snapshot.savedAnswers || []).map(answer => [answerKey(answer), answer.value]));
  const answers = {};
  const missing = [];
  for (const field of manifest?.fields || []) {
    if (field.kind === 'file') continue;
    const contact = aliases.get(question(field.label));
    const key = answerKey({ provider, employer, question: field.label, kind: field.kind, options: field.options || [] });
    let value = field.kind === 'checkbox' ? false : '';
    if (contact && ['text', 'email', 'tel', 'url', 'textarea'].includes(field.kind)) value = snapshot.details?.[contact] || '';
    else if (saved.has(key)) value = saved.get(key);
    answers[field.key] = value;
    if (field.required && (field.kind === 'checkbox' ? value !== true : typeof value !== 'string' || !value.trim())) missing.push(field.key);
  }
  return { answers, missing, ready: missing.length === 0 };
}

export function savedAutoApplyAnswers(manifest, answers, provider, employer = '') {
  return (manifest?.fields || []).filter(field => field.kind !== 'file' && !aliases.has(question(field.label))
    && (typeof answers[field.key] === 'boolean' || Boolean(answers[field.key]))).map(field => ({ provider, employer,
    question: field.label, kind: field.kind, options: field.options || [], value: answers[field.key] }));
}

export function mergeSavedAutoApplyAnswers(previous = [], additions = []) {
  const merged = new Map(previous.map(answer => [answerKey(answer), answer]));
  for (const answer of additions) merged.set(answerKey(answer), answer);
  if (merged.size > MAX_SAVED_APPLICATION_ANSWERS) fail(`Keep at most ${MAX_SAVED_APPLICATION_ANSWERS} saved screening answers.`);
  return [...merged.values()];
}
