import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyCompany, getCompanyHiringCities, buildCompanyInsights, matchesCompanyFilters, enrichCompanyInsights } from '../src/services/companyInsights.js';
import { BUSINESS_MODELS, COMPANY_INDUSTRIES, COMPANY_PROFILES } from '../src/data/companyProfiles.js';
import { normalizeCompanyProfileName } from '../src/services/companyProfileRules.js';

test('catalog entries have valid categories and no conflicting normalized aliases', () => {
  const identities = new Map();
  for (const profile of COMPANY_PROFILES) {
    assert.ok(BUSINESS_MODELS[profile.businessModel], profile.names[0]);
    assert.ok(COMPANY_INDUSTRIES[profile.industry], profile.names[0]);
    assert.ok(profile.sourceUrl.startsWith('https://'), profile.names[0]);
    for (const name of profile.names) {
      const key = normalizeCompanyProfileName(name);
      const category = `${profile.businessModel}:${profile.industry}`;
      if (identities.has(key)) assert.equal(identities.get(key), category, name);
      identities.set(key, category);
    }
  }
});

test('classification uses reviewed employer identity, never titles, partial names, or ATS domains', () => {
  assert.equal(classifyCompany({ name: 'Oracle', domains: ['oracle.com'] }).industry.id, 'software');
  assert.equal(classifyCompany({ name: 'NTT Data Services' }).businessModel.id, 'services');
  assert.equal(classifyCompany({ name: 'Amazon', domains: ['amazon.jobs'] }).businessModel.id, 'diversified');
  for (const company of [
    { name: 'Oracle Partner Tools' },
    { name: 'Unknown', domains: ['oracle.com.evil.test'] },
    { name: 'Unknown', domains: ['oraclecloud.com'], roleDomains: ['Software Engineering'] },
    { name: 'Unknown', domains: ['myworkdayjobs.com'] },
    { name: 'Oracle', domains: ['citi.com'] },
  ]) assert.equal(classifyCompany(company).industry.id, 'unclassified');
});

test('business model coverage uses expanded identities, website evidence, and explicit name signals', () => {
  const cases = [
    [{ name: 'Apple', domains: ['jobs.apple.com'] }, 'product'],
    [{ name: '30097 FactSet Systems India Private Limited', domains: ['factset.com'] }, 'product'],
    [{ name: 'JP Morgan', domains: ['jpmc.fa.oraclecloud.com'] }, 'services'],
    [{ name: 'Oracle Private Limited' }, 'product'],
    [{ name: 'Acme Staffing Solutions' }, 'staffing'],
    [{ name: 'Acme Management Consulting Private Limited' }, 'consulting'],
  ];
  for (const [company, expected] of cases) assert.equal(classifyCompany(company).businessModel.id, expected, company.name);
  assert.equal(classifyCompany({ name: 'Unknown Company', domains: ['tenant.keka.com'] }).businessModel.id, 'unclassified');
  assert.equal(classifyCompany({ name: 'Unknown Company', domains: ['jobs.smartrecruiters.com'] }).businessModel.id, 'unclassified');
});

test('subsidiary identities may use declared parent domains without absorbing unrelated identities', () => {
  assert.equal(classifyCompany({ name: 'Hitachi Vantara India', domains: ['careers.hitachi.com'] }).industry.id, 'hardware');
  assert.equal(classifyCompany({ name: 'Ansys', domains: ['synopsys.com'] }).industry.id, 'software');
  assert.equal(classifyCompany({ name: 'Oracle', domains: ['citi.com'] }).businessModel.id, 'unclassified');
});

test('ambiguous customer sectors do not override known primary business models', () => {
  const cases = [
    ['Palo Alto Networks', 'paloaltonetworks.com', 'product', 'software'],
    ['Ray Business Technologies', 'raybiztech.com', 'services', 'it-services'],
    ['ValGenesis', 'valgenesis.com', 'product', 'software'],
    ['Nucleus Software', 'nucleussoftware.com', 'product', 'financial-technology'],
    ['Facile Services', 'facileserv.com', 'services', 'it-services'],
    ['Eptura', 'eptura.com', 'product', 'software'],
    ['Avantel', 'avantel.in', 'product', 'industrial'],
    ['Flexport', 'flexport.com', 'services', 'logistics'],
  ];
  for (const [name, domain, model, industry] of cases) {
    const classification = classifyCompany({ name, domain });
    assert.equal(classification.businessModel.id, model, name);
    assert.equal(classification.industry.id, industry, name);
    assert.ok(classification.sourceUrl, name);
  }
});

