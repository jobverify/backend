import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Settings from '../src/models/WhatsAppChannelSettings.js';
import Batch from '../src/models/WhatsAppChannelBatch.js';
import { getWhatsAppChannelStatus, saveWhatsAppChannelSettings, publishWhatsAppChannelNow,
  recoverWhatsAppChannelPosts, whatsAppDigestSlot } from '../src/services/whatsappChannelService.js';

const channelId = '120363400000001@newsletter';
const morning = new Date('2026-12-20T04:00:00Z');
const due = new Date('2026-12-20T12:30:00Z');
const input = { enabled: true, channelId, time: '18:00', limit: 20 };
const digest = async () => ({ jobs: [{ id: '507f1f77bcf86cd799439011' },{ id: '507f1f77bcf86cd799439012' }],
  posts: [{ text: 'First verified job', jobCount: 1 },{ text: 'Second verified job', jobCount: 1 }] });
const provider = send => ({ assertChannel: async () => {}, getConnection: async () => ({ status: 'WORKING', channels: [{ id: channelId, name: 'Jobverify', role: 'OWNER' }] }),
  sendText: send || (async () => ({ providerMessageId: 'sent-id' })) });

test('WhatsApp schedule uses IST midnight and starts at the next future slot after settings change', () => {
  assert.equal(whatsAppDigestSlot(morning, '18:00').date, '2026-12-20');
  assert.equal(whatsAppDigestSlot(morning, '18:00').slot.toISOString(), '2026-12-20T12:30:00.000Z');
  assert.equal(whatsAppDigestSlot(new Date('2026-12-20T18:30:00Z'), '18:00').date, '2026-12-21');
});

