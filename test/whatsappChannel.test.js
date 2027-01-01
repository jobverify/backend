import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Settings from '../src/models/WhatsAppChannelSettings.js';
import Batch from '../src/models/WhatsAppChannelBatch.js';
import { getWhatsAppChannelStatus, saveWhatsAppChannelSettings, publishWhatsAppChannelPart } from '../src/services/whatsappChannelService.js';

const channelId = '120363400000001@newsletter';
const due = new Date('2026-12-20T12:30:00Z');
const digest = async () => ({ jobs: [{ id: '507f1f77bcf86cd799439011' },{ id: '507f1f77bcf86cd799439012' }],
  posts: [{ text: 'First verified job', jobCount: 1 },{ text: 'Second verified job', jobCount: 1 }] });
const provider = send => ({ assertChannel: async () => {},
  sendText: send || (async () => ({ providerMessageId: 'sent-id' })) });

test('GOWA publishing persists parts, job limits and delivery outcomes', { timeout: 90_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/',import.meta.url)) }, replSet: { count: 1 } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  const reset = async () => { await Settings.deleteMany({}); await Batch.deleteMany({}); };
  const run = (send, options = {}) => publishWhatsAppChannelPart({ channelId, now: due, provider: provider(send), digest, ...options });

  await t.test('the admin status exposes the default job limit and delivery history', async () => {
    assert.deepEqual(await getWhatsAppChannelStatus(), { settings: { limit: 20 }, history: [] });
  });
  await t.test('job limit changes reject recipient overrides and unsupported values', async () => {
    for (const settings of [{ limit: 20, channelId: '123@c.us' }, { limit: 500 }, { limit: '20' }, { limit: 20, apiKey: 'private' }]) {
      await assert.rejects(saveWhatsAppChannelSettings(settings, null), e => e.statusCode === 400);
    }
    await assert.rejects(run(undefined, { channelId: '123@c.us' }), e => e.statusCode === 400);
  });
  await t.test('persisted parts continue after restart and a completed digest does not replay', async () => {
    await reset(); const sent = [];
    const send = async item => { sent.push(item); return { providerMessageId: `id-${sent.length}` }; };
    assert.equal((await run(send)).status, 'queued');
    await run(send); await run(send);
    assert.deepEqual(sent.map(x => x.text), ['First verified job','Second verified job']);
    assert.ok(sent.every(x => x.channelId === channelId));
    assert.equal((await Batch.findOne()).status,'sent');
    assert.equal(sent.length,2);
  });
  await t.test('empty digest is recorded without sending and is not regenerated repeatedly', async () => {
    await reset(); let sends=0, builds=0;
    const empty=async()=>{ builds++; return {jobs:[],posts:[]}; };
    await run(async()=>{sends++;},{digest:empty}); await run(async()=>{sends++;},{digest:empty});
    assert.equal(sends,0); assert.equal(builds,1); assert.equal((await Batch.findOne()).status,'empty');
  });
  await t.test('timeout or malformed success holds the batch without replaying possibly delivered content', async () => {
    await reset(); let sends=0;
    const send=async()=>{ sends++; throw new Error('private upstream URL and credentials'); };
    await run(send); await run(send);
    const row=await Batch.findOne(); assert.equal(row.status,'uncertain'); assert.equal(sends,1);
    assert.doesNotMatch(JSON.stringify(await getWhatsAppChannelStatus()), /private upstream/);
  });
  await t.test('expired in-flight sends become uncertain instead of being resent', async () => {
    await reset(); await run();
    await Batch.updateOne({},{$set:{status:'sending','parts.1.status':'sending'}});
    let sends=0;await run(async()=>{sends++;});
    assert.equal(sends,0);assert.equal((await Batch.findOne()).status,'uncertain');
  });
  await t.test('only explicit 429 rejection is retried, at most three attempts', async () => {
    await reset();let sends=0;
    const reject=async()=>{sends++;throw Object.assign(new Error('private'),{httpStatus:429,definitive:true,retryAfterSeconds:120});};
    await run(reject);await run(reject);assert.equal(sends,1);
    await run(reject,{now:new Date(due.getTime()+120_000)});
    await run(reject,{now:new Date(due.getTime()+240_000)});
    await run(reject,{now:new Date(due.getTime()+360_000)});
    assert.equal(sends,3);assert.equal((await Batch.findOne()).status,'failed');
  });
  await t.test('definite rejection fails without blind retries', async()=>{
    await reset();let sends=0;
    const reject=async()=>{sends++;throw Object.assign(new Error('private'),{httpStatus:403,definitive:true});};
    await run(reject);await run(reject);assert.equal(sends,1);assert.equal((await Batch.findOne()).status,'failed');
  });
  await t.test('a job limit saved during delivery only affects the next digest', async () => {
    await reset(); let finish,started;
    const entered=new Promise(r=>{started=r;});const blocked=new Promise(r=>{finish=r;});
    const limits = [];
    const trackLimit = async query => { limits.push(query.limit); return digest(); };
    const sending=run(async()=>{started();await blocked;return {providerMessageId:'sent'};}, { digest: trackLimit });
    await entered;
    try { assert.deepEqual(await saveWhatsAppChannelSettings({ limit: 50 }, null), { limit: 50 }); }
    finally { finish(); await sending; }
    assert.equal((await run(undefined, { digest: trackLimit })).status, 'sent');
    await run(undefined, { now: new Date(due.getTime() + 86_400_000), digest: trackLimit });
    assert.deepEqual(limits, ['20', '50']);
  });
});
