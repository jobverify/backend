import { createHash } from 'node:crypto';
import Job from '../models/Job.js';
import CompanyClassification from '../models/CompanyClassification.js';
import { BUSINESS_MODELS, COMPANY_INDUSTRIES, COMPANY_PROFILES } from '../data/companyProfiles.js';
import websiteProfiles from '../data/companyWebsiteProfiles.json' with { type: 'json' };
import { applyPublicJobVisibility } from '../utils/publicJobVisibility.js';
import { classifyCompany } from './companyInsights.js';
import { COMPANY_PROFILE_RULES_VERSION, inferCompanyProfile, normalizeCompanyProfileName } from './companyProfileRules.js';
import { companyProfileHostname, companyWebsiteRoot, isSharedHiringHost, isCompanyWebsiteEvidence } from './companyProfileIdentity.js';
import { fetchCompanyWebsiteMetadata } from './companyWebsiteMetadata.js';

export const COMPANY_CLASSIFICATION_VERSION = `${COMPANY_PROFILE_RULES_VERSION}:${createHash('sha256')
  .update(JSON.stringify([COMPANY_PROFILES, websiteProfiles])).digest('hex').slice(0, 16)}`;
const WEEK = 7 * 86400000;
const RETRY_AFTER = 6 * 3600000;
const hostsOf = company => [...new Set((Array.isArray(company.domains) ? company.domains : [company.domain])
  .map(companyProfileHostname).filter(Boolean))].sort();
export const companyClassificationIdentity = company => createHash('sha256')
  .update(JSON.stringify([normalizeCompanyProfileName(company.name), hostsOf(company)])).digest('hex');
const currentRecord = (company, record) => record?.classifierVersion === COMPANY_CLASSIFICATION_VERSION
  && record.identity === companyClassificationIdentity(company)
  && Object.hasOwn(BUSINESS_MODELS, record.businessModel) && Object.hasOwn(COMPANY_INDUSTRIES, record.industry)
  && (record.method !== 'website-rules' || hostsOf(company).some(host => isCompanyWebsiteEvidence(host, record.sourceUrl)));
const fromRecord = record => ({
  businessModel: { id: record.businessModel, label: BUSINESS_MODELS[record.businessModel] },
  industry: { id: record.industry, label: COMPANY_INDUSTRIES[record.industry] },
  method: record.method || null, sourceUrl: record.sourceUrl || null, reviewedAt: record.reviewedAt || null,
  ...(record.assessedAt ? { assessedAt: new Date(record.assessedAt).toISOString() } : {}),
  ...(record.rules?.length ? { rules: record.rules } : {}),
  ...(record.reason ? { reason: record.reason } : {}),
});
const recent = (date, clock, duration) => date && Number.isFinite(new Date(date).getTime())
  && clock.getTime() - new Date(date).getTime() >= 0 && clock.getTime() - new Date(date).getTime() < duration;
const readRecords = async (companies, profileModel) => companies.length
  ? profileModel.find({ _id: { $in: companies.map(company => company.key) } }).lean().exec() : [];

export const companyClassificationGroupStages = () => [
  { $group: { _id: '$companyKey', name: { $min: { $let: {
    vars: { name: { $trim: { input: { $ifNull: ['$company', ''] } } } },
    in: { $cond: [{ $ne: ['$$name', ''] }, '$$name', '$companyKey'] },
  } } }, domains: { $addToSet: '$companyDomain' } } },
  { $project: { _id: 0, key: '$_id', name: 1, domains: 1 } },
];

export async function loadCompanyClassifications(companies, { profileModel = CompanyClassification } = {}) {
  const identities = new Map(companies.map(company => [company.key, company]));
  return new Map((await readRecords(companies, profileModel))
    .filter(record => identities.has(record._id) && currentRecord(identities.get(record._id), record))
    .map(record => [record._id, fromRecord(record)]));
}