test('cities use job city values, merge aliases, reject overseas/noisy labels, and count remote separately', () => {
  assert.deepEqual(getCompanyHiringCities({
    hiringCities: ['Bangalore', 'Bengaluru', 'Gurgaon', 'Gurugram', 'Pune', 'Remote', 'London, GBR', '<script>'],
    locations: ['Hyderabad', 'Cary, North Carolina, USA'],
  }), ['Bengaluru', 'Gurugram', 'Pune', 'Remote']);
  assert.deepEqual(getCompanyHiringCities({ hiringCities: [] }), []);
});

test('confirmed India cities outside the legacy city list survive grouping and enrichment', () => {
  const company = { name: 'Oracle', hiringCities: [
    { city: 'Hosur', country: 'India' },
    { city: 'Bengaluru', country: 'India' },
    { city: 'London, GBR', country: 'United Kingdom' },
  ] };
  assert.deepEqual(getCompanyHiringCities(company), ['Bengaluru', 'Hosur']);
  const enriched = enrichCompanyInsights(company);
  assert.equal(buildCompanyInsights([enriched]).locations.find(row => row.id === 'Hosur').count, 1);
  assert.equal(matchesCompanyFilters(enriched, { location: 'Hosur' }), true);
});

test('India country evidence never converts unspecified cities into Remote', () => {
  const company = { hiringCities: ['Unknown', 'None', '', '<script>', 'Multiple locations', 'India']
    .map(city => ({ city, country: 'India' })) };
  assert.deepEqual(getCompanyHiringCities(company), []);
  assert.equal(buildCompanyInsights([enrichCompanyInsights(company)]).locations[0].id, 'unspecified');
  assert.deepEqual(getCompanyHiringCities({ hiringCities: [
    ...company.hiringCities, { city: 'Remote', country: 'India' }, { city: 'India - Offsite', country: 'India' },
  ] }), ['Remote']);
});

test('location charts exclude country-wide, state, and unrecognized office labels', () => {
  const hiringCities = ['Pan India', 'Anywhere in India', 'Karnataka', 'Tamil Nadu', 'Work from Office', 'UML Casting Bawal', 'Bharat Fritz Werner Ltd']
    .map(city => ({ city, country: 'India' }));
  assert.deepEqual(getCompanyHiringCities({ hiringCities }), []);
});

test('summaries count companies once in each city, include unknowns, and filters intersect', () => {
  const companies = [
    { key: 'oracle', name: 'Oracle', activeJobCount: 12, hiringCities: ['Bangalore', 'Bengaluru', 'Pune'] },
    { key: 'citi', name: 'CITI', activeJobCount: 8, hiringCities: ['Bangalore'] },
    { key: 'unknown', name: 'Unlisted', activeJobCount: 2, hiringCities: [] },
  ];
  const insights = buildCompanyInsights(companies);
  assert.equal(insights.totalCompanies, 3);
  assert.equal(insights.totalOpenings, 22);
  assert.equal(insights.classifiedCompanies, 2);
  assert.equal(insights.locations.find(row => row.id === 'Bengaluru').count, 2);
  assert.equal(insights.locations.find(row => row.id === 'unspecified').count, 1);
  for (const dimension of ['businessModels', 'industries']) {
    assert.equal(insights[dimension].reduce((sum, row) => sum + row.count, 0), 3);
    assert.equal(insights[dimension].find(row => row.id === 'unclassified').count, 1);
  }
  assert.equal(matchesCompanyFilters(companies[0], { businessModel: 'product', industry: 'software', location: 'Bengaluru' }), true);
  assert.equal(matchesCompanyFilters(companies[0], { industry: 'finance' }), false);
  assert.equal(matchesCompanyFilters(companies[2], { industry: 'unclassified', location: 'unspecified' }), true);
  assert.equal(buildCompanyInsights([]).totalCompanies, 0);
});
