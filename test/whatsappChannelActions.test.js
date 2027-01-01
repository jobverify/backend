import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Settings from '../src/models/WhatsAppChannelSettings.js';
import Batch from '../src/models/WhatsAppChannelBatch.js';
import { getWhatsAppChannelStatus, saveWhatsAppDigestTemplate } from '../src/services/whatsappChannelService.js';
import { readWhatsAppChannelActionsConfig, runWhatsAppChannelActions } from '../src/services/whatsappChannelActions.js';

process.env.FRONTEND_ORIGIN = 'https://www.jobverify.in';

const channelId = '120363400000001@newsletter';
const due = new Date('2026-12-20T12:37:00Z');
const other = '120363400000002@newsletter';
const digest = async () => ({ jobs: [{ id: 'job-1' }, { id: 'job-2' }], posts: [{ text: 'First public job', jobCount: 1 }, { text: 'Second public job', jobCount: 1 }] });
const provider = sendText => ({ getConnection: async () => ({ status: 'WORKING', channels: [] }), assertChannel: async () => {},
  sendText: sendText || (async () => ({ providerMessageId: 'confirmed-id' })) });

test('Actions config defaults to preview and requires explicit publish enablement and a Channel allowlist', () => {
  const env = { WHATSAPP_CHANNEL_ID: channelId };
  assert.deepEqual(readWhatsAppChannelActionsConfig(env, []), { mode: 'preview', channelId, publishEnabled: false });
  assert.throws(() => readWhatsAppChannelActionsConfig(env, ['publish']), /enable/);
  assert.equal(readWhatsAppChannelActionsConfig({ ...env, WHATSAPP_CHANNEL_PUBLISH_ENABLED: 'true' }, ['publish']).mode, 'publish');
  assert.throws(() => readWhatsAppChannelActionsConfig({ ...env, WHATSAPP_CHANNEL_MODE: 'publish' }, []), /enable/);
  for (const args of [['--force'], ['publish', '--date=2026-12-19'], ['preview', 'other']]) assert.throws(() => readWhatsAppChannelActionsConfig(env, args));
  assert.throws(() => readWhatsAppChannelActionsConfig({ WHATSAPP_CHANNEL_ID: '123@s.whatsapp.net' }, []), /Channel/);
});

