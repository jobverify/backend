import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Job from '../src/models/Job.js';
import User from '../src/models/User.js';
import { WhatsAppChannelDelivery, WhatsAppChannelSchedule } from '../src/models/WhatsAppBroadcast.js';
import TelegramChannelDelivery from '../src/models/TelegramChannelDelivery.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createGowaProvider } from '../src/services/gowaProvider.js';
import { persistJobChangesWithAlertOutbox, recoverJobAlertOutbox } from '../src/services/jobAlertOutboxService.js';
import { stageWhatsAppChannelDeliveries } from '../src/services/whatsappBroadcastService.js';
import { dispatchScheduledWhatsAppAlert } from '../src/services/whatsappAlertScheduler.js';
import { whatsAppPublishingTime } from '../src/services/whatsappPublishingSchedule.js';
import { runWhatsAppAlertQueue } from '../scripts/whatsapp-channel-alerts.js';

const channelId = '120363400000001@newsletter';
const env = {
  WHATSAPP_CHANNEL_ID: channelId,
  WHATSAPP_CHANNEL_PUBLISH_ENABLED: 'true',
  WHATSAPP_CHANNEL_ACTIONS_ENABLED: 'true',
  GITHUB_PAT: 'fixture-test-only',
  GOWA_BASE_URL: 'https://gowa.example.test',
  GOWA_BASIC_AUTH: 'fixture:a-long-test-password',
  GOWA_DEVICE_ID: 'fixture-device',
};

test('WhatsApp publishing calculates minute, hour, and daily occurrences in IST', () => {
  const setAt = new Date('2026-12-05T02:00:00Z');
  const interval = (intervalMinutes, now) => whatsAppPublishingTime({ publishingSchedule: {
    mode: 'interval', intervalMinutes, time: '09:10',
  }, publishingScheduleSetAt: setAt }, new Date(now));
  assert.equal(interval(15, '2026-12-05T03:39:59Z').slot, null);
  assert.equal(interval(15, '2026-12-05T03:55:01Z').slot.toISOString(), '2026-12-05T03:55:00.000Z');
  assert.equal(interval(120, '2026-12-05T05:40:05Z').nextAt.toISOString(), '2026-12-05T07:40:00.000Z');
  const daily = whatsAppPublishingTime({ publishingSchedule: { mode: 'daily', time: '00:10' } }, new Date('2026-12-05T18:40:13Z'));
  assert.equal(daily.slot.toISOString(), '2026-12-05T18:40:00.000Z');
  assert.equal(daily.nextAt.toISOString(), '2026-12-06T18:40:00.000Z');
});

