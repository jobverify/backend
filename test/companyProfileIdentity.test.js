import assert from 'node:assert/strict';
import test from 'node:test';
import { companyProfileHostname, isSharedHiringHost, isCompanyWebsiteEvidence } from '../src/services/companyProfileIdentity.js';
import { normalizeCompanyProfileName } from '../src/services/companyProfileRules.js';

test('company aliases normalize punctuation, legal suffixes and payroll prefixes without partial matching', () => {
  assert.equal(normalizeCompanyProfileName('  ORACLE Private Limited '), 'oracle');
  assert.equal(normalizeCompanyProfileName('30097 FactSet Systems India Private Limited'), 'factset systems india');
  assert.equal(normalizeCompanyProfileName('J.P. Morgan'), 'j p morgan');
  assert.notEqual(normalizeCompanyProfileName('Oracle Staffing Solutions'), 'oracle');
});

test('website evidence excludes shared ATS providers and unrelated redirect destinations', () => {
  for (const host of ['acme.keka.com', 'jpmc.fa.oraclecloud.com', 'jobs.lever.co', 'citymall.freshteam.com', 'web.arbeitsagentur.de']) {
    assert.equal(isSharedHiringHost(host), true, host);
    assert.equal(isCompanyWebsiteEvidence(host, `https://${host}/`), false, host);
  }
  assert.equal(isCompanyWebsiteEvidence('careers.apple.com', 'https://www.apple.com/'), true);
  assert.equal(isCompanyWebsiteEvidence('jobs.acme.co.in', 'https://acme.co.in/'), true);
  assert.equal(isCompanyWebsiteEvidence('acme.co.in', 'https://other.co.in/'), false);
  assert.equal(isCompanyWebsiteEvidence('acme.com', 'https://acme.com.evil.test/'), false);
  assert.equal(isCompanyWebsiteEvidence('careers.wbd.com', 'https://another-company.com/'), false);
  for (const value of ['http://user:pass@acme.com', 'javascript:alert(1)', '127.0.0.1', 'localhost']) assert.equal(companyProfileHostname(value), null);
});
