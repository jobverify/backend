import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeScrapedJob } from '../../scraper-support/utils/normalizeScrapedJob.js';
import { buildJobDerivedFields } from '../../src/utils/jobDerivedFields.js';
import { formatStoredLocationLabel } from '../../src/utils/jobLocations.js';
import { buildJobSearchKeys } from '../../src/utils/jobSearchKeys.js';
import { getValidIndiaCityForJob, isJobInPublicLocationScope } from '../../src/utils/publicJobLocationScope.js';
import { normalizePublicWorkArrangement } from '../../src/utils/publicWorkArrangement.js';
import { ORIGIN, parseDetail, parseLocation } from './parser.js';

const nativeLocation = 'India, Any Where In India, IN';
const row = {
  ...parseLocation(nativeLocation),
  jobId: '12345678',
  requisitionId: '4321',
  title: 'Example project engineer',
  sourceUrl: ORIGIN + '/job/Example/12345678/',
  locations: [nativeLocation],
  expectedLocationCount: 1,
};

// Synthetic detail markup exercises the same identity and location checks as the live board.
const role = workSection => `
  <script>var settings = {'ssoCompanyId': 'afconsinfr'}</script>
  <article itemscope itemtype="https://schema.org/JobPosting">
    <h1 itemprop="title">${row.title}</h1>
    <meta itemprop="hiringOrganization" content="Afcons Infrastructure Limited">
    <div itemprop="address">
      <meta itemprop="addressLocality" content="India">
      <meta itemprop="addressRegion" content="Any ">
      <meta itemprop="addressCountry" content="IN">
    </div>
    <meta itemprop="datePosted" content="2026-12-29">
    <div itemprop="description">
      <h2>Responsibilities</h2>
      <p>Review project plans with the engineering team, help prepare schedules for assigned milestones,
      document the results of technical reviews and support regular meetings with project stakeholders
      during delivery and handover.</p>
      ${workSection}
    </div>
    <a href="/talentcommunity/apply/${row.jobId}/?locale=en_US">Apply</a>
  </article>`;

const workEnvironment = text => `<div><h2>Work Environment</h2></div><div><p>${text}</p></div>`;

const mixedPlacementLabel = 'Anywhere in India or Abroad';
const mixedPlacementLocation = [mixedPlacementLabel, mixedPlacementLabel, 'IN'].join(', ');

function mixedPlacement(title = row.title, content = '') {
  return {
    row: { ...row, ...parseLocation(mixedPlacementLocation), title, locations: [mixedPlacementLocation] },
    html: role(content).replace(row.title, title).replace('content="India"', 'content="' + mixedPlacementLabel + '"')
      .replace('content="Any "', 'content="Anyw"'),
  };
}

test('Afcons retains an explicitly advertised India-or-abroad placement and indexes India as an option', () => {
  const mixed = mixedPlacement();
  const raw = parseDetail(mixed.html, mixed.row);
  assert.equal(raw.country, 'India');
  assert.equal(raw.sourceCountryScopeUnresolved, true);
  assert.equal(raw.location, mixedPlacementLabel);
  assert.equal(raw.state, null);
  assert.equal(raw.nativeListingRecord.locations[0], mixedPlacementLocation);
  assert.equal(raw.nativeLocations[0].addressLocality, mixedPlacementLabel);

  const normalized = normalizeScrapedJob(raw);
  assert.equal(normalized.remoteStatus, null);
  assert.equal(getValidIndiaCityForJob(normalized), null);
  assert.equal(isJobInPublicLocationScope(normalized), true);
  assert.equal(isJobInPublicLocationScope({ ...normalized, country: 'Bangladesh' }), false);
  assert.equal(formatStoredLocationLabel(normalized), mixedPlacementLabel);
  assert.equal(buildJobDerivedFields(normalized).isPublicIndia, true);
  assert.equal(buildJobDerivedFields(normalized).publicCityKey, null);
  assert.deepEqual(buildJobSearchKeys(normalized).locationKeys, ['anywhere in india or abroad', 'india']);
});

test('Afcons holds mixed placement ads with a specific foreign title or role assignment', () => {
  for (const mixed of [
    mixedPlacement('QS Engineer - Bangladesh'),
    mixedPlacement(row.title, '<p>Job Location: Bangladesh</p>'),
    mixedPlacement(row.title, '<p>This role is based in Dhaka.</p>'),
  ]) {
    assert.throws(() => parseDetail(mixed.html, mixed.row), { code: 'NATIVE_SCOPE_UNKNOWN' });
  }
});

const bangladeshWithIndiaCode = 'Bangladesh, Bangladesh, IN';
const conflictingRow = { ...row, ...parseLocation(bangladeshWithIndiaCode), locations: [bangladeshWithIndiaCode] };

