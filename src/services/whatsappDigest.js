import Job from '../models/Job.js';
import WhatsAppChannelSettings from '../models/WhatsAppChannelSettings.js';
import { getSiteSettings } from './siteSettingsService.js';
import { applyPublicJobVisibility } from '../utils/publicJobVisibility.js';
import { normalizePublicJobCategory } from '../utils/publicJobNormalization.js';
import { PUBLIC_JOB_TYPE_EXPRESSION } from '../utils/publicJobType.js';
import { formatStoredLocationLabel } from '../utils/jobLocations.js';
import { buildApplicationState } from '../controllers/jobController.js';
import { resolveFrontendOrigin } from '../utils/runtimeConfig.js';
import { APIError } from '../middleware/errorHandler.js';

export const WHATSAPP_DIGEST_POST_LIMIT = 3500;
export const WHATSAPP_DIGEST_TEMPLATE_TOKENS = [
  { name: 'date', label: 'Digest date in India time' },
  { name: 'jobs', label: 'Job listings and their Jobverify links' },
  { name: 'part', label: 'Part number when a digest spans multiple posts' },
  { name: 'jobCount', label: 'Number of listings in this post' },
  { name: 'boardUrl', label: 'Jobverify jobs page' },
];
export const DEFAULT_WHATSAPP_DIGEST_TEMPLATE = [
  '*Jobverify daily job digest*', '{date} (IST)', 'Added to Jobverify on this date.', '{part}', '',
  '{jobs}', '', 'Check the employer page for current availability.', 'More jobs: {boardUrl}',
].join('\n');

const INDIA_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const MAX_JOBS = 50;
const FACT_LIMITS = { title: 180, company: 100, location: 120, jobType: 60 };
const TOKEN = /\{([A-Za-z][A-Za-z0-9]*)\}/g;
const TOKEN_NAMES = new Set(WHATSAPP_DIGEST_TEMPLATE_TOKENS.map(({ name }) => name));
const formatDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
export const whatsAppDigestDate = now => new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
export const isWhatsAppChannelId = value => typeof value === 'string' && /^\d{5,30}@newsletter$/.test(value);
const dateLabel = date => formatDate.format(new Date(`${date}T00:00:00+05:30`));
const jobUrl = (id, origin) => new URL(`/jobs/${id}`, origin).href;
const longestJobFacts = Object.fromEntries(Object.entries(FACT_LIMITS).map(([field, limit]) => [field, 'x'.repeat(limit)]));

export function parseWhatsAppDigestQuery(query = {}, now = new Date()) {
  if (Object.keys(query).some(key => !['date', 'limit'].includes(key))) throw new APIError(400, 'Choose a digest date and job limit.');
  const date = query.date === undefined ? whatsAppDigestDate(now) : query.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new APIError(400, 'Choose a valid digest date.');
  const midnight = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date || date < '2000-01-01' || date > whatsAppDigestDate(now)) {
    throw new APIError(400, 'Choose today or a past calendar date from 2000 onwards.');
  }
  const rawLimit = query.limit === undefined ? '20' : query.limit;
  if (typeof rawLimit !== 'string' || !/^\d{1,2}$/.test(rawLimit) || Number(rawLimit) < 1 || Number(rawLimit) > MAX_JOBS) {
    throw new APIError(400, 'Choose between 1 and 50 jobs.');
  }
  const start = new Date(midnight.getTime() - INDIA_OFFSET_MS);
  return { date, limit: Number(rawLimit), start, end: new Date(start.getTime() + DAY_MS) };
}

// Source fields remain single-line facts. Links are generated only from our own job IDs.
function plainFact(value, maxLength) {
  const text = String(value ?? '').slice(0, 8192).replace(/<[^<>]*>/g, ' ').replace(/[<>]/g, ' ')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069*_~`]/g, ' ')
    .replace(/\s+/g, ' ').trim().toWellFormed();
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1).replace(/[\uD800-\uDBFF]$/u, '')}…`;
}

