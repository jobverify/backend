import test from 'node:test';
import assert from 'node:assert/strict';
import * as policy from '../src/social/policy.js';

test('custom publishing accepts any future minute with an explicit timezone', () => {
  const now = new Date('2026-12-21T03:00:00Z');
  assert.equal(policy.parseSocialSlot('2026-12-21T14:17:00+05:30', now).toISOString(), '2026-12-21T08:47:00.000Z');
  assert.equal(policy.parseSocialSlot('2026-12-21T18:35:00.000Z', now).toISOString(), '2026-12-21T18:35:00.000Z');
});

test('custom publishing rejects invalid dates, missing timezones, seconds and dates outside the horizon', () => {
  const now = new Date('2026-02-01T03:00:00Z');
  for (const value of ['2026-02-30T04:30:00Z', '2026-02-21T24:00:00Z', '2026-02-21T10:00:00', '2026-02-21T04:30:01Z',
    '2026-02-21T04:30:00.001Z', '2026-01-31T04:30:00Z', '2026-03-04T04:30:00Z', 'invalid']) {
    assert.throws(() => policy.parseSocialSlot(value, now), undefined, value);
  }
});

test('daily times default, sort and reject ambiguous or excessive schedules', () => {
  assert.deepEqual(policy.normalizeSocialSchedule(), { dailyTimes: ['10:00', '18:00'] });
  assert.deepEqual(policy.normalizeSocialSchedule({ dailyTimes: ['21:45', '00:05', '09:12'] }), { dailyTimes: ['00:05', '09:12', '21:45'] });
  for (const value of [null, [], {}, { dailyTimes: [] }, { dailyTimes: ['9:00'] }, { dailyTimes: ['24:00'] },
    { dailyTimes: ['10:00', '10:00'] }, { dailyTimes: ['10:00'], timezone: 'UTC' },
    { dailyTimes: Array.from({ length: 13 }, (_, i) => `${String(i).padStart(2, '0')}:00`) }]) {
    assert.throws(() => policy.normalizeSocialSchedule(value), undefined, JSON.stringify(value));
  }
});

test('the next daily opening uses the IST date across UTC midnight and skips occupied times', () => {
  const now = new Date('2026-12-20T18:32:00Z');
  assert.equal(policy.nextSocialSlot(['00:05', '10:00'], [], now).toISOString(), '2026-12-20T18:35:00.000Z');
  assert.equal(policy.nextSocialSlot(['00:05', '10:00'], ['2026-12-20T18:35:00.000Z'], now).toISOString(), '2026-12-21T04:30:00.000Z');
  assert.equal(policy.nextSocialSlot(['00:05', '10:00'], [new Date('2026-12-20T18:35:00Z'), new Date('2026-12-21T04:30:00Z')], now).toISOString(), '2026-12-21T18:35:00.000Z');
});

test('a daily opening at or before the current time is never selected', () => {
  assert.equal(policy.nextSocialSlot(['10:00'], [], new Date('2026-12-21T04:30:00Z')).toISOString(), '2026-12-22T04:30:00.000Z');
  const occupied = Array.from({ length: 30 }, (_, day) => new Date(Date.UTC(2026, 11, 22 + day, 4, 30)));
  assert.throws(() => policy.nextSocialSlot(['10:00'], occupied, new Date('2026-12-21T04:30:00Z')), /available|30 days/i);
});
