import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Settings from '../models/WhatsAppChannelSettings.js';
import Batch from '../models/WhatsAppChannelBatch.js';
import { getWhatsAppDigest } from './whatsappDigest.js';
import { createWahaProvider, isWhatsAppChannelId } from './wahaProvider.js';
import { APIError } from '../middleware/errorHandler.js';

const LEASE_MS = 180_000;
const availableLease = now => ({ $or: [{ claimToken: null }, { claimExpiresAt: { $lte: now } }] });
const terminal = row => row && !['queued','sending'].includes(row.status);
function canUseExecutor(row, executor, manual) {
  if (!row || terminal(row) || (row.executor || 'server') === executor) return true;
  if (manual) throw new APIError(409, 'This queued batch belongs to another publisher. Continue it through its original server or GitHub Actions workflow.');
  return false;
}
export function whatsAppDigestSlot(now, time) {
  const date = new Date(now.getTime()+330*60_000).toISOString().slice(0,10);
  return { date, slot: new Date(`${date}T${time}:00+05:30`) };
}
async function settings() {
  try { return await Settings.findByIdAndUpdate('global', { $setOnInsert: { _id: 'global' } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean(); }
  catch (error) { if (error.code !== 11000) throw error; return Settings.findById('global').lean(); }
}
function publicSettings(cfg) {
  return { enabled: cfg.enabled, channelId: cfg.channelId, time: cfg.time, limit: cfg.limit, revision: cfg.revision };
}
function receipt(row) {
  return { id: row._id, date: row.date, channelId: row.channelId, trigger: row.trigger,
    executor: row.executor || 'server',
    status: row.status, jobCount: row.jobCount, postCount: row.parts.length,
    sentCount: row.parts.filter(p=>p.status==='sent').length, reason: row.reason,
    createdAt: row.createdAt, nextAttemptAt: row.nextAttemptAt,
    parts: row.parts.map((p,index)=>({ index, status:p.status, reason:p.reason, sentAt:p.sentAt, providerMessageId:p.providerMessageId })) };
}

export async function getWhatsAppChannelStatus({ provider, now = new Date() } = {}) {
  const cfg = await settings();
  if (provider === undefined) { try { provider = createWahaProvider(); } catch { provider = null; } }
  const [history, connection] = await Promise.all([
    Batch.find({}).sort({ createdAt:-1, _id:-1 }).limit(20).lean(),
    provider ? provider.getConnection().catch(()=>({ status:'UNAVAILABLE',channels:[] })) : { status:'NOT_CONFIGURED', channels:[] },
  ]);
  const { slot } = whatsAppDigestSlot(now,cfg.time);
  const next = slot > now && slot >= cfg.effectiveFrom ? slot : new Date(slot.getTime()+86_400_000);
  return { configured: Boolean(provider), connection, settings:publicSettings(cfg), timezone:'Asia/Kolkata',
    nextRunAt: cfg.enabled ? next.toISOString() : null, history:history.map(receipt) };
}

export async function saveWhatsAppChannelSettings(input, actor, { provider = createWahaProvider(), now = new Date() } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(k=>!['enabled','channelId','time','limit'].includes(k))
    || typeof input.enabled !== 'boolean' || typeof input.channelId !== 'string'
    || (input.channelId !== '' && !isWhatsAppChannelId(input.channelId)) || (input.enabled && !input.channelId)
    || typeof input.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)
    || ![10,20,50].includes(input.limit)) throw new APIError(400,'Choose a Channel, daily IST time and 10, 20 or 50 jobs.');
  if (input.enabled) {
    if (!provider) throw new APIError(503,'Configure and connect WAHA on the server before enabling publishing.');
    await provider.assertChannel(input.channelId);
  }
  await settings();
  const cfg = await Settings.findOneAndUpdate({ _id:'global', ...availableLease(now) },
    { $set:{ ...input, effectiveFrom:now, updatedBy:actor || null }, $inc:{revision:1} },{new:true}).lean();
  if (!cfg) throw new APIError(409,'Publishing is in progress. Try saving again shortly.');
  return publicSettings(cfg);
}

export async function recoverWhatsAppChannelPosts(options = {}) { return processPost(options); }
export async function publishWhatsAppChannelNow(options = {}) { return processPost({ ...options, manual:true }); }