function bangladeshDetail(visible = bangladeshWithIndiaCode, content = '') {
  return role(content).replace('content="India"', 'content="Bangladesh"').replace('content="Any "', 'content="Bang"')
    .replace('<meta itemprop="datePosted"', '<span class="jobGeoLocation">' + visible + '</span><meta itemprop="datePosted"');
}

test('Afcons verifies the published Bangladesh worksite before excluding a row with a conflicting ISO code', () => {
  assert.equal(conflictingRow.country, null);
  assert.equal(conflictingRow.locationScope, 'country-code-conflict');
  const exclusion = parseDetail(bangladeshDetail(), conflictingRow);
  assert.equal(exclusion.excluded, true);
  assert.equal(exclusion.worksiteCountry, 'Bangladesh');
  assert.equal(exclusion.nativeVisibleLocation, bangladeshWithIndiaCode);
  assert.equal(exclusion.nativeAddresses[0].nativeCountryCode, 'IN');
  assert.equal(exclusion.publicId, row.jobId);
});

test('Afcons holds conflicting Bangladesh locations if the role page gives a different assignment', () => {
  assert.throws(() => parseDetail(bangladeshDetail('India, India, IN'), conflictingRow), /worksite does not reconcile/);
  assert.throws(() => parseDetail(bangladeshDetail(bangladeshWithIndiaCode, '<p>Job Location: Mumbai, India</p>'),
    conflictingRow), /worksite conflicts with the role description/);
  assert.throws(() => parseLocation('Bangladesh, Bangladesh, US'), /country label conflicts/);
});

test('Afcons nationwide vacancies retain raw geography and are searchable in India', () => {
  const raw = parseDetail(role(''), row);
  assert.equal(raw.nativeListingRecord.locations[0], nativeLocation);
  assert.equal(raw.nativeLocations[0].addressLocality, 'India');
  assert.equal(raw.city, null);
  assert.equal(raw.location, 'Anywhere in India');

  const normalized = normalizeScrapedJob(raw);
  const stored = { ...normalized, city: getValidIndiaCityForJob(normalized) };
  assert.equal(formatStoredLocationLabel(stored), 'Anywhere in India');
  assert.equal(stored.city, 'Anywhere in India');
  assert.equal(buildJobDerivedFields(stored).isPublicIndia, true);
  assert.equal(buildJobDerivedFields(stored).publicCityKey, 'anywhere in india');
  assert.deepEqual(buildJobSearchKeys(stored).locationKeys, ['anywhere in india', 'india']);
});

test('the location filter accepts the nationwide label as distinct from Remote', () => {
  assert.equal(getValidIndiaCityForJob({ location: 'Any Where In India' }), 'Anywhere in India');
  assert.ok(buildJobSearchKeys({ location: 'Any Where In India' }).locationKeys.includes('anywhere in india'));
  assert.equal(getValidIndiaCityForJob({ location: 'Anywhere in India', country: 'Canada' }), null);
  assert.equal(getValidIndiaCityForJob({ location: 'Remote', country: 'India' }), 'Remote');
});

test('Afcons preserves work arrangements stated in its work environment section', () => {
  for (const [sourceText, expected] of [
    ['Mostly office job with occasional site visits.', 'On-site'],
    ['This position is based on-site at the project office.', 'On-site'],
    ['Hybrid', 'Hybrid'],
    ['Remote', 'Remote'],
  ]) {
    const raw = parseDetail(role(workEnvironment(sourceText)), row);
    const normalized = normalizeScrapedJob(raw);
    assert.equal(raw.remoteStatus, expected, sourceText);
    assert.equal(normalized.remoteStatus, expected, sourceText);
    assert.equal(normalizePublicWorkArrangement(normalized.workArrangement, normalized), expected, sourceText);
  }
});

test('Afcons leaves arrangements unknown for travel, missing statements, or mixed signals', () => {
  for (const section of [
    '',
    workEnvironment('Requires occasional visits to client sites.'),
    workEnvironment('Mostly office job with remote work depending on the project.'),
    '<div><h2>Work Environment</h2></div><div><h2>Other duties</h2><p>Office job support</p></div>',
  ]) {
    const raw = parseDetail(role(section), row);
    const normalized = normalizeScrapedJob(raw);
    assert.equal(raw.sourceRemoteStatusUnresolved, true);
    assert.equal(raw.remoteStatus, null, section);
    assert.equal(normalized.remoteStatus, null, section);
    assert.equal(normalizePublicWorkArrangement(normalized.workArrangement, normalized), null, section);
  }
});