export async function refreshCompanyClassifications({ jobModel = Job, profileModel = CompanyClassification,
  now = () => new Date(), fetchPage, signal, budgetMs = 120000, concurrency = 6, onProgress = () => {}, canPublish = () => true } = {}) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) throw new Error('Invalid company classification concurrency');
  if (!Number.isFinite(budgetMs) || budgetMs < 0) throw new Error('Invalid company classification budget');
  const started = Date.now(), clock = now();
  const summary = { totalCompanies: 0, evaluated: 0, classifiedCompanies: 0, unclassifiedCompanies: 0,
    classifiedIndustries: 0, unclassifiedIndustries: 0,
    websiteChecks: 0, websiteFailures: 0, websitePending: 0, budgetExhausted: false, refreshedAt: clock.toISOString() };
  if (signal?.aborted) return { ...summary, cancelled: true };
  // Company filters cover the live directory, even when the job stage only
  // processes newly scraped roles. Group once, never once per job opening.
  const groups = await jobModel.aggregate([
    { $match: applyPublicJobVisibility({ status: 'active', companyKey: { $type: 'string', $regex: /\S/ } }, {}, clock) },
    ...companyClassificationGroupStages(),
  ], { maxTimeMS: 30000 }).exec();
  const companies = [...new Map(groups.filter(company => company.key).map(company => [company.key, company])).values()];
  summary.totalCompanies = companies.length;
  const previous = new Map((await readRecords(companies, profileModel)).map(record => [record._id, record]));
  // Give never-checked companies priority when an earlier run hit its deadline.
  companies.sort((a, b) => (new Date(previous.get(a.key)?.websiteAttemptedAt || 0).getTime()
    - new Date(previous.get(b.key)?.websiteAttemptedAt || 0).getTime()) || a.key.localeCompare(b.key));
  const operations = [];
  let index = 0;
  const processCompany = async company => {
    const base = classifyCompany(company);
    const prior = previous.get(company.key);
    const validPrior = currentRecord(company, prior) ? prior : null;
    let classification = base;
    let websiteCheckedAt = validPrior?.websiteCheckedAt || (base.method === 'website-rules' ? base.assessedAt : null);
    let websiteAttemptedAt = validPrior?.websiteAttemptedAt || null;
    if (validPrior && base.method !== 'catalog' && base.method !== 'name-rules' && !base.reason) classification = fromRecord(validPrior);
    const known = classification.businessModel.id !== 'unclassified';
    const cachedEvidence = known ? recent(websiteCheckedAt, clock, WEEK) : recent(websiteAttemptedAt, clock, RETRY_AFTER);
    const roots = [...new Set(hostsOf(company).filter(host => !isSharedHiringHost(host)).map(companyWebsiteRoot))];
    if (!['catalog', 'name-rules'].includes(base.method) && !base.reason && !cachedEvidence && roots.length === 1) {
      const remaining = budgetMs - (Date.now() - started);
      if (remaining <= 0) { summary.budgetExhausted = true; summary.websitePending++; }
      else {
        summary.websiteChecks++;
        websiteAttemptedAt = clock;
        try {
          const metadata = await fetchCompanyWebsiteMetadata(roots[0], { fetchPage, signal, timeoutMs: Math.min(8000, remaining) });
          if (!metadata) summary.websiteFailures++;
          else {
            const inferred = inferCompanyProfile({ name: company.name, ...metadata });
            if (inferred.method === 'website-rules') {
              classification = fromRecord({ ...inferred, sourceUrl: metadata.sourceUrl, assessedAt: clock });
              websiteCheckedAt = clock;
            } else if (!known) websiteCheckedAt = clock;
          }
        } catch { summary.websiteFailures++; }
      }
    }
    if (signal?.aborted) return;
    operations.push({ updateOne: { filter: { _id: company.key }, upsert: true, update: { $set: {
      name: company.name, domains: hostsOf(company), identity: companyClassificationIdentity(company),
      classifierVersion: COMPANY_CLASSIFICATION_VERSION,
      businessModel: classification.businessModel.id, industry: classification.industry.id,
      method: classification.method, sourceUrl: classification.sourceUrl, rules: classification.rules || [],
      reason: classification.reason || null, reviewedAt: classification.reviewedAt, assessedAt: classification.assessedAt || null,
      websiteCheckedAt, websiteAttemptedAt, refreshedAt: clock,
    } } } });
    summary.evaluated++;
    if (classification.businessModel.id === 'unclassified') summary.unclassifiedCompanies++;
    else summary.classifiedCompanies++;
    if (classification.industry.id === 'unclassified') summary.unclassifiedIndustries++;
    else summary.classifiedIndustries++;
    await onProgress({ ...summary });
  };
  let fatalError;
  await Promise.all(Array.from({ length: Math.min(concurrency, companies.length) }, async () => {
    try {
      while (index < companies.length && !signal?.aborted && !fatalError) await processCompany(companies[index++]);
    } catch (error) { fatalError ||= error; }
  }));
  if (fatalError) throw fatalError;
  if (signal?.aborted || !await canPublish()) return { ...summary, cancelled: true };
  if (operations.length) await profileModel.bulkWrite(operations, { ordered: false });
  return summary;
}
