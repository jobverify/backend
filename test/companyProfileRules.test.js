import assert from 'node:assert/strict';
import test from 'node:test';
import { inferCompanyProfile } from '../src/services/companyProfileRules.js';

test('company self-descriptions distinguish software services from software products', () => {
  for (const title of ['Offshore Software Development Company', 'Software Product Engineering Services', 'IT Services and Digital Transformation Partner']) {
    assert.equal(inferCompanyProfile({ title }).businessModel, 'services', title);
  }
  for (const description of ['Our cloud-based CRM software platform serves businesses worldwide.', 'A SaaS provider of recruitment software.', 'We design and manufacture semiconductor chips and processors.']) {
    assert.equal(inferCompanyProfile({ description }).businessModel, 'product', description);
  }
  assert.equal(inferCompanyProfile({ name: 'Acme Technologies', title: 'AI-powered digital solutions for tomorrow' }).businessModel, 'unclassified');
  assert.equal(inferCompanyProfile({ description: 'We provide software testing services for our clients.' }).businessModel, 'services');
  assert.equal(inferCompanyProfile({ description: 'An OEM/ODM partner providing electronics manufacturing services.' }).businessModel, 'services');
  assert.equal(inferCompanyProfile({ description: 'Financial crime prevention software trusted by leading global banks.' }).businessModel, 'product');
  assert.equal(inferCompanyProfile({ description: 'Cloud platform engineering services for enterprises.' }).industry, 'it-services');
});

test('explicit agency, consulting, finance and manufacturing signals generalize to unseen employers', () => {
  const cases = [
    [{ name: 'Acme Staffing Solutions' }, 'staffing'],
    [{ name: 'Acme Management Consulting' }, 'consulting'],
    [{ name: 'Acme Bank Limited' }, 'services'],
    [{ description: 'We are a manufacturer of industrial automation equipment.' }, 'product'],
    [{ description: 'A diversified business conglomerate operating across industries.' }, 'diversified'],
    [{ title: 'Book domestic and international flights', description: 'Our airline connects people around the world.' }, 'services'],
  ];
  for (const [input, expected] of cases) {
    const result = inferCompanyProfile(input);
    assert.equal(result.businessModel, expected, JSON.stringify(input));
    assert.ok(result.rules.length);
  }
});

test('customer industries and shared technology terms do not become employer classifications', () => {
  const service = inferCompanyProfile({ description: 'We deliver IT services and custom software development for banks, hospitals and manufacturers.' });
  assert.equal(service.businessModel, 'services');
  assert.equal(service.industry, 'it-services');
  for (const input of [
    { name: 'Unknown', description: 'We hire software engineers and sales executives.' },
    { name: 'Acme Systems' },
    { name: 'Acme Solutions' },
    { name: 'Acme Recruitment Software' },
    { title: 'Just a moment...', description: 'Enable JavaScript and cookies to continue.' },
    { title: 'Domain for sale', description: 'Buy this domain now.' },
  ]) assert.equal(inferCompanyProfile(input).businessModel, 'unclassified');
});

test('customer sectors never override explicit delivery services or software products', () => {
  const cases = [
    [{ title: 'AI/ML Solutions and Services', description: 'AI & ML Consulting, Services and Solutions across Marketing, Sales, Supply Chain, Manufacturing and Operations.' }, 'consulting', 'professional-services'],
    [{ title: 'Enterprise Platform Engineering, Mobile App Development, Cloud Services', description: 'Our service offerings enhance business efficiency.' }, 'services', 'it-services'],
    [{ title: 'AI, Cloud & Software Engineering Teams', description: 'Build custom software. Dedicated engineers embedded in your delivery across AI, cloud, data and QA.' }, 'services', 'it-services'],
    [{ description: 'B2B R&D, co-design, and vehicle testing services. Software and hardware solutions tailored to your automotive needs.' }, 'services', 'engineering'],
    [{ title: 'Workplace, Facility & Asset Management Platform', description: 'An AI-powered worktech platform that unifies workplace, facility, and asset operations.' }, 'product', 'software'],
    [{ title: 'Voice AI Agents for Sales', description: 'Our voice AI agents make calls for Kotak Bank and 60+ consumer brands.' }, 'product', 'software'],
    [{ title: 'Digital Lending & Transaction Banking Solutions - Nucleus Software', description: 'Our transaction banking platform supports retail banking and corporate banking.' }, 'product', 'financial-technology'],
    [{ description: 'Our no-code insurance platforms simplify digital transformation for insurance companies.' }, 'product', 'financial-technology'],
    [{ description: 'We offer products that comply with MIL standards for defence platforms. Aerospace and Defence Electronics.' }, 'product', 'industrial'],
  ];
  for (const [input, model, industry] of cases) {
    const result = inferCompanyProfile(input);
    assert.equal(result.businessModel, model, JSON.stringify(input));
    assert.equal(result.industry, industry, JSON.stringify(input));
  }
});

test('generic nouns and customer sector lists are insufficient business model evidence', () => {
  for (const description of [
    'Technology solutions across industries like banking, healthcare and manufacturing.',
    'We help clients in pharmaceuticals, semiconductors and financial services.',
    'Innovative software and hardware solutions.',
    'Supporting manufacturing processes with digital transformation.',
    'Powering enterprise platforms for tomorrow.',
    'Our customers include banks, hospitals, manufacturers and universities.',
    'Our products help enterprises unlock value.',
  ]) assert.equal(inferCompanyProfile({ description }).businessModel, 'unclassified', description);
});
