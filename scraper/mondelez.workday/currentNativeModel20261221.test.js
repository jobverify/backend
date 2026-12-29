import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import * as primary from './script.js';
import * as alias from '../mondelezinternational.workday/script.js';

const bytes = fs.readFileSync(new URL('./test-data/current-native-20261221.json.gz', import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'), '8f036ecec174076727b3393f622b011c2236ded54d233a9a9930359faa2d03ab');
const fixture = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(bytes)));
const input = () => ({
  listing: JSON.parse(fixture.records.listing.body).hits.find(row => row.objectID === 'R-180799'),
  detail: JSON.parse(fixture.records.detail.body)[0],
  locations: JSON.parse(fixture.records.locations.body),
  observedAt: '2026-12-21T02:43:47.458Z',
});
const inspect = (value, module = primary) => {
  assert.equal(typeof module.inspectMondelezNativeRole, 'function', 'current source-local native model interface is absent');
  return module.inspectMondelezNativeRole(value);
};
const held = (value, pattern) => {
  const result = inspect(value);
  assert.equal(result.job, null);
  assert.ok(result.holds.some(reason => pattern.test(reason)), JSON.stringify(result.holds));
  assert.deepEqual(result.listing, value.listing);
  assert.deepEqual(result.detail, value.detail);
  return result;
};
const eachLocation = (locations, visit) => {
  for (const country of locations) {
    country.locations = country.locations.filter(location => visit(country, location));
    for (const state of country.stateWithLocations) state.locations = state.locations.filter(location => visit(country, location));
  }
};

test('genuine full role retains all criteria, typed country references and zero staffing counters', () => {
  const value = input(), before = structuredClone(value), result = inspect(value);
  assert.deepEqual(value, before, 'inspection must not rewrite publisher data');
  assert.deepEqual(result.holds, []);
  assert.equal(result.id, 'R-180799');
  assert.equal(result.country, 'India');
  assert.equal(result.job.jobId, 'R-180799');
  assert.equal(result.job.title, 'Global contract compliance Lead');
  assert.equal(result.job.source, 'mondelez');
  assert.equal(result.job.company, 'Mondelez');
  assert.equal(result.job.scheduledWeeklyHours, '42.5');
  assert.deepEqual(result.job.sourceNativeRecord, value.detail);
  assert.deepEqual(result.job.sourceListingRecord, value.listing);
  assert.equal(result.job.sourceRawDescriptionHtml, value.detail.Job_Posting_Description[0]);
  assert.match(result.job.sourceDescription, /leadership responsibility/);
  assert.equal(result.descriptionComparison.equal, true);
  assert.equal(result.descriptionComparison.method, 'native-text-nodes-and-indexed-text');
  assert.deepEqual(result.descriptionSections, value.detail.Job_Requisition_Detail_Data[0]);
  assert.deepEqual(result.criteria.hiring, value.detail.Hiring_Requirement_Data[0]);
  assert.deepEqual(result.criteria.requisition, value.detail.Job_Requisition_Detail_Data[0]);
  assert.deepEqual(result.criteria.primaryPosting, ['0']);
  assert.deepEqual(result.criteria.requisition.Positions_Available, ['0']);
  assert.deepEqual(result.criteria.requisition.Available_for_Recruiting, ['1']);
  assert.deepEqual([...new Set(result.countryEvidence.map(row => row.id))].sort(), ['IN047_JP', 'IN995']);
  for (const row of result.countryEvidence) {
    assert.equal(row.countryCode, 'IN');
    assert.equal(row.countryName, 'India');
    assert.ok(row.locations.length > 0);
  }
});

test('alias changes source/company metadata while preserving complete publisher evidence', () => {
  const value = input(), result = inspect(value, alias), base = inspect(value);
  assert.deepEqual(result.holds, []);
  assert.equal(result.job.source, 'mondelezinternational');
  assert.equal(result.job.company, 'Mondelez International');
  assert.deepEqual(result.detail, base.detail);
  assert.deepEqual(result.listing, base.listing);
  assert.deepEqual(result.criteria, base.criteria);
  assert.equal(result.job.sourceRawDescriptionHtml, base.job.sourceRawDescriptionHtml);
});

test('a real source word-space difference is not erased by description reconciliation', () => {
  const value = input();
  assert.equal(value.listing.Job_Posting_Description[0].split('Make It Matter.').length - 1, 1);
  value.listing.Job_Posting_Description[0] = value.listing.Job_Posting_Description[0].replace('Make It Matter.', 'MakeIt Matter.');
  held(value, /description-conflict/);
});

test('India labels, IN ID prefixes and an India search do not replace missing typed country mapping', () => {
  const value = input();
  eachLocation(value.locations, (_country, location) => !['IN047_JP', 'IN995'].includes(location.value));
  const result = held(value, /country-unresolved/);
  assert.equal(result.country, null);
});

test('one location ID assigned to conflicting explicit countries is held', () => {
  const value = input();
  value.locations.push({ countryCode: 'US', countryName: 'United States', locations: [{ label: 'Mumbai, India', value: 'IN995' }], stateWithLocations: [] });
  const result = held(value, /country-ambiguous/);
  assert.equal(result.country, null);
});