test('a scheduled run publishes one due GOWA alert from the classified outbox', { timeout: 90_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.2.6',
    downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) }, replSet: { count: 1 } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  Object.assign(process.env, env, { JWT_SECRET: 'whatsapp-broadcast-fixture-secret-at-least-32-characters' });
  const { default: adminRoutes } = await import('../src/routes/adminRoutes.js');
  await Promise.all([Job.init(), User.init(), WhatsAppChannelDelivery.init(), WhatsAppChannelSchedule.init()]);
  const admin = await User.create({ email: 'whatsapp-admin@example.test', isVerified: true, role: 'admin' });
  const member = await User.create({ email: 'member@example.test', isVerified: true });
  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));

  const request = async (suffix = '', method = 'GET', body, actor = admin) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/whatsapp-alerts${suffix}`, {
      method, headers: { authorization: `Bearer ${jwt.sign({ id: String(actor._id) }, process.env.JWT_SECRET)}`,
        'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };

  const posts = [];
  let sendStatus = 200;
  let isConnected = true;
  const success = results => Response.json({ code: 'SUCCESS', results });
  const provider = createGowaProvider(env, { fetcher: async (url, options) => {
    assert.equal(url.origin, env.GOWA_BASE_URL);
    if (url.pathname === '/app/info') return success({ version: '10.8.0' });
    if (url.pathname === `/devices/${env.GOWA_DEVICE_ID}/status`) {
      return success({ device_id: env.GOWA_DEVICE_ID, is_connected: isConnected, is_logged_in: true });
    }
    if (url.pathname === '/newsletter/info') {
      assert.equal(url.searchParams.get('newsletter_id'), channelId);
      return success({ id: channelId, state: { type: 'active' }, viewer_metadata: { role: 'admin' } });
    }
    assert.equal(url.pathname, '/send/message');
    posts.push({ ...JSON.parse(options.body), key: options.headers['Idempotency-Key'] });
    if (sendStatus === 200) return success({ message_id: `gowa-${posts.length}` });
    return new Response('', { status: sendStatus, headers: sendStatus === 429 ? { 'Retry-After': '120' } : {} });
  } });
  const lifecycle = [];
  const dispatches = [];
  async function dispatch() {
    return dispatchScheduledWhatsAppAlert({ env, request: async (_repo, route, options) => {
      if (route === '') return { default_branch: 'main' };
      assert.equal(route, '/actions/workflows/whatsapp-channel-alerts.yml/dispatches');
      assert.equal(options.method, 'POST');
      assert.equal(options.body.ref, 'main');
      dispatches.push(options.body.inputs.dispatch_token);
    } });
  }
  const recover = (options = {}) => runWhatsAppAlertQueue({ mode: 'publish', env, provider,
    runGowa: async (command, args) => {
      lifecycle.push(command);
      if (command === 'check' && (await args.provider.getConnection()).status !== 'WORKING') {
        throw new Error('The paired device is not connected.');
      }
    },
    ...options,
  });
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-05T03:30:00Z') });
  const at = iso => t.mock.timers.setTime(Date.parse(`2026-12-05T${iso}Z`));

  assert.equal((await request('', 'GET', undefined, member)).status, 403);
  const { data: { destinations, botReady } } = (await request()).data;
  assert.equal(botReady, true);
  assert.equal(destinations.length, 1);
  assert.equal(destinations[0].chatId, channelId);
  assert.equal(destinations[0].enabled, false);
  assert.deepEqual(destinations[0].postingWindows, []);
  assert.equal((await recover()).status, 'paused');
  assert.deepEqual(lifecycle, []);

  const template = '{company} is hiring {title}\n{jobUrl}';
  const preview = await request('/preview', 'POST', { template, sample: 'minimal' });
  assert.equal(preview.status, 200);
  assert.match(preview.data.data.text, /^Example Company is hiring Software Engineer\nhttps:\/\//);
  assert.equal(posts.length, 0);

  const config = { enabled: true, revision: 0, template,
    matchAll: false, filters: { company: ['Example'] },
    publishingSchedule: { mode: 'interval', intervalMinutes: 1, time: '09:00' },
    postingWindows: [{ startTime: '09:00', endTime: '09:30' }, { startTime: '16:00', endTime: '17:00' }] };
  assert.equal((await request('/channel', 'PUT', { ...config, chatId: '120363400000002@newsletter' })).status, 400);
  assert.equal((await request('/channel', 'PUT', { ...config, enabled: false, chatId: '120363400000002@newsletter' })).status, 400);
  assert.equal((await request('/channel', 'PUT', { ...config, template: '{jobUrl}'.repeat(9) })).status, 400);
  assert.equal((await request('/channel', 'PUT', { ...config, publishingSchedule: { mode: 'daily', time: '24:01' } })).status, 400);
  assert.equal((await request('/group', 'PUT', config)).status, 400);
  const saved = await request('/channel', 'PUT', config);
  assert.equal(saved.status, 200);
  assert.equal(saved.data.data.chatId, channelId);
  assert.deepEqual(saved.data.data.publishingSchedule, config.publishingSchedule);
  assert.equal((await request('/channel', 'PUT', { ...config, chatId: channelId })).status, 409);
  assert.equal(await dispatch(), null);

  const jobs = ['First', 'Second', 'Unmatched'];
  await persistJobChangesWithAlertOutbox(Job, jobs.map(title => ({ updateOne: {
    filter: { fingerprint: `whatsapp-${title}` }, upsert: true,
    update: { $set: { title, company: title === 'Unmatched' ? 'Other' : 'Example', city: 'Pune',
      status: 'active', sourceUrl: `https://example.test/jobs/${title}` } },
  } })));
  assert.deepEqual(await recoverJobAlertOutbox(), { completed: 3, failed: 0 });
  assert.equal(await WhatsAppChannelDelivery.countDocuments({ channel: channelId, status: 'queued' }), 2);
  assert.equal(await TelegramChannelDelivery.countDocuments(), 0);
  assert.equal((await recover({ mode: 'preview' })).queued, 2);
  await WhatsAppChannelSchedule.collection.updateOne({ _id: channelId }, { $set: { nextPostAt: new Date('2026-12-05T04:00:00Z') } });
  assert.equal(posts.length, 0);
  assert.deepEqual(dispatches, []);
  assert.deepEqual(lifecycle, []);

  await assert.rejects(recover({ env: { ...env, WHATSAPP_CHANNEL_PUBLISH_ENABLED: 'false' } }), /WHATSAPP_CHANNEL_PUBLISH_ENABLED/);
  await assert.rejects(recover({ env: { ...env, WHATSAPP_CHANNEL_ID: '120363400000002@newsletter' } }), /allowlist/);
  await assert.rejects(recover(), /backend scheduler/);
  assert.equal(posts.length, 0);
  isConnected = false;
  assert.ok(await dispatch());
  await assert.rejects(recover({ dispatchToken: dispatches[0] }), /not connected/);
  assert.equal(posts.length, 0);
  assert.deepEqual(lifecycle.splice(0), ['start', 'check', 'stop']);
  isConnected = true;
  at('03:31:00');
  assert.equal((await recover({ dispatchToken: dispatches[0] })).status, 'idle');
  await Promise.all([dispatch(), dispatch()]);
  assert.equal(dispatches.length, 2, 'Only one dispatch can reserve a schedule slot.');
  const outcomes = await Promise.all([recover({ dispatchToken: dispatches[1] }), recover({ dispatchToken: dispatches[1] })]);
  assert.deepEqual(outcomes.map(outcome => outcome.status).sort(), ['idle', 'sent']);
  assert.equal(posts.length, 1);
  assert.deepEqual(lifecycle.splice(0), ['start', 'check', 'stop']);
  assert.equal(await WhatsAppChannelDelivery.countDocuments({ status: 'queued' }), 1);
  assert.equal(posts[0].phone, channelId);
  assert.match(posts[0].message, /^Example is hiring (First|Second)\nhttps:\/\//);
  assert.match(posts[0].key, /^jobverify:whatsapp:\d+@newsletter:[a-f\d]{24}$/);

  at('03:32:00');
  sendStatus = 429;
  assert.ok(await dispatch(), 'The next publishing slot ignores the old randomized delay.');
  assert.equal((await recover({ dispatchToken: dispatches[2] })).status, 'retry_queued');
  const backoff = await WhatsAppChannelSchedule.findById(channelId).lean();
  assert.equal(backoff.retryAfterAt.toISOString(), '2026-12-05T03:34:00.000Z');
  assert.deepEqual(lifecycle.splice(0), ['start', 'check', 'stop']);
  at('03:33:00');
  assert.equal(await dispatch(), null, 'GOWA Retry-After still applies.');

  at('06:00:00');
  assert.equal(await dispatch(), null);
  assert.equal(posts.length, 2);
  assert.deepEqual(lifecycle, []);
  at('10:30:00');
  sendStatus = 503;
  assert.ok(await dispatch());
  assert.equal((await recover({ dispatchToken: dispatches[3] })).status, 'uncertain');
  assert.equal(posts.length, 3);
  assert.notEqual(posts[1].key, posts[0].key);
  assert.equal(posts[2].key, posts[1].key);
  assert.deepEqual(lifecycle.splice(0), ['start', 'check', 'stop']);
  at('10:51:00');
  assert.equal(await dispatch(), null);
  assert.equal(posts.length, 3, 'An uncertain send is not replayed.');
  assert.deepEqual(lifecycle, []);

  const log = (await request('/logs?destination=channel')).data.data;
  assert.deepEqual(log.map(row => row.status).sort(), ['sent', 'uncertain']);
  assert.equal(log.find(row => row.status === 'sent').providerMessageId, 'gowa-1');
  const cleared = await request('/channel/history', 'DELETE');
  assert.equal(cleared.data.data.clearedCount, 2);
  assert.deepEqual((await request('/logs?destination=channel')).data.data, []);
  await stageWhatsAppChannelDeliveries(await Job.find().lean());
  assert.equal(await WhatsAppChannelDelivery.countDocuments({ status: 'queued' }), 0, 'Hidden receipts still prevent duplicates.');

  delete process.env.WHATSAPP_CHANNEL_ID;
  const savedRevision = { ...config, revision: saved.data.data.revision };
  assert.equal((await request('/channel', 'PUT', savedRevision)).status, 409);
  const paused = await request('/channel', 'PUT', { ...savedRevision, enabled: false });
  assert.equal(paused.status, 200);
  assert.equal(paused.data.data.chatId, channelId);
});
