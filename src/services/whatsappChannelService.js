import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Settings from '../models/WhatsAppChannelSettings.js';
import Batch from '../models/WhatsAppChannelBatch.js';
import { DEFAULT_WHATSAPP_DIGEST_TEMPLATE, getWhatsAppDigest, isWhatsAppChannelId,
  validateWhatsAppDigestTemplate, whatsAppDigestDate } from './whatsappDigest.js';
import { APIError } from '../middleware/errorHandler.js';

const LEASE_MS = 180_000;
const availableLease = now => ({ $or: [{ claimToken: null }, { claimExpiresAt: { $lte: now } }] });
const terminal = row => row && !['queued','sending'].includes(row.status);
function assertActionsBatch(row) {
  if (row && row.executor !== 'github-actions') {
    throw new APIError(409, 'This date has an unfinished batch from a previous publisher. Review its delivery history before continuing.');
  }
}
async function settings() {
  try { return await Settings.findByIdAndUpdate('global', { $setOnInsert: { _id: 'global' } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean(); }
  catch (error) { if (error.code !== 11000) throw error; return Settings.findById('global').lean(); }
}
function receipt(row) {
  return { id: row._id, date: row.date, channelId: row.channelId, trigger: row.trigger,
    executor: row.executor || 'server',
    status: row.status, jobCount: row.jobCount, postCount: row.parts.length,
    sentCount: row.parts.filter(p=>p.status==='sent').length, reason: row.reason,
    createdAt: row.createdAt, nextAttemptAt: row.nextAttemptAt,
    parts: row.parts.map((p,index)=>({ index, status:p.status, reason:p.reason, sentAt:p.sentAt, providerMessageId:p.providerMessageId })) };
}

export async function getWhatsAppChannelStatus() {
  const [cfg, history] = await Promise.all([
    settings(),
    Batch.find({}).sort({ createdAt:-1, _id:-1 }).limit(20).lean(),
  ]);
  return { settings: { limit: cfg.limit }, history: history.map(receipt) };
}

export async function saveWhatsAppChannelSettings(input, actor) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(key => key !== 'limit') || ![10, 20, 50].includes(input.limit)) {
    throw new APIError(400, 'Choose 10, 20 or 50 jobs per daily digest.');
  }
  await settings();
  await Settings.updateOne({ _id: 'global' }, { $set: { limit: input.limit, updatedBy: actor || null } });
  return { limit: input.limit };
}

export async function saveWhatsAppDigestTemplate(input) {
  const template = validateWhatsAppDigestTemplate(input?.template);
  await settings();
  await Settings.updateOne({ _id: 'global' }, { $set: { template } });
  return { template };
}

export async function publishWhatsAppChannelPart({ provider, channelId, now = new Date(), digest = getWhatsAppDigest, beforeSend }) {
  if (!provider) throw new APIError(503, 'Configure GOWA before publishing.');
  if (!isWhatsAppChannelId(channelId)) throw new APIError(400, 'Configure an allowed WhatsApp Channel destination.');
  let cfg = await settings();
  if (!cfg.channelId) {
    // Bind the destination once, using the workflow allowlist as the source.
    cfg = await Settings.findOneAndUpdate({ _id:'global', revision:cfg.revision, channelId: { $in: [null, ''] }, ...availableLease(now) },
      { $set:{channelId}, $inc:{revision:1} }, {new:true}).lean();
    if (!cfg) throw new APIError(409, 'Publishing settings changed or publishing is in progress. Refresh delivery history.');
  }
  if (cfg.channelId !== channelId) throw new APIError(409, 'The saved Channel destination differs from the Actions allowlist.');
  const date = whatsAppDigestDate(now);
  const id = `${channelId}:${date}`;
  let batch = await Batch.findById(id).lean();
  if (terminal(batch)) return receipt(batch);
  assertActionsBatch(batch);
  const token = randomUUID();
  const owned = { _id:'global',claimToken:token,revision:cfg.revision };
  const claim = await Settings.findOneAndUpdate({ _id:'global',channelId,revision:cfg.revision,...availableLease(now) },
    {$set:{claimToken:token,claimExpiresAt:new Date(now.getTime()+LEASE_MS)}},{new:true}).lean();
  if (!claim) throw new APIError(409,'Publishing settings changed or publishing is already in progress. Refresh delivery history.');
  try {
    batch = await Batch.findById(id).lean();
    if (terminal(batch)) return receipt(batch);
    assertActionsBatch(batch);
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
    await provider.assertChannel(channelId);
    if (!batch) {
      const data = await digest({date,limit:String(claim.limit)},now,{template:claim.template ?? DEFAULT_WHATSAPP_DIGEST_TEMPLATE});
      batch = await Batch.findOneAndUpdate({_id:id},{$setOnInsert:{channelId,date,revision:cfg.revision,
        trigger:'manual',executor:'github-actions',status:data.posts.length?'queued':'empty',jobCount:data.jobs.length,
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
    try { result = await provider.sendText({channelId,text:batch.parts[index].text,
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