test('a distinct foreign hiring location cannot borrow the posting location country', () => {
  const value = input();
  eachLocation(value.locations, (_country, location) => location.value !== 'IN995');
  value.locations.push({ countryCode: 'US', countryName: 'United States', locations: [{ label: 'A different hiring location', value: 'IN995' }], stateWithLocations: [] });
  const result = held(value, /country-conflict/);
  assert.equal(result.country, null);
});

test('foreign tenant application destination is a hard identity boundary', () => {
  const value = input();
  value.detail.External_Apply_URL[0] = value.detail.External_Apply_URL[0].replace('/mdlz/', '/unrelated/');
  assert.throws(() => inspect(value), /application identity/i);
});

test('native requisition and posting identities must match the indexed role', () => {
  const role = input();
  role.detail.Job_Requisition_ID[0] = 'R-180798';
  assert.throws(() => inspect(role), /requisition identity/i);
  const posting = input();
  posting.detail.Job_Posting_ID[0] = 'JOB_POSTING-3-999999';
  assert.throws(() => inspect(posting), /posting identity/i);
});

test('title conflict is isolated as retained role evidence', () => {
  const value = input();
  value.detail.Job_Posting_Title[0] = 'Another role title';
  held(value, /title-conflict/);
});

test('an additional native mandatory criterion absent from the full posting is held', () => {
  const value = input();
  value.detail.Job_Requisition_Detail_Data[0].Additional_Job_Description[0] += '<p>A current professional certification is mandatory.</p>';
  held(value, /description-section-conflict/);
});

test('unknown populated native, hiring and requisition criteria are retained and held', () => {
  for (const target of ['detail', 'hiring', 'requisition']) {
    const value = input();
    const record = target === 'hiring' ? value.detail.Hiring_Requirement_Data[0]
      : target === 'requisition' ? value.detail.Job_Requisition_Detail_Data[0] : value.detail;
    record.Mandatory_Certification = ['A current professional certification'];
    held(value, /unknown-criteria.*Mandatory_Certification/);
  }
});

test('coherent hidden, inert, embedded and unqualified styled criteria do not receive full-description credit', () => {
  for (const wrapper of [text => `<span hidden>${text}</span>`, text => `<template>${text}</template>`,
    text => `<iframe>${text}</iframe>`, text => `<span style="opacity:0">${text}</span>`]) {
    const value = input(), requirement = 'A current professional certification is mandatory.';
    const html = wrapper(requirement);
    value.detail.Job_Posting_Description[0] += html;
    value.detail.Job_Requisition_Detail_Data[0].Additional_Job_Description[0] += html;
    value.listing.Job_Posting_Description[0] += requirement;
    held(value, /hidden|inert|embedded|style/);
  }
});

test('native JSON data validation never executes accessors or discards hidden own properties', () => {
  let calls = 0;
  const accessor = input();
  Object.defineProperty(accessor.detail, 'Mandatory_Certification', { enumerable: true, get() { calls++; return 'required'; } });
  assert.throws(() => inspect(accessor), /non-data/i);
  assert.equal(calls, 0);
  for (const mutate of [
    row => Object.defineProperty(row, 'Mandatory_Certification', { value: 'required', enumerable: false }),
    row => { row[Symbol('criterion')] = 'required'; },
    row => Object.setPrototypeOf(row, { Mandatory_Certification: 'required' }),
    row => { delete row.Job_Posting_Title[0]; },
  ]) {
    const value = input();
    mutate(value.detail);
    assert.throws(() => inspect(value), /non-data/i);
  }
});

test('explicit unavailable recruiting state is held independently from harmless zero counters', () => {
  const value = input();
  value.detail.Job_Requisition_Detail_Data[0].Available_for_Recruiting[0] = '0';
  held(value, /publication-unavailable/);
});

test('a full native description cannot be substituted with the index preview', () => {
  const value = input();
  value.detail.Job_Posting_Description = [''];
  held(value, /description-unavailable/);
});

test('indexed employment type, date and posting location conflicts remain per-role holds', () => {
  for (const mutate of [
    row => { row.Job_Type_Reference = ['Intern']; },
    row => { row.Job_Posting_Start_Date += 86400000; },
    row => { row.Job_Posting_Location_Data[0].Primary_Location_Reference = ['IN995']; },
  ]) {
    const value = input();
    mutate(value.listing);
    held(value, /type-conflict|date-conflict|location-conflict/);
  }
});

test('unknown populated indexed criteria are not lost in a full native-detail match', () => {
  const value = input();
  value.listing.Mandatory_Language = ['Kannada'];
  held(value, /unknown-criteria.*Mandatory_Language/);
});

test('one complete role never establishes a complete company inventory or permits cleanup', () => {
  const result = inspect(input());
  for (const value of [result, result.job]) {
    assert.equal(value.sourceScopeComplete, false);
    assert.equal(value.companyGlobalTotal, null);
    assert.equal(value.companyIndiaTotal, null);
    assert.equal(value.lifecycleCleanupAllowed, false);
  }
});