function digestJob(row, origin) {
  const id = String(row._id ?? row.id ?? '');
  const title = plainFact(row.title, FACT_LIMITS.title);
  if (!/^[a-f\d]{24}$/i.test(id) || !title) return null;
  const category = normalizePublicJobCategory(row);
  return { id, title, company: plainFact(row.company, FACT_LIMITS.company), location: plainFact(formatStoredLocationLabel(row), FACT_LIMITS.location),
    jobType: category === 'Unspecified' ? '' : plainFact(category, FACT_LIMITS.jobType), url: jobUrl(id, origin) };
}

function prepareJobs(rows, origin) {
  const seen = new Set();
  return rows.map(row => digestJob(row, origin)).filter(job => {
    if (!job || seen.has(job.id)) return false;
    seen.add(job.id);
    return true;
  });
}

function jobEntry(job, number) {
  return [`*${number}. ${job.title}*`, job.company, [job.location, job.jobType].filter(Boolean).join(' · '), job.url].filter(Boolean).join('\n');
}

function renderTemplate(template, values) {
  const source = values.part ? template : template.replace(/^[\t ]*\{part\}[\t ]*(?:\n|$)/gm, '');
  return source.replace(TOKEN, (_match, name) => values[name]);
}

function maxTemplateLength(template, values) {
  return renderTemplate(template, { ...values, jobs: '', part: `Part ${MAX_JOBS} of ${MAX_JOBS}`, jobCount: String(MAX_JOBS) }).length;
}

export function validateWhatsAppDigestTemplate(template, origin = resolveFrontendOrigin()) {
  if (typeof template !== 'string' || !template.trim() || template.length > WHATSAPP_DIGEST_POST_LIMIT || !template.isWellFormed()
    || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(template)) {
    throw new APIError(400, 'Enter a message template of up to 3,500 characters.');
  }
  const source = template.replace(/\r\n?/g, '\n').trim();
  const names = [...source.matchAll(TOKEN)].map(match => match[1]);
  if (/[{}]/.test(source.replace(TOKEN, ''))) throw new APIError(400, 'Use single-brace placeholders such as {jobs}.');
  const unknown = names.find(name => !TOKEN_NAMES.has(name));
  if (unknown) throw new APIError(400, `Unsupported placeholder: {${unknown}}.`);
  if (names.filter(name => name === 'jobs').length !== 1) throw new APIError(400, 'Include {jobs} once so every listing appears in the digest.');

  const overhead = maxTemplateLength(source, { date: dateLabel('9999-09-30'), boardUrl: new URL('/jobs', origin).href });
  const longestEntry = jobEntry({ ...longestJobFacts, url: jobUrl('0'.repeat(24), origin) }, MAX_JOBS);
  if (overhead + longestEntry.length > WHATSAPP_DIGEST_POST_LIMIT) {
    throw new APIError(400, 'Shorten the template so a complete listing fits in a 3,500-character WhatsApp post.');
  }
  return source;
}

function postsForJobs(jobs, date, origin, template) {
  if (!jobs.length) return [];
  const source = validateWhatsAppDigestTemplate(template, origin);
  const values = { date: dateLabel(date), boardUrl: new URL('/jobs', origin).href };
  // Reserve the longest part label and job count before splitting at listing boundaries.
  const available = WHATSAPP_DIGEST_POST_LIMIT - maxTemplateLength(source, values);
  const parts = [];
  let entries = [];
  let length = 0;
  for (const [index, job] of jobs.entries()) {
    const entry = jobEntry(job, index + 1);
    if (entries.length && length + 2 + entry.length > available) {
      parts.push(entries);
      entries = [];
      length = 0;
    }
    length += (entries.length ? 2 : 0) + entry.length;
    entries.push(entry);
  }
  if (entries.length) parts.push(entries);
  return parts.map((part, index) => ({
    jobCount: part.length,
    text: renderTemplate(source, { ...values, jobs: part.join('\n\n'), jobCount: String(part.length),
      part: parts.length > 1 ? `Part ${index + 1} of ${parts.length}` : '' }),
  }));
}

