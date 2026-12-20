import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCompanyWebsiteProfiles } from '../scripts/buildCompanyWebsiteProfiles.js';

test('website profile snapshots retain provenance, reject shared boards, and exclude conflicting evidence', () => {
  const record = { name: 'Example', domain: 'jobs.example.com', sourceUrl: 'https://www.example.com/', title: 'Cloud software platform', descriptions: ['A SaaS platform for businesses'], fetchedAt: '2026-12-20T00:00:00.000Z' };
  const profiles = buildCompanyWebsiteProfiles([
    record,
    { ...record, domain: 'tenant.keka.com', sourceUrl: 'https://www.keka.com/' },
    { ...record, domain: 'other.com' },
    { ...record, domain: 'error.com', sourceUrl: 'https://error.com/', error: 'http-403' },
    { ...record, domain: 'conflict.com', sourceUrl: 'https://conflict.com/' },
    { ...record, domain: 'conflict.com', sourceUrl: 'https://conflict.com/', title: 'IT services provider', descriptions: [] },
  ]);
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].domain, 'example.com');
  assert.equal(profiles[0].businessModel, 'product');
  assert.equal(profiles[0].sourceUrl, record.sourceUrl);
  assert.equal(profiles[0].checkedAt, record.fetchedAt);
  assert.equal(profiles[0].method, 'website-rules');
  assert.ok(profiles[0].rules.length);
  assert.equal('descriptions' in profiles[0], false);
});
