import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';

test('every posted date option filters jobs and metadata through the HTTP routes', { timeout: 60_000 }, async t => {
  const originalJwtSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = originalJwtSecret || 'date-filter-test-only-secret-32-characters';
  t.after(() => {
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  });
  const { default: jobRoutes } = await import('../src/routes/jobRoutes.js');
  const mongo = await MongoMemoryServer.create({ binary: {
    version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)),
  } });
  let server;
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri(), { autoIndex: false, autoCreate: false });
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 0, 1, 12).getTime() });
  const fixtures = [
    ['Today', new Date(2026, 0, 1, 9)],
    ['Yesterday', new Date(2025, 11, 31, 9)],
    ['Monday this week', new Date(2025, 11, 29)],
    ['Sunday last week', new Date(2025, 11, 28, 23, 59, 59, 999)],
    ['Monday last week', new Date(2025, 11, 22)],
    ['First of last month', new Date(2025, 11, 1)],
    ['Older', new Date(2025, 10, 30, 23, 59, 59, 999)],
  ];
  await Job.collection.insertMany(fixtures.map(([title, postedAt], index) => ({
    jobId: `date-filter-${index}`, fingerprint: `date-filter-${index}`, title,
    company: 'Date Filter Labs', companyKey: 'date filter labs',
    city: 'Bangalore', locationKeys: ['bangalore'], isPublicIndia: true,
    status: 'active', jobType: 'Internship', experienceYears: [0],
    sourceDescription: 'Build software and maintain production systems.',
    sourceUrl: `https://careers.example.test/date-filter-${index}`,
    primaryRoleDomain: 'Software Engineering', workArrangement: 'Remote',
    postedAt, sortDate: postedAt, scrapedAt: new Date(), lastSeenAt: new Date(),
  })));
  const app = express();
  app.use('/api/jobs', jobRoutes);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const read = async path => {
    const response = await fetch(origin + path);
    return { status: response.status, body: await response.json() };
  };
  const options = [
    ['0', ['Today']],
    ['1', ['Yesterday']],
    ['this-week', ['Today', 'Yesterday', 'Monday this week']],
    ['last-week', ['Sunday last week', 'Monday last week']],
    ['this-month', ['Today']],
    ['last-month', ['Yesterday', 'Monday this week', 'Sunday last week', 'Monday last week', 'First of last month']],
    ['', fixtures.map(([title]) => title)],
  ];
  for (const [value, titles] of options) {
    const search = value ? `datePostedDays=${value}&` : '';
    const listing = await read(`/api/jobs?${search}limit=1000`);
    assert.equal(listing.status, 200, value || 'All Dates');
    assert.deepEqual(listing.body.data.map(job => job.title).sort(), [...titles].sort(), value || 'All Dates');
    const metadata = await read(`/api/jobs/meta?${search}company=Date%20Filter%20Labs`);
    assert.equal(metadata.status, 200, `metadata: ${value}`);
    assert.deepEqual(metadata.body.data.datePostedOptions, [0, 1, 'this-week', 'last-week', 'this-month', 'last-month']);
    const companies = await read(`/api/jobs/meta/companies?${search}q=Date`);
    assert.equal(companies.status, 200, `company suggestions: ${value}`);
  }
  const combined = await read('/api/jobs?datePostedDays=0&datePostedDays=last-week&limit=1000');
  assert.equal(combined.status, 200);
  assert.deepEqual(combined.body.data.map(job => job.title).sort(), ['Monday last week', 'Sunday last week', 'Today']);
  for (const path of ['/api/jobs', '/api/jobs/meta', '/api/jobs/meta/companies']) {
    const invalid = await read(`${path}?datePostedDays=next-week`);
    assert.equal(invalid.status, 400, path);
    assert.ok(invalid.body.errors.some(error => error.path === 'datePostedDays'), path);
  }
});
