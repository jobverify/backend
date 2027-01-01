import { randomUUID } from 'node:crypto';
import VacancyRecheckSchedule from '../models/VacancyRecheckSchedule.js';
import { pipelineError } from '../pipeline/execution.js';
import { dailyCron, nextScheduleRun } from '../pipeline/schedule.js';
import { logOperationalError } from '../utils/operationalLog.js';
import { recheckApplicationAvailability } from './applicationAvailabilityService.js';

const id = 'global';
const minute = 60_000;
const leaseMs = 5 * minute;

function nextRun(schedule, now, anchor = now) {
  if (schedule.mode === 'daily') return new Date(nextScheduleRun(schedule, now));
  const period = schedule.intervalMinutes * minute;
  return new Date(anchor + (Math.floor((now - anchor) / period) + 1) * period);
}

function view(row, now) {
  const running = row.leaseUntil > now;
  return {
    enabled: row.enabled, mode: row.mode, time: row.time || null,
    intervalMinutes: row.intervalMinutes ?? null, revision: row.revision,
    nextRunAt: row.enabled ? row.nextRunAt : null,
    state: running ? 'running' : row.requestedAt ? 'queued' : 'idle',
    runStartedAt: running ? row.runStartedAt : null,
    lastRun: row.lastRun || null,
  };
}

async function loadSchedule(now) {
  const existing = await VacancyRecheckSchedule.findById(id).lean();
  if (existing) return existing;
  // Preserve the existing background cadence until an administrator saves a schedule.
  try {
    return await VacancyRecheckSchedule.findOneAndUpdate({ _id: id }, { $setOnInsert: {
      enabled: true, mode: 'interval', intervalMinutes: 1, nextRunAt: new Date(now),
    } }, { upsert: true, new: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    return VacancyRecheckSchedule.findById(id).lean();
  }
}

export async function getVacancyRecheckSchedule({ now = Date.now() } = {}) {
  return view(await loadSchedule(now), now);
}

export async function updateVacancyRecheckSchedule(body, { now = Date.now() } = {}) {
  const { enabled, mode, time, intervalMinutes, revision } = body || {};
  if (typeof enabled !== 'boolean' || !Number.isSafeInteger(revision) || revision < 0) {
    throw pipelineError('Reload the vacancy recheck schedule before saving.', 400);
  }
  if (!['daily', 'interval'].includes(mode)) throw pipelineError('Choose daily or interval scheduling.', 400);
  if (mode === 'daily') dailyCron(time);
  else if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 10080) {
    throw pipelineError('Choose a whole interval from 1 to 10,080 minutes.', 400);
  }
  const settings = { enabled, mode, ...(mode === 'daily' ? { time } : { intervalMinutes }) };
  await loadSchedule(now);
  const row = await VacancyRecheckSchedule.findOneAndUpdate({ _id: id, revision }, {
    $set: { ...settings, nextRunAt: nextRun(settings, now) },
    $unset: mode === 'daily' ? { intervalMinutes: 1 } : { time: 1 },
    $inc: { revision: 1 },
  }, { new: true, runValidators: true }).lean();
  if (!row) throw pipelineError('The schedule changed. Reload the schedule and try again.', 409);
  return view(row, now);
}

export async function queueVacancyRecheck({ now = Date.now() } = {}) {
  await loadSchedule(now);
  const row = await VacancyRecheckSchedule.findOneAndUpdate({ _id: id, requestedAt: null, leaseUntil: { $lte: new Date(now) } }, {
    $set: { requestedAt: new Date(now) },
  }, { new: true }).lean();
  if (!row) throw pipelineError('A vacancy recheck is already queued or running.', 409);
  return view(row, now);
}

export async function tickVacancyRecheckSchedule({ clock = Date.now, recheck = recheckApplicationAvailability } = {}) {
  const now = clock();
  const schedule = await loadSchedule(now);
  const manual = Boolean(schedule.requestedAt);
  if (schedule.leaseUntil > now || (!manual && (!schedule.enabled || schedule.nextRunAt > now))) return null;

  const leaseToken = randomUUID();
  const claim = await VacancyRecheckSchedule.findOneAndUpdate({
    _id: id, revision: schedule.revision, leaseUntil: { $lte: new Date(now) },
    ...(manual ? { requestedAt: schedule.requestedAt } : { requestedAt: null, enabled: true, nextRunAt: { $lte: new Date(now) } }),
  }, { $set: { leaseToken, leaseUntil: new Date(now + leaseMs), runStartedAt: new Date(now) } }, { new: true }).lean();
  if (!claim) return null;

  const lastRun = { startedAt: new Date(now), trigger: manual ? 'manual' : 'schedule', status: 'completed' };
  try {
    Object.assign(lastRun, await recheck({ now: new Date(now) }));
  } catch (error) {
    lastRun.status = 'failed';
    logOperationalError('vacancy_recheck_run', error);
  }
  const finished = clock();
  lastRun.finishedAt = new Date(finished);
  const update = [
    { $set: { lastRun: { $literal: lastRun }, leaseUntil: new Date(0),
      ...(manual ? {} : { nextRunAt: { $cond: [
        { $eq: ['$revision', claim.revision] }, nextRun(claim, finished, claim.nextRunAt.getTime()), '$nextRunAt',
      ] } }), } },
    { $unset: ['leaseToken', 'runStartedAt', ...(manual ? ['requestedAt'] : [])] },
  ];
  // A crashed run leaves its due slot or manual request available after the lease expires.
  const completed = await VacancyRecheckSchedule.updateOne({ _id: id, leaseToken }, update);
  return completed.modifiedCount ? lastRun : null;
}
