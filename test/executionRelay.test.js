import assert from 'node:assert/strict';
import test from 'node:test';
import * as execution from '../src/runtime/executionRelay.js';
import { createAssistantService } from '../src/assistant/service.js';
import { readSiteSettings } from '../src/controllers/siteSettingsController.js';
import SiteSettings from '../src/models/SiteSettings.js';
const { executionFeatureForPath, jobVerificationAvailable } = execution;

test('runner ownership requires an explicit feature selection and excludes unselected queues', () => {
  assert.equal(execution.getExecutionRunnerFeatures?.({}), null);
  assert.throws(() => execution.getExecutionRunnerFeatures?.({ NODE_EXECUTION_RUNNER: 'true' }), /NODE_EXECUTION_FEATURES/);
  const owned = execution.getExecutionRunnerFeatures?.({ NODE_EXECUTION_RUNNER: 'true', NODE_EXECUTION_FEATURES: 'verification' });
  assert.deepEqual([...owned], ['verification']);
  assert.equal(owned.has('pipeline'), false);
  assert.equal(owned.has('auto-apply'), false);
  assert.throws(() => execution.getExecutionRunnerFeatures?.({ NODE_EXECUTION_RUNNER: 'true', NODE_EXECUTION_FEATURES: 'anything' }), /NODE_EXECUTION_FEATURES/);
});

test('execution paths use complete feature segments and reject encoded separators', () => {
  for (const path of ['/api/job-verifications', '/API/JOB-VERIFICATIONS/report']) assert.equal(executionFeatureForPath(path), 'verification');
  for (const path of ['/api/user/auto-apply-extra', '/api/admin/pipeline-extra', '/api/%61dmin/pipeline', '/api/admin/pipeline%2fusers', '/api/admin/pipeline\\users']) assert.equal(executionFeatureForPath(path), null);
});

test('public settings and assistant advertise verification only when a local or delegated verifier exists', async t => {
  const keys = ['JOB_VERIFICATION_ENABLED', 'NODE_EXECUTION_FEATURES', 'NODE_EXECUTION_ORIGIN', 'NODE_EXECUTION_SECRET'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  t.after(() => { for (const key of keys) { if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key]; } });
  Object.assign(process.env, { JOB_VERIFICATION_ENABLED: 'false', NODE_EXECUTION_FEATURES: '', NODE_EXECUTION_ORIGIN: 'https://runner.example.test', NODE_EXECUTION_SECRET: 'capability-tests-only-runner-secret-at-least-32-characters' });
  t.mock.method(SiteSettings, 'findById', () => ({ lean: async () => ({ assistantEnabled: true }) }));
  const service = createAssistantService({ model: async () => ({}) });
  for (const [features, expected] of [['', false], ['auto-apply,pipeline', false], ['verification', true]]) {
    process.env.NODE_EXECUTION_FEATURES = features;
    assert.equal(jobVerificationAvailable(), expected);
    assert.equal(service.capabilities({ assistantEnabled: true }).verificationEnabled, expected);
    let body;
    await readSiteSettings({}, { set() {}, json(value) { body = value; } }, error => { throw error; });
    assert.equal(body.data.jobVerificationEnabled, expected);
  }
  process.env.NODE_EXECUTION_FEATURES = '';
  process.env.JOB_VERIFICATION_ENABLED = 'true';
  assert.equal(jobVerificationAvailable(), true);
});
