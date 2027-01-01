const MINUTE_MS = 60_000;
const DAY_MS = 1440 * MINUTE_MS;
const IST_OFFSET_MS = 330 * MINUTE_MS;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DEFAULT_WHATSAPP_PUBLISHING_SCHEDULE = Object.freeze({ mode: 'interval', intervalMinutes: 60, time: '00:07' });

const invalid = message => Object.assign(new Error(message), { status: 400 });

export function validateWhatsAppPublishingSchedule(value = DEFAULT_WHATSAPP_PUBLISHING_SCHEDULE) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !['interval', 'daily'].includes(value.mode)
    || Object.keys(value).some(key => !['mode', 'intervalMinutes', 'time'].includes(key))) {
    throw invalid('Choose an interval or a daily WhatsApp publishing time.');
  }
  const { mode, intervalMinutes, time } = value;
  if (typeof time !== 'string' || !TIME.test(time)) throw invalid('Choose a valid publishing time in IST.');
  if (mode === 'daily') return { mode, time };
  if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 1440) {
    throw invalid('Choose a whole publishing interval from 1 minute to 24 hours.');
  }
  return { mode, intervalMinutes, time };
}

export function whatsAppPublishingTime({ publishingSchedule, publishingScheduleSetAt } = {}, now = Date.now()) {
  const schedule = validateWhatsAppPublishingSchedule(publishingSchedule);
  const [hour, minute] = schedule.time.split(':').map(Number);
  const timeOfDay = (hour * 60 + minute) * MINUTE_MS;
  const savedDay = Math.floor((Number(new Date(publishingScheduleSetAt ?? 0)) + IST_OFFSET_MS) / DAY_MS) * DAY_MS;
  const anchor = (schedule.mode === 'daily' ? 0 : savedDay) + timeOfDay - IST_OFFSET_MS;
  const period = schedule.mode === 'daily' ? DAY_MS : schedule.intervalMinutes * MINUTE_MS;
  const elapsed = Number(now) - anchor;
  if (elapsed < 0) return { slot: null, nextAt: new Date(anchor) };
  const slot = anchor + Math.floor(elapsed / period) * period;
  return { slot: new Date(slot), nextAt: new Date(slot + period) };
}
