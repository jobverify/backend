import assert from 'node:assert/strict';
import test from 'node:test';
import { validationResult } from 'express-validator';
import {
  jobQueryValidation,
  telegramAlertsValidation,
  userProfileValidation,
} from '../src/validation/requestValidators.js';

async function errorsFor(rules, request) {
  for (const rule of rules) await rule.run(request);
  return validationResult(request).array();
}

const surfaces = [
  {
    name: 'job queries',
    rules: jobQueryValidation,
    request: datePostedDays => ({ query: { datePostedDays } }),
    field: 'datePostedDays',
  },
  {
    name: 'profile preferences',
    rules: userProfileValidation,
    request: datePostedDays => ({ body: { profilePreferenceFilters: { datePostedDays } } }),
    field: 'profilePreferenceFilters.datePostedDays',
  },
  {
    name: 'Telegram alert filters',
    rules: telegramAlertsValidation,
    request: datePostedDays => ({ body: { telegramAlertFilters: { datePostedDays } } }),
    field: 'telegramAlertFilters.datePostedDays',
  },
];

for (const { name, rules, request, field } of surfaces) {
  test(`${name} accept every date period from the posted date control`, async () => {
    for (const value of ['0', '1', 'this-week', 'last-week', 'this-month', 'last-month']) {
      assert.deepEqual(await errorsFor(rules, request(value)), [], value);
    }
  });

  test(`${name} accept multiple calendar periods and normalized values`, async () => {
    for (const value of [
      ['this-week', 'last-month'],
      'this-week,last-month',
      [' THIS-WEEK ', ' Last-Month ', '0'],
    ]) {
      assert.deepEqual(await errorsFor(rules, request(value)), [], JSON.stringify(value));
    }
  });

  test(`${name} preserve legacy date filters and All Dates`, async () => {
    for (const value of [
      undefined,
      [],
      ['0', '1', '7', '14', '30', 'older-than-30', 'na'],
      '0,1,7,14,30,older-than-30,na',
    ]) {
      assert.deepEqual(await errorsFor(rules, request(value)), [], JSON.stringify(value));
    }
  });

  test(`${name} reject unsupported date periods and malformed values`, async () => {
    for (const value of [
      '', 'next-week', 'this-year', '31', '-1', '7days', '1.5',
      ['this-week', 'invalid'],
      'last-month,invalid',
      { period: 'this-week' },
    ]) {
      const errors = await errorsFor(rules, request(value));
      assert.ok(errors.some(error => error.path === field), JSON.stringify(value));
    }
  });
}
