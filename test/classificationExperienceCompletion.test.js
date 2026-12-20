import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';
import CompanyClassification from '../src/models/CompanyClassification.js';
import PipelineRun from '../src/models/PipelineRun.js';
import { resolvePostScrapeClassification } from '../src/services/postScrapeClassification.js';
import { createClassificationReport } from '../classification/reporting.js';

const prediction = { modelLabel: 'Full-time Experienced', fullDescriptionCovered: true, windows: 1,
  scores: { 'Full-time Experienced': .97, 'Full-time Fresher': .01, Intern: .01, Contract: .01 } };
const job = (fingerprint, extra = {}) => {
  const source = { fingerprint, title: 'Software Engineer', company: 'Completion Fixture', status: 'active',
    sourceDescription: 'Build and maintain production services. Minimum 12 years of professional experience required.' };
  const classification = resolvePostScrapeClassification(source, prediction, { mode: 'policy' });
  return { ...source, ...classification.resolved, classification,
    postClassification: { status: 'completed', mode: 'policy' }, ...extra };
};

test('single-worker completion purges once and GitHub reporting waits for every successful shard', { timeout: 90000 }, async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'experience-completion-'));
  const mongo = await MongoMemoryServer.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  await mongoose.connect(mongo.getUri());
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); await fs.rm(directory, { recursive: true, force: true }); });
  const hook = path.join(directory, 'model-fixtures.mjs');
  await fs.writeFile(hook, `import { registerHooks } from 'node:module';
    const fixtures = new Map(${JSON.stringify([
      ['./gliclassWorker.js', `export const startGliclassWorker = async () => ({ stop: async () => {}, classify: async () => (${JSON.stringify(prediction)}) });`],
      ['./lib/batchEligibilityPhase.js', 'export const refreshJobBatchEligibility = async () => ({ failed: 0 });'],
    ])});
    registerHooks({ resolve(specifier, context, next) {
      if (context.parentURL?.endsWith('/scripts/classifySavedJobs.js') && fixtures.has(specifier))
        return { url: 'data:text/javascript,' + encodeURIComponent(fixtures.get(specifier)), shortCircuit: true };
      return next(specifier, context);
    } });`);
  const run = (script, args = [], env = {}) => promisify(execFile)(process.execPath,
    ['--import', pathToFileURL(hook).href, fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args], {
      cwd: directory, windowsHide: true, timeout: 30000,
      env: { ...process.env, NODE_ENV: 'test', MONGO_URI: mongo.getUri(), PIPELINE_ID: '',
        POST_SCRAPE_CLASSIFICATION_MODE: 'policy', CLASSIFICATION_SHARD: '0', CLASSIFICATION_SHARD_COUNT: '1',
        CLASSIFICATION_BUDGET_SECONDS: '30', CLASSIFICATION_CONCURRENCY: '1', ...env },
    });

  await Job.create(job('single'));
  await Job.collection.insertOne({ company: 'Oracle', companyKey: 'oracle', companyDomain: 'oracle.com',
    title: 'Software Engineer', fingerprint: 'company-refresh-fixture', status: 'active', isPublicIndia: true,
    city: 'Bengaluru', country: 'India', jobType: 'Full-time Experienced',
    sourceDescription: 'Build and maintain production services. Minimum 3 years of professional experience required.' });
  await run('classifySavedJobs.js', [], { CLASSIFICATION_SHARD_COUNT: '4' });
  assert.equal(await Job.countDocuments({ fingerprint: 'single' }), 1, 'an individual shard must not purge');
  assert.equal(await CompanyClassification.countDocuments(), 0, 'an individual shard must not refresh companies');
  await run('classifySavedJobs.js');
  assert.equal(await Job.countDocuments({ fingerprint: 'single' }), 0);
  const companyProfile = await CompanyClassification.findById('oracle').lean();
  assert.equal(companyProfile?.businessModel, 'product');
  assert.equal(companyProfile?.industry, 'software');

  const pipelineId = randomUUID();
  await PipelineRun.collection.insertOne({ _id: pipelineId, status: 'running', revision: 0, target: 'github',
    stages: [{ key: 'scraper', enabled: true, status: 'completed' }, { key: 'rewrite', enabled: false, status: 'disabled' },
      { key: 'classification', enabled: true, status: 'running', githubRunId: 707, jobScope: 'new' }] });
  await Job.create([job('aggregate', { firstSeenPipelineId: pipelineId }), job('outside-scope', { firstSeenPipelineId: 'another-pipeline' })]);
  const artifacts = path.join(directory, '.cache', 'scraper-actions');
  await fs.mkdir(artifacts, { recursive: true });
  const writeShard = shard => fs.writeFile(path.join(artifacts, `classification-${shard}.json`), JSON.stringify({
    ...createClassificationReport(), mode: 'policy', shard, shardCount: 4, completed: 1, budgetExhausted: false,
  }));
  await Promise.all([0, 1, 2].map(writeShard));
  const reportEnv = { PIPELINE_STAGE: 'classification', GITHUB_RUN_ID: '707', PIPELINE_JOB_RESULT: 'success' };
  await assert.rejects(() => run('pipelineGithub.js', ['report'], reportEnv), error => error.code === 1);
  assert.equal(await Job.countDocuments({ fingerprint: 'aggregate' }), 1, 'missing shards must block cleanup');
  await writeShard(3);
  await assert.rejects(() => run('pipelineGithub.js', ['report'], { ...reportEnv, PIPELINE_JOB_RESULT: 'failure' }), error => error.code === 1);
  assert.equal(await Job.countDocuments({ fingerprint: 'aggregate' }), 1, 'failed workflows must block cleanup');
  await PipelineRun.updateOne({ _id: pipelineId }, { $set: { cancelRequestedAt: new Date() } });
  await run('pipelineGithub.js', ['report'], reportEnv);
  assert.equal(await Job.countDocuments({ fingerprint: 'aggregate' }), 1, 'a late cancellation must block cleanup');
  await PipelineRun.updateOne({ _id: pipelineId }, { $unset: { cancelRequestedAt: '' }, $set: { status: 'cancelled' } });
  await run('pipelineGithub.js', ['report'], reportEnv);
  assert.equal(await Job.countDocuments({ fingerprint: 'aggregate' }), 1, 'terminal pipelines must block cleanup');
  await PipelineRun.updateOne({ _id: pipelineId }, { $set: { status: 'running' } });
  await run('pipelineGithub.js', ['report'], reportEnv);
  assert.equal(await Job.countDocuments({ fingerprint: 'aggregate' }), 0);
  assert.equal(await Job.countDocuments({ fingerprint: 'outside-scope' }), 1);
  const pipeline = await PipelineRun.findById(pipelineId).lean();
  assert.equal(pipeline.stages.at(-1).summary.experienceCleanup.deletedCount, 1);
  assert.equal(pipeline.stages.at(-1).summary.companyClassification.totalCompanies, 1);
  assert.equal(pipeline.stages.at(-1).summary.companyClassification.classifiedCompanies, 1);
});
