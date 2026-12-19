import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import User from '../src/models/User.js';
import Job from '../src/models/Job.js';
import Resume from '../src/models/Resume.js';
import CVRevision from '../src/models/CVRevision.js';
import { inspectResume } from '../src/utils/resumeFile.js';
import { requestResumePreparation, drainResumePreparations, getBaseResumeArtifact } from '../src/services/resumePreparationService.js';
import { requestTailoredResume, drainTailoredResumes, getTailoredResumeArtifact } from '../src/services/resumeTailoringService.js';
import { listCvRevisions, restoreCvRevision } from '../src/services/cvRevisionService.js';

Object.assign(process.env, {
  NODE_ENV: 'test', JWT_SECRET: 'retired-bank-local-test-secret-at-least-32-characters',
  PAYMENT_PROVIDER: 'razorpay', CORS_ORIGIN: 'https://app.jobverify.test',
});
const { createApp } = await import('../src/app.js');
const processingConsent = { version: '2026-11-14', accepted: true };
const dispatch = async () => {};
const bytes = Buffer.from('\\documentclass{article}\n\\begin{document}Asha Rao, asha@example.test. Built React applications.\\end{document}');
const generated = label => ({ latex: `\\documentclass{article}\n\\begin{document}Asha Rao. ${label}.\\end{document}`,
  pdf: Buffer.from(`%PDF-1.7\n${label}\n%%EOF`), pageCount: 1,
  facts: { name: 'Asha Rao', sourceText: 'Asha Rao built React applications.' }, modelVersion: 'local-test', styleVersion: 'test' });

test('retired candidate evidence leaves member routes unavailable and CV workflows independent of its storage', { timeout: 120000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ instanceOpts: [{ launchTimeout: 30000 }], replSet: { count: 1 },
    binary: { version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri(), { dbName: 'candidate_evidence_retirement', monitorCommands: true });
  const user = await User.create({ email: 'retired-bank@example.test', isVerified: true });
  const job = await Job.create({ title: 'React Engineer', company: 'Example', location: 'Pune, India', isPublicIndia: true,
    status: 'active', description: 'Build React applications.', fingerprint: 'retired-bank-job', sourceUrl: 'https://example.test/jobs/react', postedAt: new Date() });
  await User.updateOne({ _id: user._id }, { $set: { savedJobs: [job._id] } });
  await Resume.create({ _id: user._id, user: user._id, ...inspectResume('original.tex', bytes), data: bytes });
  // Existing private storage must be harmless; retirement does not migrate it.
  const retired = mongoose.connection.collection('candidateevidences');
  await retired.insertOne({ _id: user._id, user: user._id, version: 7, experiences: [], achievements: [] });

  await t.test('verified authenticated members receive the normal API 404 for every former endpoint', async () => {
    const server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const authorization = `Bearer ${jwt.sign({ id: String(user._id), sessionVersion: 0 }, process.env.JWT_SECRET)}`;
      assert.equal((await fetch(`${base}/api/user/profile`, { headers: { authorization } })).status, 200);
      const csrf = await fetch(`${base}/api/auth/csrf-token`);
      const { token } = await csrf.json();
      const cookie = csrf.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
      const headers = { authorization, cookie, 'x-csrf-token': token, origin: process.env.CORS_ORIGIN, 'content-type': 'application/json' };
      for (const [method, path] of [['GET', ''], ['GET', '/matches'],
        ...['experiences', 'achievements'].flatMap(collection => [['POST', `/${collection}`], ['PUT', `/${collection}/old-entry`], ['DELETE', `/${collection}/old-entry`]])]) {
        const response = await fetch(`${base}/api/user/candidate-evidence${path}`, { method, headers, ...(method === 'GET' ? {} : { body: '{}' }) });
        assert.equal(response.status, 404, `${method} ${path}`);
        assert.deepEqual(await response.json(), { success: false, message: 'API route not found.' });
      }
    } finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
  });

  await t.test('base generation, tailoring, downloads and old revision restore never query the retired collection', async () => {
    const bankCommands = [];
    const listener = event => {
      if (Object.values(event.command).some(value => value === 'candidateevidences')) bankCommands.push(event.commandName);
    };
    mongoose.connection.getClient().on('commandStarted', listener);
    try {
      await requestResumePreparation(user, { processingConsent, dispatch });
      assert.deepEqual(await drainResumePreparations({ generate: async input => {
        assert.equal(input.candidateEvidence, undefined);
        assert.match(input.source.text, /Built React applications/);
        return generated('base');
      } }), { attempted: 1, completed: 1, failed: 0 });
      const base = await listCvRevisions(user, { kind: 'base' });
      assert.equal(base.items.length, 1);
      assert.equal(base.items[0].evidenceVersion, undefined);
      // A revision written before retirement can retain extra metadata in Mongo.
      await CVRevision.collection.updateOne({ _id: base.currentRevisionId }, { $set: { evidenceSnapshot: { version: 7, hash: 'retired-metadata' } } });
      assert.ok((await getBaseResumeArtifact(user)).artifact);
      await requestTailoredResume(user, String(job._id), { processingConsent, dispatch });
      const result = await drainTailoredResumes({ generate: async input => {
        assert.equal(input.candidateEvidence, undefined);
        assert.match(input.source.text, /Built React applications/);
        return generated('tailored');
      } });
      assert.equal(result.completed, 1);
      assert.ok((await getTailoredResumeArtifact(user, String(job._id))).artifact);
      const tailoredScope = { kind: 'tailored', jobId: String(job._id) };
      const tailored = await listCvRevisions(user, tailoredScope);
      const restoredTailored = await restoreCvRevision(user, tailoredScope, tailored.currentRevisionId, { expectedCurrentRevisionId: tailored.currentRevisionId });
      assert.equal(restoredTailored.restoredFrom, tailored.currentRevisionId);
      const restored = await restoreCvRevision(user, { kind: 'base' }, base.currentRevisionId, { expectedCurrentRevisionId: base.currentRevisionId });
      assert.equal(restored.restoredFrom, base.currentRevisionId);
      assert.equal((await CVRevision.collection.findOne({ _id: base.currentRevisionId })).evidenceSnapshot.version, 7, 'stored historical metadata remains untouched');
      assert.equal((await CVRevision.collection.findOne({ _id: restored.id })).evidenceSnapshot, undefined, 'new revisions need no retired metadata');
      assert.ok((await getBaseResumeArtifact(user)).artifact);
      await Resume.updateOne({ _id: user._id }, { $set: { sha256: 'a'.repeat(64) } });
      await assert.rejects(restoreCvRevision(user, { kind: 'base' }, base.currentRevisionId, { expectedCurrentRevisionId: restored.id }), { statusCode: 409 });
      assert.deepEqual(bankCommands, [], 'CV operations must not read or write retired candidate storage');
    } finally { mongoose.connection.getClient().off('commandStarted', listener); }
  });
});