test('WhatsApp daily publishing is durable, serialized and conservative about uncertain outcomes', { timeout: 90_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/',import.meta.url)) }, replSet: { count: 1 } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  const reset = async () => { await Settings.deleteMany({}); await Batch.deleteMany({}); };
  const save = (patch = {}, now = morning) => saveWhatsAppChannelSettings({ ...input, ...patch }, null, { now, provider: provider() });
  const run = (send, options = {}) => recoverWhatsAppChannelPosts({ now: due, provider: provider(send), digest, ...options });

  await t.test('defaults are disabled and status does not reveal provider credentials', async () => {
    const status = await getWhatsAppChannelStatus({ provider: null, now: morning });
    assert.equal(status.settings.enabled, false);
    assert.equal(status.settings.time, '18:00');
    assert.equal(status.configured, false);
    assert.equal(status.nextRunAt, null);
  });
  await t.test('invalid recipients, limits, times and unknown body fields are rejected', async () => {
    for (const patch of [{ channelId: '123@c.us' }, { limit: 500 }, { time: '24:00' }, { enabled: 'true' }, { apiKey: 'private' }]) {
      await assert.rejects(save(patch), e => e.statusCode === 400);
    }
    await assert.rejects(saveWhatsAppChannelSettings(input, null, { provider: null }), e => e.statusCode === 503);
  });
  await t.test('concurrent ticks send each part once, continue after restart, and do not replay a completed day', async () => {
    await reset(); await save(); const sent = [];
    const send = async item => { sent.push(item); return { providerMessageId: `id-${sent.length}` }; };
    await run(send, { now: new Date(due.getTime()-1) }); assert.equal(sent.length, 0);
    await Promise.all(Array.from({ length: 5 }, () => run(send)));
    assert.equal(sent.length, 1);
    await run(send); await run(send);
    assert.deepEqual(sent.map(x => x.text), ['First verified job','Second verified job']);
    assert.ok(sent.every(x => x.channelId === channelId));
    assert.equal((await Batch.findOne()).status,'sent');
    await publishWhatsAppChannelNow({ now: due, provider: provider(send), digest });
    assert.equal(sent.length,2);
  });
  await t.test('enabling after the scheduled time waits until the next day', async () => {
    await reset(); await save({}, new Date(due.getTime()+1)); let calls=0;
    await run(async () => { calls++; }); assert.equal(calls,0);
    assert.equal((await getWhatsAppChannelStatus({ provider: provider(), now: due })).nextRunAt,'2026-12-21T12:30:00.000Z');
  });
  await t.test('empty digest is recorded without sending and is not regenerated repeatedly', async () => {
    await reset(); await save(); let sends=0, builds=0;
    const empty=async()=>{ builds++; return {jobs:[],posts:[]}; };
    await run(async()=>{sends++;},{digest:empty}); await run(async()=>{sends++;},{digest:empty});
    assert.equal(sends,0); assert.equal(builds,1); assert.equal((await Batch.findOne()).status,'empty');
  });
  await t.test('timeout or malformed success holds the batch without replaying possibly delivered content', async () => {
    await reset(); await save(); let sends=0;
    const send=async()=>{ sends++; throw new Error('private upstream URL and credentials'); };
    await run(send); await run(send);
    const row=await Batch.findOne(); assert.equal(row.status,'uncertain'); assert.equal(sends,1);
    assert.doesNotMatch(JSON.stringify(await getWhatsAppChannelStatus({ provider: provider(),now:due })), /private upstream/);
  });
  await t.test('expired in-flight sends become uncertain instead of being resent', async () => {
    await reset(); await save(); await run();
    await Batch.updateOne({},{$set:{status:'sending','parts.1.status':'sending'}});
    let sends=0;await run(async()=>{sends++;});
    assert.equal(sends,0);assert.equal((await Batch.findOne()).status,'uncertain');
  });
  await t.test('only explicit 429 rejection is retried, at most three attempts', async () => {
    await reset();await save();let sends=0;
    const reject=async()=>{sends++;throw Object.assign(new Error('private'),{httpStatus:429,definitive:true,retryAfterSeconds:120});};
    await run(reject);await run(reject);assert.equal(sends,1);
    await run(reject,{now:new Date(due.getTime()+120_000)});
    await run(reject,{now:new Date(due.getTime()+240_000)});
    await run(reject,{now:new Date(due.getTime()+360_000)});
    assert.equal(sends,3);assert.equal((await Batch.findOne()).status,'failed');
  });
  await t.test('definite rejection fails without blind retries', async()=>{
    await reset();await save();let sends=0;
    const reject=async()=>{sends++;throw Object.assign(new Error('private'),{httpStatus:403,definitive:true});};
    await run(reject);await run(reject);assert.equal(sends,1);assert.equal((await Batch.findOne()).status,'failed');
  });
  await t.test('settings cannot change during a send, and a changed revision cannot send remaining old parts',async()=>{
    await reset();await save();let finish,started;
    const entered=new Promise(r=>{started=r;});const blocked=new Promise(r=>{finish=r;});
    const sending=run(async()=>{started();await blocked;return {providerMessageId:'sent'};});
    await entered;
    try {await assert.rejects(save({limit:50},due),e=>e.statusCode===409);}finally{finish();await sending;}
    await save({limit:50},due);let sends=0;await run(async()=>{sends++;});
    assert.equal(sends,0);assert.equal((await Batch.findOne()).status,'skipped');
  });
  await t.test('manual publishing uses the same receipts and can finish while daily scheduling is disabled',async()=>{
    await reset();await save({enabled:false});let sends=0;
    const p=provider(async()=>{sends++;return {providerMessageId:`id-${sends}`};});
    await recoverWhatsAppChannelPosts({now:due,provider:p,digest});assert.equal(sends,0);
    await publishWhatsAppChannelNow({now:due,provider:p,digest});assert.equal(sends,1);
    await recoverWhatsAppChannelPosts({now:due,provider:p,digest});assert.equal(sends,2);
    assert.equal((await Batch.findOne()).status,'sent');
  });
});