export function buildWhatsAppDigestPosts(rows, date, origin, template = DEFAULT_WHATSAPP_DIGEST_TEMPLATE) {
  return postsForJobs(prepareJobs(rows.slice(0, MAX_JOBS), origin), date, origin, template);
}

const SAMPLE_JOBS = [
  { _id: '507f1f77bcf86cd799439011', title: 'Software Engineer Intern', company: 'Example Technologies', city: 'Pune', jobType: 'Intern' },
  { _id: '507f1f77bcf86cd799439012', title: 'Data Analyst', company: 'Example Analytics', city: 'Bengaluru', jobType: 'Full-time Fresher' },
];

export function previewWhatsAppDigestTemplate({ template, sample = 'complete' } = {}, now = new Date()) {
  if (sample !== 'complete' && sample !== 'minimal') throw new APIError(400, 'Choose the complete or minimal sample.');
  const origin = resolveFrontendOrigin();
  if (typeof template !== 'string') throw new APIError(400, 'Enter a message template of up to 3,500 characters.');
  const rows = sample === 'complete' ? SAMPLE_JOBS : SAMPLE_JOBS.map(({ _id, title, company }) => ({ _id, title, company }));
  const [post] = buildWhatsAppDigestPosts(rows, whatsAppDigestDate(now), origin, template);
  return { text: post.text, characters: post.text.length,
    sampleLabel: sample === 'complete' ? 'Sample digest with job details' : 'Sample digest with some details missing' };
}

export async function getSavedWhatsAppDigestTemplate() {
  const settings = await WhatsAppChannelSettings.findById('global').select('template').lean();
  return settings?.template ?? DEFAULT_WHATSAPP_DIGEST_TEMPLATE;
}

export async function getWhatsAppDigest(query = {}, now = new Date(), { template } = {}) {
  const { date, limit, start, end } = parseWhatsAppDigestQuery(query, now);
  const origin = resolveFrontendOrigin();
  const [siteSettings, source] = await Promise.all([getSiteSettings(), template ?? getSavedWhatsAppDigestTemplate()]);
  const filter = applyPublicJobVisibility({ status: 'active', 'sourceAvailability.state': { $ne: 'closed' },
    createdAt: { $gte: start, $lt: end }, $or: [{ closingDate: null }, { closingDate: { $gt: now } }] }, siteSettings, now);
  const jobs = [];
  const batchSize = 100;
  let before;
  while (jobs.length <= limit) {
    // Pin the existing date index: broad visibility indexes can time out during
    // plan selection. A bounded top-k sort also avoids the 32 MiB sort limit.
    const pageFilter = before ? { $and: [filter, { $or: [
      { createdAt: { $lt: before.createdAt } },
      { createdAt: before.createdAt, _id: { $lt: before._id } },
    ] }] } : filter;
    const rows = await Job.find(pageFilter).sort({ createdAt: -1, _id: -1 })
      .hint({ createdAt: -1 }).limit(batchSize)
      .select({ createdAt: 1, title: 1, company: 1, city: 1, location: 1, locations: 1, _publicJobType: PUBLIC_JOB_TYPE_EXPRESSION,
        applicationAvailability: 1, applicationUrlIsGeneric: 1, applyUrl: 1, sourceUrl: 1, workdayApplicationStatus: 1, workdayApplicationStatusReason: 1, workdayApplicationStatusCheckedAt: 1 })
      .maxTimeMS(5000).lean();
    // Apply the result limit after availability so skipped rows cannot hide jobs.
    for (const row of rows) {
      if (buildApplicationState(row).applicationStatus !== 'available') continue;
      const job = digestJob(row, origin);
      if (job) jobs.push(job);
      if (jobs.length > limit) break;
    }
    if (rows.length < batchSize) break;
    before = rows.at(-1);
  }
  const hasMore = jobs.length > limit;
  if (hasMore) jobs.pop();
  return { date, timezone: 'Asia/Kolkata', limit, generatedAt: now.toISOString(), hasMore,
    postCharacterLimit: WHATSAPP_DIGEST_POST_LIMIT, jobs, posts: postsForJobs(jobs, date, origin, source) };
}
