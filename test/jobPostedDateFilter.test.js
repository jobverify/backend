import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPostedDateRange } from '../src/utils/jobPostedDateFilter.js';
import { buildJobFilterConditions, jobMatchesSavedFilters } from '../src/services/jobFilterMatcher.js';

const januaryFirst = new Date(2026, 0, 1, 12);
const periods = [
  ['Today', '0', new Date(2026, 0, 1), new Date(2026, 0, 2)],
  ['Yesterday', '1', new Date(2025, 11, 31), new Date(2026, 0, 1)],
  ['This Week', 'this-week', new Date(2025, 11, 29), new Date(2026, 0, 5)],
  ['Last Week', 'last-week', new Date(2025, 11, 22), new Date(2025, 11, 29)],
  ['This Month', 'this-month', new Date(2026, 0, 1), new Date(2026, 1, 1)],
  ['Last Month', 'last-month', new Date(2025, 11, 1), new Date(2026, 0, 1)],
];

for (const [label, value, start, end] of periods) {
  test(`${label} uses the correct calendar range across the year boundary`, () => {
    assert.deepEqual(buildPostedDateRange(value, januaryFirst), { $gte: start, $lt: end });
  });

  test(`${label} includes its first instant and excludes neighboring dates`, () => {
    for (const [postedAt, expected] of [
      [start, true],
      [new Date(end.getTime() - 1), true],
      [new Date(start.getTime() - 1), false],
      [end, false],
      [null, false],
    ]) {
      assert.equal(jobMatchesSavedFilters({
        job: { postedAt }, filters: { datePostedDays: [value] }, now: januaryFirst,
      }), expected, String(postedAt));
    }
  });
}

test('previous month includes leap day and ends at the start of March', () => {
  const now = new Date(2024, 2, 1, 12);
  assert.deepEqual(buildPostedDateRange('last-month', now), {
    $gte: new Date(2024, 1, 1), $lt: new Date(2024, 2, 1),
  });
  assert.equal(jobMatchesSavedFilters({
    job: { postedAt: new Date(2024, 1, 29, 23, 59, 59, 999) },
    filters: { datePostedDays: ['last-month'] }, now,
  }), true);
});

test('a Monday starts a new week and puts Sunday in last week', () => {
  const now = new Date(2026, 10, 9, 0, 1);
  assert.deepEqual(buildPostedDateRange('this-week', now), {
    $gte: new Date(2026, 10, 9), $lt: new Date(2026, 10, 16),
  });
  assert.deepEqual(buildPostedDateRange('last-week', now), {
    $gte: new Date(2026, 10, 2), $lt: new Date(2026, 10, 9),
  });
});

test('combined date periods match their union in searches and saved preferences', t => {
  t.mock.timers.enable({ apis: ['Date'], now: januaryFirst.getTime() });
  const filters = { datePostedDays: ['0', 'last-month'] };
  assert.deepEqual(buildJobFilterConditions(filters), {
    status: 'active',
    $or: [
      { postedAt: { $gte: new Date(2026, 0, 1), $lt: new Date(2026, 0, 2) } },
      { postedAt: { $gte: new Date(2025, 11, 1), $lt: new Date(2026, 0, 1) } },
    ],
  });
  for (const [postedAt, expected] of [
    [new Date(2026, 0, 1, 12), true],
    [new Date(2025, 11, 1), true],
    [new Date(2025, 10, 30, 23, 59), false],
    [new Date(2026, 0, 2), false],
  ]) {
    assert.equal(jobMatchesSavedFilters({ job: { postedAt }, filters, now: januaryFirst }), expected);
  }
});

test('All Dates leaves searches unrestricted by the posted date', () => {
  assert.deepEqual(buildJobFilterConditions({ datePostedDays: [] }), { status: 'active' });
  assert.deepEqual(buildJobFilterConditions({}), { status: 'active' });
});