test('Actions runner uses the real receipt store and publisher without replaying sent or unknown content', { timeout: 90_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)) }, replSet: { count: 1 } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  const reset = async () => { await Settings.deleteMany({}); await Batch.deleteMany({}); };
  const run = (options = {}) => runWhatsAppChannelActions({ channelId, mode: 'publish', publishEnabled: true, provider: provider(), digest, now: () => due, ...options });

  await t.test('preview reads the canonical digest without saving settings, receipts or sending', async () => {
    let sends = 0;
    const seen = [];
    const result = await run({ mode: 'preview', publishEnabled: false, provider: provider(async () => { sends++; }),
      digest: async (query, now) => { seen.push([query, now.toISOString()]); return digest(); } });
    assert.deepEqual(result, { mode: 'preview', date: '2026-12-20', status: 'preview', jobCount: 2, postCount: 2, sentCount: 0, receiptStatus: null });
    assert.deepEqual(seen, [[{ date: '2026-12-20', limit: '20' }, '2026-12-20T12:37:00.000Z']]);
    assert.equal(sends, 0);
    assert.equal(await Settings.countDocuments(), 0);
    assert.equal(await Batch.countDocuments(), 0);
  });
  await t.test('publishing needs its explicit gate and a paired connection before any DB writes', async () => {
    await reset();
    await assert.rejects(run({ publishEnabled: false }), /enable/);
    await assert.rejects(run({ provider: { ...provider(), getConnection: async () => ({ status: 'NOT_READY' }) } }), /pair|ready/i);
    await assert.rejects(run({ provider: null }), /GOWA/);
    assert.equal(await Settings.countDocuments(), 0);
    assert.equal(await Batch.countDocuments(), 0);
  });
  await t.test('preview and publishing use the saved template while an existing batch keeps its snapshot', async () => {
    await reset();
    const firstTemplate = 'Today’s openings\n{jobs}';
    const nextTemplate = 'New postings\n{jobs}';
    await saveWhatsAppDigestTemplate({ template: firstTemplate });
    const seen = [];
    const renderedDigest = async (_query, _now, { template }) => {
      seen.push(template);
      const result = await digest();
      return { ...result, posts: result.posts.map(post => ({ ...post, text: template.replace('{jobs}', post.text) })) };
    };
    await run({ mode: 'preview', digest: renderedDigest });
    const sent = [];
    const result = await run({ digest: renderedDigest, provider: provider(async ({ text }) => {
      sent.push(text);
      if (sent.length === 1) await saveWhatsAppDigestTemplate({ template: nextTemplate });
      return { providerMessageId: `part-${sent.length}` };
    }) });
    assert.equal(result.status, 'sent');
    assert.deepEqual(sent, ['Today’s openings\nFirst public job', 'Today’s openings\nSecond public job']);
    await run({ mode: 'preview', digest: renderedDigest, now: () => new Date(due.getTime() + 86_400_000) });
    assert.deepEqual(seen, [firstTemplate, firstTemplate, nextTemplate]);
  });
  await t.test('one run drains all parts with stable unique idempotency keys, and restart is a no-op', async () => {
    await reset(); const sends = [];
    const p = provider(async item => { sends.push(item); return { providerMessageId: `id-${sends.length}` }; });
    const result = await run({ provider: p });
    assert.equal(result.status, 'sent'); assert.equal(result.sentCount, 2);
    assert.deepEqual(sends.map(x => [x.channelId, x.text]), [[channelId, 'First public job'], [channelId, 'Second public job']]);
    assert.deepEqual(sends.map(x => x.idempotencyKey), [
      'jobverify:whatsapp:120363400000001@newsletter:2026-12-20:0',
      'jobverify:whatsapp:120363400000001@newsletter:2026-12-20:1',
    ]);
    await run({ provider: p, digest: () => { throw new Error('must reuse snapshot'); } });
    assert.equal(sends.length, 2);
    const cfg = await Settings.findById('global').lean();
    assert.equal(cfg.channelId, channelId);
    const preview = await run({ mode: 'preview', provider: p, digest: () => { throw new Error('must reuse snapshot'); } });
    assert.equal(preview.receiptStatus, 'sent'); assert.equal(preview.sentCount, 2);
  });
  await t.test('the destination lock remains enforced for settings with a prior server schedule', async () => {
    await reset();
    await Settings.collection.insertOne({ _id: 'global', channelId: other, limit: 20, revision: 1, enabled: true, time: '18:00' });
    await assert.rejects(run(), /destination|Channel/i);
    assert.equal((await Settings.findById('global')).channelId, other);
    assert.equal(await Batch.countDocuments(), 0);
    await Settings.updateOne({}, { $set: { channelId } });
    assert.equal((await run()).status, 'sent');
  });
  await t.test('provider rejection or uncertain outcome stops immediately and cannot be blindly resent', async () => {
    for (const error of [new Error('private-secret'), Object.assign(new Error('private-secret'), { definitive: true, httpStatus: 403 })]) {
      await reset(); let sends = 0;
      const p = provider(async () => { sends++; throw error; });
      const result = await run({ provider: p });
      assert.equal(result.status, error.definitive ? 'failed' : 'uncertain');
      assert.doesNotMatch(JSON.stringify(result), /private-secret/);
      await run({ provider: p }); assert.equal(sends, 1);
    }
  });
  await t.test('rate limiting returns the queued receipt promptly and reuses the same part key later', async () => {
    await reset(); const keys = [];
    const p = provider(async item => { keys.push(item.idempotencyKey); throw Object.assign(new Error('private'), { definitive: true, httpStatus: 429, retryAfterSeconds: 120 }); });
    const result = await run({ provider: p });
    assert.equal(result.status, 'queued'); assert.equal(result.reason, 'rate_limited');
    assert.equal(new Date(result.nextAttemptAt).toISOString(), '2026-12-20T12:39:00.000Z');
    await run({ provider: p }); assert.equal(keys.length, 1);
    await run({ provider: p, now: () => new Date(due.getTime() + 120_000) });
    assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
  });
  await t.test('earlier batches remain visible and unfinished parts are held for review', async () => {
    await reset();
    const id = `${channelId}:2026-12-20`;
    await Batch.create({ _id: id, channelId, date: '2026-12-20', revision: 1, trigger: 'schedule', executor: 'server',
      status: 'queued', jobCount: 1, parts: [{ text: 'Earlier digest', jobCount: 1 }] });
    let sends = 0;
    const options = { provider: provider(async () => { sends++; return { providerMessageId: 'unexpected-send' }; }) };
    assert.equal((await run({ ...options, mode: 'preview' })).receiptStatus, 'queued');
    await assert.rejects(run(options), /previous publisher/);
    assert.equal((await Batch.findById(id)).status, 'queued');
    await Batch.updateOne({ _id: id }, { $set: { status: 'sent', 'parts.0.status': 'sent' } });
    const completed = await run(options);
    assert.equal(completed.status, 'sent');
    assert.equal((await getWhatsAppChannelStatus()).history[0].executor, 'server');
    assert.equal(sends, 0);
  });
  await t.test('an empty digest finishes successfully without sending', async () => {
    await reset(); let sends = 0;
    const result = await run({ provider: provider(async () => { sends++; }), digest: async () => ({ jobs: [], posts: [] }) });
    assert.equal(result.status, 'empty'); assert.equal(sends, 0);
  });
  await t.test('overlapping invocations share the lease and cannot send a part twice', async () => {
    await reset(); let started, release; const sends = [];
    const entered = new Promise(resolve => { started = resolve; });
    const blocked = new Promise(resolve => { release = resolve; });
    const p = provider(async item => { sends.push(item.text); if (sends.length === 1) { started(); await blocked; } return { providerMessageId: `id-${sends.length}` }; });
    const first = run({ provider: p }); await entered;
    try { await assert.rejects(run({ provider: p }), /progress/i); } finally { release(); await first; }
    assert.deepEqual(sends, ['First public job', 'Second public job']);
  });
  await t.test('a changed destination during readiness cannot be published or overwritten', async () => {
    await reset(); await Settings.create({ _id: 'global', channelId });
    let sends = 0;
    const p = { ...provider(async () => { sends++; }), getConnection: async () => {
      await Settings.updateOne({}, { $set: { channelId: other }, $inc: { revision: 1 } });
      return { status: 'WORKING' };
    } };
    await assert.rejects(run({ provider: p }), /destination|Channel/i);
    assert.equal(sends, 0); assert.equal((await Settings.findById('global')).channelId, other);
  });
  await t.test('midnight or an exceeded budget stops before the first POST and never creates tomorrow content', async () => {
    for (const [start, end] of [['2026-12-20T18:29:59Z', '2026-12-20T18:30:00Z'], ['2026-12-20T12:37:00Z', '2026-12-20T12:40:01Z']]) {
      await reset(); let clock = new Date(start), sends = 0;
      const p = { ...provider(async () => { sends++; }), assertChannel: async () => { clock = new Date(end); } };
      await assert.rejects(run({ provider: p, now: () => clock }), /midnight|budget/i);
      assert.equal(sends, 0);
      assert.equal(await Batch.countDocuments({ date: '2026-12-21' }), 0);
    }
  });
  await t.test('the guard is checked again after digest generation, before marking a send in flight', async () => {
    await reset(); let clock = due, sends = 0;
    await assert.rejects(run({ provider: provider(async () => { sends++; }), now: () => clock,
      digest: async () => { clock = new Date('2026-12-20T12:40:01Z'); return digest(); } }), /budget/i);
    assert.equal(sends, 0);
    assert.equal((await Batch.findOne()).parts[0].status, 'queued');
  });
  await t.test('a midnight rollover between clock reads cannot snapshot the following day', async () => {
    await reset(); let reads = 0; const dates = [];
    const start = new Date('2026-12-20T18:29:59Z'), nextDay = new Date('2026-12-20T18:30:00Z');
    await assert.rejects(run({ now: () => ++reads >= 4 ? nextDay : start,
      digest: async query => { dates.push(query.date); return digest(); } }), /midnight/i);
    assert.deepEqual(dates, ['2026-12-20']);
    assert.equal(await Batch.countDocuments({ date: '2026-12-21' }), 0);
  });
  await t.test('a transaction that completes after the send window holds its part without a POST', async () => {
    const transaction = mongoose.connection.transaction;
    for (const [start, end] of [['2026-12-20T18:29:59Z', '2026-12-20T18:30:01Z'], ['2026-12-20T12:37:00Z', '2026-12-20T12:40:01Z']]) {
      await reset(); let clock = new Date(start), sends = 0;
      // Keep the real durable transition; only advance time after it commits.
      mongoose.connection.transaction = async (...args) => {
        const result = await transaction.apply(mongoose.connection, args);
        clock = new Date(end);
        return result;
      };
      try {
        await assert.rejects(run({ now: () => clock, provider: provider(async () => { sends++; return { providerMessageId: 'too-late' }; }) }), /midnight|budget/i);
        assert.equal(sends, 0);
        const row = await Batch.findOne().lean();
        assert.equal(row.status, 'uncertain');
        assert.equal(row.parts[0].status, 'uncertain');
        assert.equal(row.reason, 'send_window_ended');
      } finally { mongoose.connection.transaction = transaction; }
    }
  });
});
