import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';
import { saveToDB } from '../scraper-support/utils/saveToDB.js';

test('scrape availability merges atomically with a detail check committed after the initial read', async t => {
  const mongo = await MongoMemoryServer.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  const url = 'https://hrmax.myadrenalin.com/CandidateMAX/#/?CompanyID=ECON';
  const base = { title: 'Machine Learning Engineer Trainee', company: 'VisAI Labs',
    location: 'Chennai, India', city: 'Chennai', country: 'India', jobId: 'VisAI-003',
    applyUrl: url, sourceUrl: 'https://visailabs.com/careers/', applicationUrlIsGeneric: true,
    description: 'Build and test computer vision products with the engineering team.' };
  const observation = (status, time, lastVerifiedAt) => ({ url, status, checkedAt: new Date(time),
    lastVerifiedAt: new Date(lastVerifiedAt || time), nextCheckAt: new Date('2026-12-22'), failureCount: status === 'available' ? 0 : 1 });
  const options = { enqueueAlerts: false, enrichPublicExperience: false, refreshDatasetSummary: false,
    replaceExisting: false, now: new Date('2026-12-20T12:00:00Z') };
  await saveToDB([{ ...base, applicationAvailability: observation('available', '2026-12-20T08:00:00Z') }], 'visailabs', options);
  const originalBulkWrite = Job.bulkWrite.bind(Job);
  let concurrent;
  t.mock.method(Job, 'bulkWrite', async (operations, config) => {
    if (concurrent && operations.some(op => op.updateOne?.update?.$set?.fingerprint)) {
      const value = concurrent; concurrent = null;
      await Job.collection.updateOne({ jobId: 'VisAI-003' }, { $set: { applicationAvailability: value } });
    }
    return originalBulkWrite(operations, config);
  });
  concurrent = observation('temporarily_unavailable', '2026-12-20T09:00:00Z', '2026-12-20T08:00:00Z');
  await saveToDB([{ ...base, applicationAvailability: observation('available', '2026-12-20T08:30:00Z') }], 'visailabs', options);
  let stored = await Job.findOne({ jobId: 'VisAI-003' }).lean();
  assert.equal(stored.applicationAvailability.status, 'temporarily_unavailable');
  assert.equal(stored.applicationAvailability.checkedAt.toISOString(), '2026-12-20T09:00:00.000Z');
  concurrent = observation('available', '2026-12-20T10:00:00Z');
  await saveToDB([{ ...base, applicationAvailability: observation('temporarily_unavailable',
    '2026-12-20T11:00:00Z', '2026-12-20T08:00:00Z') }], 'visailabs', options);
  stored = await Job.findOne({ jobId: 'VisAI-003' }).lean();
  assert.equal(stored.applicationAvailability.status, 'temporarily_unavailable');
  assert.equal(stored.applicationAvailability.lastVerifiedAt.toISOString(), '2026-12-20T10:00:00.000Z');
  assert.equal(stored.status, 'active');
  const peer = await Job.create({ ...base, jobId: 'VisAI-002', title: 'QA Analyst Trainee',
    fingerprint: 'availability-peer', applicationAvailability: observation('available', '2026-12-20T10:30:00Z') });
  const neverVerified = await Job.create({ ...base, jobId: 'VisAI-004', title: 'Full Stack Engineer Trainee',
    fingerprint: 'availability-unverified-peer', applicationAvailability: { ...observation('unverified', '2026-12-20T10:30:00Z'), lastVerifiedAt: null } });
  const { refreshApplicationAvailability } = await import('../src/services/applicationAvailabilityService.js');
  await refreshApplicationAvailability(stored, { check: async () => observation('temporarily_unavailable',
    '2026-12-20T11:30:00Z', '2026-12-20T10:00:00Z') });
  const peerAfter = await Job.findById(peer._id).lean();
  assert.equal(peerAfter.applicationAvailability.status, 'temporarily_unavailable');
  assert.equal(peerAfter.applicationAvailability.lastVerifiedAt.toISOString(), '2026-12-20T10:30:00.000Z');
  assert.equal((await Job.findById(neverVerified._id).lean()).applicationAvailability.lastVerifiedAt, null);

});
