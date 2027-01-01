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
import { recoverWhatsAppChannelAlerts, stageWhatsAppChannelDeliveries } from '../src/services/whatsappBroadcastService.js';

const channelId = '120363400000001@newsletter';
const env = {
  WHATSAPP_CHANNEL_ID: channelId,
  WHATSAPP_CHANNEL_PUBLISH_ENABLED: 'true',
  GOWA_BASE_URL: 'https://gowa.example.test',
  GOWA_BASIC_AUTH: 'fixture:a-long-test-password',
  GOWA_DEVICE_ID: 'fixture-device',
};

test('the WhatsApp admin configuration drives per-job GOWA delivery through the classified outbox', { timeout: 90_000 }, async t => {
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
    return sendStatus === 200 ? success({ message_id: `gowa-${posts.length}` }) : new Response('', { status: sendStatus });
  } });
  const recover = () => recoverWhatsAppChannelAlerts({ env, provider });
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-05T03:30:00Z') });
  const at = iso => t.mock.timers.setTime(Date.parse(`2026-12-05T${iso}Z`));

  assert.equal((await request('', 'GET', undefined, member)).status, 403);
  const { data: { destinations, botReady } } = (await request()).data;
  assert.equal(botReady, true);
  assert.equal(destinations.length, 1);
  assert.equal(destinations[0].chatId, channelId);
  assert.equal(destinations[0].enabled, false);
  assert.deepEqual(destinations[0].postingWindows, []);

  const template = '{company} is hiring {title}\n{jobUrl}';
  const preview = await request('/preview', 'POST', { template, sample: 'minimal' });
  assert.equal(preview.status, 200);
  assert.match(preview.data.data.text, /^Example Company is hiring Software Engineer\nhttps:\/\//);
  assert.equal(posts.length, 0);

  const config = { enabled: true, chatId: channelId, revision: 0, template,
    matchAll: false, filters: { company: ['Example'] }, minIntervalMinutes: 20, maxIntervalMinutes: 20,
    postingWindows: [{ startTime: '09:00', endTime: '09:30' }, { startTime: '16:00', endTime: '17:00' }] };
  assert.equal((await request('/channel', 'PUT', { ...config, chatId: '120363400000002@newsletter' })).status, 400);
  assert.equal((await request('/channel', 'PUT', { ...config, template: '{jobUrl}'.repeat(9) })).status, 400);
  assert.equal((await request('/group', 'PUT', config)).status, 400);
  assert.equal((await request('/channel', 'PUT', config)).status, 200);
  assert.equal((await request('/channel', 'PUT', config)).status, 409);

  const jobs = ['First', 'Second', 'Unmatched'];
  await persistJobChangesWithAlertOutbox(Job, jobs.map(title => ({ updateOne: {
    filter: { fingerprint: `whatsapp-${title}` }, upsert: true,
    update: { $set: { title, company: title === 'Unmatched' ? 'Other' : 'Example', city: 'Pune',
      status: 'active', sourceUrl: `https://example.test/jobs/${title}` } },
  } })));
  assert.deepEqual(await recoverJobAlertOutbox(), { completed: 3, failed: 0 });
  assert.equal(await WhatsAppChannelDelivery.countDocuments({ channel: channelId, status: 'queued' }), 2);
  assert.equal(await TelegramChannelDelivery.countDocuments(), 0);
  await recover();
  assert.equal(posts.length, 0);

  at('03:50:00');
  await recoverWhatsAppChannelAlerts({ env: { ...env, WHATSAPP_CHANNEL_PUBLISH_ENABLED: 'false' }, provider });
  assert.equal(posts.length, 0);
  isConnected = false;
  await assert.rejects(recover(), /not connected/);
  assert.equal(posts.length, 0);
  isConnected = true;
  at('03:51:00');
  await Promise.all([recover(), recover()]);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].phone, channelId);
  assert.match(posts[0].message, /^Example is hiring (First|Second)\nhttps:\/\//);
  assert.match(posts[0].key, /^jobverify:whatsapp:\d+@newsletter:[a-f\d]{24}$/);
  const next = await WhatsAppChannelSchedule.findById(channelId).lean();
  assert.equal(next.nextPostAt.toISOString(), '2026-12-05T10:30:00.000Z');

  at('06:00:00');
  await recover();
  assert.equal(posts.length, 1);
  at('10:30:00');
  sendStatus = 503;
  await recover();
  assert.equal(posts.length, 2);
  assert.notEqual(posts[1].key, posts[0].key);
  at('10:51:00');
  await recover();
  assert.equal(posts.length, 2, 'An uncertain send is not replayed.');

  const log = (await request('/logs?destination=channel')).data.data;
  assert.deepEqual(log.map(row => row.status).sort(), ['sent', 'uncertain']);
  assert.equal(log.find(row => row.status === 'sent').providerMessageId, 'gowa-1');
  const cleared = await request('/channel/history', 'DELETE');
  assert.equal(cleared.data.data.clearedCount, 2);
  assert.deepEqual((await request('/logs?destination=channel')).data.data, []);
  await stageWhatsAppChannelDeliveries(await Job.find().lean());
  assert.equal(await WhatsAppChannelDelivery.countDocuments({ status: 'queued' }), 0, 'Hidden receipts still prevent duplicates.');
});