async function processPost({ provider = createWahaProvider(), now = new Date(), digest = getWhatsAppDigest, manual = false,
  expectedChannelId, beforeSend } = {}) {
  if (!provider) {
    if (manual) throw new APIError(503,'Configure and connect WAHA on the server before publishing.');
    return null;
  }
  let cfg = await settings();
  if (expectedChannelId !== undefined) {
    if (!isWhatsAppChannelId(expectedChannelId)) throw new APIError(400, 'Configure an allowed WhatsApp Channel destination.');
    // Actions may initialize an empty destination, but must never replace a saved
    // destination or run alongside the server scheduler. Revision + lease make
    // initialization serialize with both admin saves and other publishers.
    if (!cfg.channelId && !cfg.enabled) {
      cfg = await Settings.findOneAndUpdate({ _id:'global', revision:cfg.revision, channelId:'', enabled:false, ...availableLease(now) },
        { $set:{channelId:expectedChannelId,effectiveFrom:now}, $inc:{revision:1} }, {new:true}).lean();
      if (!cfg) throw new APIError(409, 'Publishing settings changed or publishing is in progress. Refresh delivery history.');
    }
    if (cfg.enabled) throw new APIError(409, 'Disable the server scheduler before publishing through Actions.');
    if (cfg.channelId !== expectedChannelId) throw new APIError(409, 'The saved Channel destination differs from the Actions allowlist.');
  }
  if (!isWhatsAppChannelId(cfg.channelId)) {
    if (manual) throw new APIError(400,'Save a WhatsApp Channel before publishing.');
    return null;
  }
  const { date, slot } = whatsAppDigestSlot(now,cfg.time);
  const id = `${cfg.channelId}:${date}`;
  const executor = expectedChannelId === undefined ? 'server' : 'github-actions';
  let batch = await Batch.findById(id).lean();
  if (terminal(batch)) return receipt(batch);
  if (!canUseExecutor(batch, executor, manual)) return null;
  if (!batch && !manual && (!cfg.enabled || now < slot || cfg.effectiveFrom > slot)) return null;
  if (batch && !manual && !cfg.enabled && batch.trigger !== 'manual' && batch.revision === cfg.revision) return null;
  const token = randomUUID();
  const owned = { _id:'global',claimToken:token,revision:cfg.revision };
  const claim = await Settings.findOneAndUpdate({ _id:'global',revision:cfg.revision,...availableLease(now) },
    {$set:{claimToken:token,claimExpiresAt:new Date(now.getTime()+LEASE_MS)}},{new:true}).lean();
  if (!claim) {
    if (manual) throw new APIError(409,'Publishing is already in progress. Refresh delivery history shortly.');
    return null;
  }
  try {
    batch = await Batch.findById(id).lean();
    if (terminal(batch)) return receipt(batch);
    if (!canUseExecutor(batch, executor, manual)) return null;
    if (batch?.parts.some(p=>p.status==='sending')) {
      await Batch.updateOne({_id:id},{$set:{status:'uncertain',reason:'interrupted_send','parts.$[p].status':'uncertain','parts.$[p].reason':'interrupted_send'}},
        {arrayFilters:[{'p.status':'sending'}]});
      return receipt(await Batch.findById(id).lean());
    }
    if (batch && batch.revision !== cfg.revision) {
      await Batch.updateOne({_id:id},{$set:{status:'skipped',reason:'settings_changed'}});
      return receipt(await Batch.findById(id).lean());
    }
    if (batch?.nextAttemptAt > now) return receipt(batch);
    await provider.assertChannel(cfg.channelId);
    if (!batch) {
      const data = await digest({date,limit:String(cfg.limit)},now);
      batch = await Batch.findOneAndUpdate({_id:id},{$setOnInsert:{channelId:cfg.channelId,date,revision:cfg.revision,
        trigger:manual?'manual':'schedule',executor,status:data.posts.length?'queued':'empty',jobCount:data.jobs.length,
        parts:data.posts.map(p=>({text:p.text,jobCount:p.jobCount,status:'queued',attempts:0}))}},
      {upsert:true,new:true,runValidators:true}).lean();
    }
    if (terminal(batch)) return receipt(batch);
    const index = batch.parts.findIndex(p=>p.status==='queued');
    if (index < 0) return receipt(batch);
    beforeSend?.();
    const prefix = `parts.${index}`;
    const started = await mongoose.connection.transaction(async session => {
      // A settings save and a send start serialize on this same document.
      const active = await Settings.updateOne({...owned,claimExpiresAt:{$gt:now}},{$inc:{dispatchRevision:1}},{session});
      if (!active.matchedCount) return false;
      const result = await Batch.updateOne({_id:id,status:'queued',[`${prefix}.status`]:'queued'},
        {$set:{status:'sending',[`${prefix}.status`]:'sending',reason:null},$inc:{[`${prefix}.attempts`]:1}},{session});
      return result.modifiedCount===1;
    });
    if (!started) return null;
    // Transactions may wait/retry past the invocation's send window. Check at
    // the network handoff as well; a durable in-flight transition stays held.
    try { beforeSend?.(); }
    catch (error) {
      await Batch.updateOne({_id:id,[`${prefix}.status`]:'sending'},{$set:{status:'uncertain',reason:'send_window_ended',
        [`${prefix}.status`]:'uncertain',[`${prefix}.reason`]:'send_window_ended',nextAttemptAt:null}});
      throw error;
    }
    let result;
    try { result = await provider.sendText({channelId:cfg.channelId,text:batch.parts[index].text,
      idempotencyKey:`jobverify:whatsapp:${id}:${index}`}); }
    catch (error) {
      const retry = error.definitive === true && error.httpStatus === 429 && batch.parts[index].attempts < 2;
      const status = retry ? 'queued' : error.definitive === true ? 'failed' : 'uncertain';
      const reason = retry ? 'rate_limited' : error.definitive === true ? 'provider_rejected' : 'send_outcome_unknown';
      await Batch.updateOne({_id:id,[`${prefix}.status`]:'sending'},{$set:{status,reason,[`${prefix}.status`]:status,[`${prefix}.reason`]:reason,
        nextAttemptAt:retry?new Date(now.getTime()+Math.max(60,Math.min(error.retryAfterSeconds || 60,300))*1000):null}});
      return receipt(await Batch.findById(id).lean());
    }
    await Batch.updateOne({_id:id,[`${prefix}.status`]:'sending'},{$set:{[`${prefix}.status`]:'sent',[`${prefix}.sentAt`]:now,
      [`${prefix}.providerMessageId`]:result.providerMessageId,status:batch.parts.every((p,i)=>i===index || p.status==='sent')?'sent':'queued',
      nextAttemptAt:null,reason:null}});
    return receipt(await Batch.findById(id).lean());
  } finally {
    await Settings.updateOne(owned,{$set:{claimToken:null,claimExpiresAt:null}});
  }
}
