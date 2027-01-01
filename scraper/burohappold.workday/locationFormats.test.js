import assert from 'node:assert/strict';
import test from 'node:test';
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js';
import { projectJobs } from './native.js';
import { individualLocalities } from './parser.js';

test('Buro Happold understands both explicit Hong Kong location forms', () => {
  const country = nativeCountryName('HK');
  assert.ok(country);
  assert.equal(nativeCountryName('Hong Kong'), country);
  assert.equal(nativeLocationCountryName('Hong Kong, Hong Kong'), country);
});

test('Buro Happold projects a trailing comma as one city and keeps the original address', () => {
  const address = { country: 'India', raw: { addressLocality: 'Mumbai, ', addressCountry: 'India' } };
  const role = { id: '1', nativeCountryAddresses: [address], nativePostedDate: {}, nativeValidThrough: {} };
  const [job] = projectJobs({ jobs: [role], listingRecords: [], exclusions: [], unknownRawFailures: [], retainedResponses: [] });
  assert.equal(job.city, 'Mumbai');
  assert.equal(job.location, 'Mumbai, India');
  assert.equal(job.nativeCountryAddresses[0].raw.addressLocality, 'Mumbai, ');
  assert.deepEqual(individualLocalities('Mumbai,, Bengaluru'), ['Mumbai', '', 'Bengaluru']);
});
