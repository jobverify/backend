import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';
import CompanyClassification from '../src/models/CompanyClassification.js';
import { companyClassificationIdentity, refreshCompanyClassifications } from '../src/services/companyClassificationService.js';
import { finalizeClassificationRun } from '../src/services/classificationRunCompletion.js';
import { listPublicCompanies } from '../src/services/companyDirectoryService.js';

test('policy completion persists company types once and both live filters reflect available employers', { timeout: 45000 }, async t => {
  const mongo = await MongoMemoryServer.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  await mongoose.connect(mongo.getUri());
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  const job = (key, name, domain, extra = {}) => ({ companyKey: key, company: name, companyDomain: domain,
    title: 'Software Engineer', fingerprint: key + Math.random(), status: 'active', isPublicIndia: true,
    city: 'Bengaluru', country: 'India', jobType: 'Full-time Experienced',
    sourceDescription: 'Build and maintain reliable production services. Minimum 3 years professional experience.', ...extra });
  await Job.collection.insertMany([
    job('new-product', 'Uncatalogued Product Labs', 'uncatalogued-product.com'),
    job('oracle', 'Oracle', 'oracle.com'), job('oracle', 'Oracle', 'oracle.com'),
    job('unknown', 'Unknown Employer', 'tenant.oraclecloud.com'),
    job('inactive', 'Inactive Employer', 'inactive.com', { status: 'inactive' }),
    job('private', 'Private Employer', 'private.com', { isPublicIndia: false }),
    job('closed', 'Closed Employer', 'closed.com', { closingDate: new Date('2000-01-01') }),
  ]);
  const before = await listPublicCompanies({ includeInsights: true });
  assert.equal(before.pagination.total, 3);
  assert.equal(before.insights.industries.find(row => row.id === 'unclassified').count, 2);
  let requests = 0;
  const result = await finalizeClassificationRun({ completed: 1 }, { mode: 'policy', jobFilter: { _id: { $in: [] } },
    refreshCompanies: options => refreshCompanyClassifications({ ...options, fetchPage: async url => {
      requests++;
      assert.equal(url, 'https://uncatalogued-product.com/');
      return { url, status: 200, headers: { 'content-type': 'text/html' },
        body: '<title>Uncatalogued Product Labs</title><meta name="description" content="Our cloud-based CRM software platform serves global businesses.">' };
    } }),
  });
  assert.equal(requests, 1);
  assert.equal(result.companyClassification.totalCompanies, 3, 'company inventory ignores a new-jobs-only job scope');
  assert.equal(result.companyClassification.classifiedCompanies, 2);
  assert.equal(await CompanyClassification.countDocuments(), 3);
  const saved = await CompanyClassification.findById('new-product').lean();
  assert.equal(saved.businessModel, 'product');
  assert.equal(saved.industry, 'software');
  for (const filter of [{ businessModel: 'product' }, { industry: 'software' }, { businessModel: 'product', industry: 'software' }]) {
    const after = await listPublicCompanies({ ...filter, includeInsights: true, limit: 1, page: 2 });
    assert.equal(after.pagination.total, 2);
    assert.equal(after.insights.totalCompanies, 3);
    assert.equal(after.insights.industries.find(row => row.id === 'unclassified').count, 1);
    assert.equal(after.companies.length, 1);
  }
  await Job.collection.insertOne(job('new-product', 'Uncatalogued Product Labs', 'uncatalogued-product.io', {
    jobType: 'Contract', employmentType: 'Contract',
  }));
  const canonical = { name: 'Uncatalogued Product Labs', domains: ['uncatalogued-product.com', 'uncatalogued-product.io'] };
  await CompanyClassification.updateOne({ _id: 'new-product' }, { $set: {
    domains: canonical.domains, identity: companyClassificationIdentity(canonical),
  } });
  const searched = await listPublicCompanies({ industry: 'software', query: 'uncatalogued-product.com' });
  assert.equal(searched.pagination.total, 1, 'domain search must not discard the complete saved employer identity');
  assert.equal(searched.companies[0].activeJobCount, 2, 'company search retains the full company inventory');
  const hiddenExperienced = await listPublicCompanies({ industry: 'software', siteSettings: { experiencedJobsEnabled: false } });
  assert.equal(hiddenExperienced.pagination.total, 1, 'visibility subsets retain canonical company classifications');
  await Job.collection.updateOne({ companyKey: 'new-product' }, { $set: { companyDomain: 'changed-company.com' } });
  assert.equal((await listPublicCompanies({ industry: 'software' })).pagination.total, 1, 'stale source identity cannot retain an industry');
  await Job.collection.updateMany({ companyKey: 'oracle' }, { $set: { status: 'inactive' } });
  assert.equal((await listPublicCompanies({ businessModel: 'product' })).pagination.total, 0, 'saved profiles do not revive inactive companies');
});
