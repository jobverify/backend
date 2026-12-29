import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import User from '../src/models/User.js';
import Click from '../src/models/Click.js';
import Subscription from '../src/models/Subscription.js';
import BlacklistedToken from '../src/models/BlacklistedToken.js';
import PlanPurchase from '../src/models/PlanPurchase.js';
import { loadAdminUserInsights } from '../src/services/adminUserInsights.js';
import { requireResumeAccess } from '../src/middleware/resumeAccess.js';
import { buildAccessSummary } from '../src/utils/accessControl.js';
import { deleteUser } from '../src/controllers/adminController.js';

process.env.JWT_SECRET = 'admin-users-local-fixture-secret-at-least-32-characters';
const { default: adminRoutes } = await import('../src/routes/adminRoutes.js');
const now = new Date('2026-12-05T12:00:00.000Z');
const id = number => new mongoose.Types.ObjectId(number.toString(16).padStart(24, '0'));
const date = value => new Date(value);
const premium = (planId, expiresAt, status = 'active') => ({ planId, expiresAt: date(expiresAt), status });

test('admin account insights and directory use whole-base, bounded UTC data', { timeout: 90000 }, async t => {
  const mongo = await MongoMemoryServer.create({ binary: {
    version: '8.2.6', downloadDir: fileURLToPath(new URL('../.cache/mongodb-binaries/', import.meta.url)),
  } });
  t.after(async () => { await mongoose.disconnect(); await mongo.stop(); });
  await mongoose.connect(mongo.getUri());
  await Promise.all([User.init(), Click.init(), Subscription.init(), BlacklistedToken.init(), PlanPurchase.init()]);
  t.mock.timers.enable({ apis: ['Date'], now });
  await t.test('an empty database has zero totals and complete zero-filled trends', async () => {
    const data = await loadAdminUserInsights(7, now);
    assert.ok(Object.values(data.summary).every(count => count === 0));
    assert.deepEqual(data.branches, []);
    assert.deepEqual(data.graduationYears, []);
    assert.ok(data.plans.every(plan => plan.count === 0));
    for (const series of [data.growth, data.engagement, data.purchases?.trend]) {
      assert.equal(series?.length, 7);
      assert.ok(series.every(point => point.count === 0));
    }
    assert.equal(data.purchases.paidOrders, 0);
    assert.equal(data.purchases.previousPaidOrders, 0);
  });
  const fixtures = [
    { _id: id(1), email: 'admin@example.test', role: 'admin', isVerified: true, onboardingCompleted: true,
      createdAt: date('2026-11-01T00:00:00Z'), profile: { name: 'Admin', branch: '', passingYear: '' } },
    { _id: id(2), email: 'monthly@example.test', role: 'user', isVerified: true, onboardingCompleted: true,
      resumeFeaturesAllowed: true, accessRole: 'monthly_premium_user', premium: premium('monthly', '2026-12-08T12:00:00Z'),
      telegram: { chatId: '123', linkedAt: date('2026-12-01T00:00:00Z') },
      createdAt: date('2026-11-29T00:00:00Z'), lastLoginAt: date('2026-11-29T00:00:00Z'),
      profile: { name: 'Literal .*[user]', branch: 'CS', passingYear: 2026 },
      password: 'private-password', resetPasswordTokenHash: 'private-reset', resetPasswordExpiresAt: now,
      sessionVersion: 7, passwordChangedAt: now, google: { sub: 'private-google', picture: 'https://example.test/avatar' },
      apple: { sub: 'private-apple', refreshToken: 'private-refresh' },
      pendingEmailChange: { tokenHash: 'private-email-token' }, futureSecretField: 'private-future' },
    { _id: id(3), email: 'semester@example.test', role: 'user', isVerified: true, resumeFeaturesAllowed: true,
      accessRole: 'semester_premium_user', premium: premium('semester', '2026-12-12T12:00:00Z'),
      createdAt: now, lastLoginAt: now, profile: { name: 'Semester', branch: 'CS', passingYear: 2027 } },
    { _id: id(4), email: 'yearly@example.test', role: 'user', isVerified: false,
      accessRole: 'yearly_premium_user', premium: premium('yearly', '2026-12-13T12:00:00Z'),
      createdAt: date('2026-12-05T12:00:00.001Z'), lastLoginAt: date('2026-12-05T12:00:00.001Z'),
      profile: { name: 'Yearly', branch: 'EE', passingYear: 2027 } },
    { _id: id(5), email: 'expired@example.test', role: 'user', onboardingCompleted: true,
      accessRole: 'monthly_premium_user', premium: premium('monthly', now),
      createdAt: date('2026-11-22T00:00:00Z'), lastLoginAt: date('2026-11-28T12:00:00Z'),
      profile: { name: 'Expired', branch: 'CS', passingYear: 2026 } },
    { _id: id(6), email: 'swept@example.test', role: 'user', accessRole: 'free_user',
      premium: premium('free', '2026-11-01T00:00:00Z', 'expired'), lastLoginAt: null,
      createdAt: date('2026-11-28T12:00:00Z'), profile: { name: 'Swept', branch: 'ME', passingYear: 2025 } },
    { _id: id(7), email: 'legacy@example.test', createdAt: date('2026-11-28T12:00:00.001Z') },
    { _id: id(8), email: 'disabled@example.test', role: 'user', isVerified: true, onboardingCompleted: true,
      deactivated: true, resumeFeaturesAllowed: false, telegramAlertsAllowed: false, telegram: { chatId: '456',
        linkedAt: date('2026-11-01T00:00:00Z'), optedOutAt: date('2026-11-02T00:00:00Z') },
      createdAt: date('2026-12-04T23:59:59.999Z'), lastLoginAt: date('2026-12-03T00:00:00Z'),
      profile: { name: 'Disabled', branch: 'C++ [AI]', passingYear: 2026 } },
    { _id: id(9), email: 'null@example.test', role: null, isVerified: null, onboardingCompleted: null,
      deactivated: null, resumeFeaturesAllowed: null, telegram: null, premium: null, lastLoginAt: null,
      createdAt: date('2026-10-01T00:00:00Z'), profile: { branch: null, passingYear: null } },
  ];
  await User.collection.insertMany(fixtures);
  await Click.collection.insertMany([
    { user: id(2), clickedAt: date('2026-11-29T00:00:00Z') },
    { user: id(2), clickedAt: date('2026-11-29T10:00:00Z') },
    { user: id(2), clickedAt: now },
    { user: id(8), clickedAt: date('2026-12-04T23:59:59.999Z') },
    { user: id(7), clickedAt: date('2026-11-22T00:00:00Z') },
    { user: id(2), clickedAt: date('2026-11-28T12:00:00Z') },
    { user: id(8), clickedAt: date('2026-11-28T12:00:00.001Z') },
    { user: id(9), clickedAt: date('2026-12-05T12:00:00.001Z') },
    { user: null, clickedAt: now }, { clickedAt: now }, { user: id(999), clickedAt: now },
  ].map(click => ({ job: id(1000), ...click })));
  await PlanPurchase.collection.insertMany([
    { createdAt: date('2026-11-29T00:00:00Z') },
    { createdAt: date('2026-12-04T10:00:00Z') },
    { createdAt: now },
    { createdAt: date('2026-11-22T00:00:00Z') },
    { createdAt: date('2026-11-28T12:00:00Z') },
    { createdAt: date('2026-11-28T12:00:00.001Z') },
    { createdAt: date('2026-12-05T12:00:00.001Z') },
    { createdAt: date('2026-11-21T23:59:59.999Z'), startsAt: now },
    { provider: 'mock' }, { provider: null },
    ...['created', 'pending', 'failed', 'cancelled', 'refunded'].map(status => ({ status })),
  ].map(purchase => ({ user: id(2), provider: 'razorpay', status: 'paid', createdAt: now,
    planId: 'monthly', accessRole: 'monthly_premium_user', amount: 99,
    metadata: { internalSecret: 'private-purchase' }, ...purchase })));
  const app = express();
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = async (path, userId = id(1)) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin${path}`, {
      headers: userId ? { authorization: `Bearer ${jwt.sign({ id: String(userId) }, process.env.JWT_SECRET)}` } : {},
    });
    return { status: response.status, body: await response.json() };
  };
  const listIds = async query => {
    const result = await request(`/users?limit=50&${query}`);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.data.map(row => Number.parseInt(row.id, 16)).sort((a, b) => a - b);
  };

  await t.test('insights rejects anonymous and non-administrator sessions', async () => {
    assert.equal((await request('/users/insights', null)).status, 401);
    assert.equal((await request('/users/insights', id(3))).status, 403);
  });

  await t.test('counts the entire base and only elapsed periods, with distinct registered engagement', async () => {
    const result = await request('/users/insights?days=7&page=2&search=does-not-exist');
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const data = result.body.data;
    assert.equal(data.days, 7);
    assert.equal(data.generatedAt, '2026-12-05T12:00:00.000Z');
    assert.deepEqual(data.period, { start: '2026-11-29T00:00:00.000Z', end: '2026-12-05T12:00:00.000Z',
      previousStart: '2026-11-22T00:00:00.000Z', previousEnd: '2026-11-28T12:00:00.000Z' });
    assert.deepEqual(data.summary, { total: 9, enabled: 8, deactivated: 1, verified: 4, onboarded: 6,
      telegramLinked: 1, resumeEnabled: 3, premium: 3, expiringSoon: 2, newUsers: 3, previousNewUsers: 2,
      signedIn: 3, engagedUsers: 2, previousEngagedUsers: 2, applyClicks: 4 });
    assert.deepEqual(data.growth.map(row => row.count), [1, 0, 0, 0, 0, 1, 1]);
    assert.deepEqual(data.engagement.map(row => row.count), [1, 0, 0, 0, 0, 1, 1]);
    assert.deepEqual(data.growth.map(row => row.date), ['2026-11-29', '2026-11-30', '2026-12-01',
      '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    assert.deepEqual(Object.fromEntries(data.plans.map(row => [row.key, row.count])),
      { free: 4, monthly: 1, semester: 1, yearly: 1, expired: 2 });
    assert.equal(data.plans.reduce((sum, row) => sum + row.count, 0), data.summary.total);
    assert.deepEqual(Object.fromEntries(data.branches.map(row => [row.key, row.count])),
      { CS: 3, 'C++ [AI]': 1, EE: 1, ME: 1 });
    assert.deepEqual(Object.fromEntries(data.graduationYears.map(row => [row.key, row.count])),
      { 2025: 1, 2026: 3, 2027: 2 });
  });

  await t.test('accepts supported ranges, zero fills all days, and defaults to 30 days', async () => {
    for (const [query, days, start] of [['', 30, '2026-11-06'], ['?days=30', 30, '2026-11-06'],
      ['?days=90', 90, '2026-09-07']]) {
      const result = await request(`/users/insights${query}`);
      assert.equal(result.status, 200);
      assert.equal(result.body.data.days, days);
      assert.equal(result.body.data.growth.length, days);
      assert.equal(result.body.data.engagement.length, days);
      assert.equal(result.body.data.purchases.trend.length, days);
      assert.equal(result.body.data.growth[0].date, start);
    }
  });

  await t.test('counts currently paid Razorpay orders by placement date, including renewals', async () => {
    const result = await request('/users/insights?days=7');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.purchases?.paidOrders, 3);
    assert.equal(result.body.data.purchases.previousPaidOrders, 2);
    assert.deepEqual(result.body.data.purchases.trend.map(point => point.count), [1, 0, 0, 0, 0, 1, 1]);
    assert.deepEqual(result.body.data.purchases.trend.map(point => point.date),
      ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    assert.doesNotMatch(JSON.stringify(result.body), /private-purchase|providerSignature/);
  });

  await t.test('insight failures return a generic error without internal database detail', async child => {
    child.mock.method(User, 'aggregate', () => { throw new Error('private-database-failure'); });
    const result = await request('/users/insights');
    assert.equal(result.status, 500);
    assert.equal(result.body.success, false);
    assert.doesNotMatch(JSON.stringify(result.body), /private-database-failure/);
  });

  await t.test('filters legacy states and effective plans consistently with summary metrics', async () => {
    for (const [query, expected] of [
      ['status=deactivated', [8]], ['status=active', [1, 2, 3, 4, 5, 6, 7, 9]],
      ['verified=false', [4, 5, 6, 7, 9]], ['onboarding=complete', [2, 3, 4, 5, 6, 8]],
      ['onboarding=incomplete', [1, 7, 9]], ['activity=recent&days=7', [2, 3, 8]],
      ['activity=dormant&days=7', [5]], ['activity=never', [1, 6, 7, 9]],
      ['plan=premium', [2, 3, 4]], ['plan=expiring', [2, 3]], ['plan=expired', [5, 6]],
      ['plan=free', [1, 7, 8, 9]], ['plan=monthly', [2]], ['plan=semester', [3]], ['plan=yearly', [4]],
      ['resume=true', [2, 3, 9]], ['resume=false', [1, 4, 5, 6, 7, 8]],
      ['resume=true&search=null', [9]], ['resume=false&search=null', []],
      ['resume=true&telegram=unlinked', [3, 9]],
      ['telegram=linked', [2]], ['telegram=unlinked', [1, 3, 4, 5, 6, 7, 8, 9]], ['telegram=restricted', [8]],
      ['branch=C%2B%2B%20%5BAI%5D', [8]], ['passingYear=2027', [3, 4]],
      ['joinedFrom=2026-12-04&joinedTo=2026-12-04', [8]],
      ['joinedFrom=2026-11-29T00:00:00.000Z&joinedTo=2026-11-29T00:00:00.000Z', [2]],
      ['role=user&onboarding=complete&plan=premium&verified=true&resume=true&branch=CS&passingYear=2026', [2]],
      ['search=.*%5Buser%5D', [2]],
    ]) assert.deepEqual(await listIds(query), expected, query);
  });

  await t.test('member role filtering includes missing and null legacy roles without including administrators', async () => {
    assert.deepEqual(await listIds('role=user'), [2, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual(await listIds('role=admin'), [1]);
  });

  await t.test('directory and detail derive onboarding from academic fields instead of stale completion flags', async () => {
    const directory = await request('/users?limit=50');
    assert.equal(directory.status, 200);
    for (const [number, complete] of [[1, false], [2, true], [3, true], [4, true], [6, true], [7, false], [9, false]]) {
      assert.equal(directory.body.data.find(row => row.id === String(id(number))).onboardingCompleted, complete);
      const detail = await request(`/users/${id(number)}`);
      assert.equal(detail.status, 200);
      assert.equal(detail.body.data.onboardingCompleted, complete);
    }
    assert.equal(Object.hasOwn(await User.collection.findOne({ _id: id(3) }), 'onboardingCompleted'), false);
  });

  await t.test('directory and detail responses normalize legacy member roles without changing stored accounts', async () => {
    const directory = await request('/users?limit=50');
    assert.equal(directory.status, 200);
    for (const number of [7, 9]) {
      assert.equal(directory.body.data.find(row => row.id === String(id(number))).role, 'user');
      const detail = await request(`/users/${id(number)}`);
      assert.equal(detail.status, 200);
      assert.equal(detail.body.data.role, 'user');
    }
    assert.equal(directory.body.data.find(row => row.id === String(id(1))).role, 'admin');
    assert.equal((await request(`/users/${id(1)}`)).body.data.role, 'admin');
    assert.equal(Object.hasOwn(await User.collection.findOne({ _id: id(7) }), 'role'), false);
    assert.equal((await User.collection.findOne({ _id: id(9) })).role, null);
  });

  await t.test('hydrated resume access denies missing and false values but permits explicit null and true', async () => {
    for (const [number, enabled] of [[2, true], [7, false], [8, false], [9, true]]) {
      const user = await User.findById(id(number));
      assert.equal(buildAccessSummary(user).resumeFeaturesAllowed, enabled);
      const response = { statusCode: 200, status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; } };
      let continued = false;
      requireResumeAccess({ user }, response, () => { continued = true; });
      assert.equal(continued, enabled);
      assert.equal(response.statusCode, enabled ? 200 : 403);
    }
  });

  await t.test('directory and detail resume permissions match effective access without writing defaults', async () => {
    const directory = await request('/users?limit=50');
    assert.equal(directory.status, 200);
    for (const [number, enabled] of [[2, true], [7, false], [8, false], [9, true]]) {
      assert.equal(directory.body.data.find(row => row.id === String(id(number))).resumeFeaturesAllowed, enabled);
      const detail = await request(`/users/${id(number)}`);
      assert.equal(detail.status, 200);
      assert.equal(detail.body.data.resumeFeaturesAllowed, enabled);
    }
    assert.equal(Object.hasOwn(await User.collection.findOne({ _id: id(7) }), 'resumeFeaturesAllowed'), false);
    assert.equal((await User.collection.findOne({ _id: id(8) })).resumeFeaturesAllowed, false);
    assert.equal((await User.collection.findOne({ _id: id(9) })).resumeFeaturesAllowed, null);
  });

  await t.test('only returns permitted account data in both directory and detail responses', async () => {
    for (const path of ['/users?search=monthly', `/users/${id(2)}`]) {
      const result = await request(path);
      assert.equal(result.status, 200);
      const row = Array.isArray(result.body.data) ? result.body.data[0] : result.body.data;
      assert.equal(row.email, 'monthly@example.test');
      assert.equal(row.premium.planId, 'monthly');
      assert.equal(row.profile.name, 'Literal .*[user]');
      assert.doesNotMatch(JSON.stringify(row), /private-|sessionVersion|passwordChangedAt|resetPassword/);
    }
  });

  await t.test('rejects invalid, duplicated, and injected filter values', async () => {
    for (const query of ['days=8', 'days=7&days=30', 'status=unknown', 'onboarding=maybe', 'activity=often',
      'plan=forever', 'resume=1', 'telegram=true', 'branch%5B%24ne%5D=x', 'branch=a&branch=b',
      'passingYear=2026.5', 'passingYear=year', 'joinedFrom=not-a-date', 'joinedTo=2026-02-30',
      'joinedFrom=2026-12-05&joinedTo=2026-12-04', 'sort=unsafe', 'page=501', 'limit=51']) {
      assert.equal((await request(`/users?${query}`)).status, 400, query);
    }
    assert.equal((await request('/users/insights?days=8')).status, 400);
    assert.equal((await request('/users/insights?days=7&days=30')).status, 400);
  });

  await t.test('clamps empty and out-of-range pages and makes every sort stable across pages', async () => {
    const empty = await request('/users?search=missing&page=500');
    assert.equal(empty.status, 200);
    assert.equal(empty.body.page, 1);
    assert.equal(empty.body.pages, 1);
    assert.deepEqual(empty.body.data, []);
    await User.collection.insertMany(Array.from({ length: 55 }, (_, index) => ({ _id: id(100 + index),
      email: `pagination-${index}@example.test`, profile: { name: 'Pagination' },
      createdAt: now, lastLoginAt: now,
    })));
    for (const sort of ['newest', 'oldest', 'last_login', 'name']) {
      const first = await request(`/users?search=pagination&sort=${sort}&limit=50`);
      const last = await request(`/users?search=pagination&sort=${sort}&limit=50&page=500`);
      assert.equal(first.body.count, 50);
      assert.equal(last.body.count, 5);
      assert.equal(last.body.page, 2);
      assert.equal(last.body.pages, 2);
      const combined = [...first.body.data, ...last.body.data].map(row => row.id);
      assert.equal(new Set(combined).size, 55, sort);
      assert.deepEqual(combined, [...combined].sort((a, b) =>
        ['newest', 'last_login'].includes(sort) ? b.localeCompare(a) : a.localeCompare(b)), sort);
    }
  });

  const deleteAccount = async number => {
    const response = { statusCode: 200, status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; } };
    await deleteUser({ params: { id: String(id(number)) }, user: { _id: id(1) } }, response);
    return response;
  };

  await t.test('deletes missing-role and null-role members and their local linked records', async () => {
    for (const [number, role] of [[300, undefined], [301, null]]) {
      await User.collection.insertOne({ _id: id(number), email: `legacy-delete-${number}@example.test`,
        ...(role === undefined ? {} : { role }) });
      await Click.collection.insertOne({ user: id(number), job: id(1000), clickedAt: now });
      const response = await deleteAccount(number);
      assert.equal(response.statusCode, 200, JSON.stringify(response.body));
      assert.equal(await User.collection.findOne({ _id: id(number) }), null);
      assert.equal(await Click.countDocuments({ user: id(number) }), 0);
    }
  });

  await t.test('deletion still protects self, other administrators, and concurrently promoted legacy members', async child => {
    await User.collection.insertMany([
      { _id: id(302), email: 'protected-admin@example.test', role: 'admin' },
      { _id: id(303), email: 'promoted-legacy@example.test' },
    ]);
    assert.equal((await deleteAccount(1)).statusCode, 400);
    assert.equal((await deleteAccount(302)).statusCode, 403);
    const updateOne = User.updateOne.bind(User);
    let promoted = false;
    child.mock.method(User, 'updateOne', async (filter, ...args) => {
      if (!promoted && String(filter._id) === String(id(303))) {
        promoted = true;
        await User.collection.updateOne({ _id: id(303) }, { $set: { role: 'admin' } });
      }
      return updateOne(filter, ...args);
    });
    assert.equal((await deleteAccount(303)).statusCode, 409);
    for (const number of [1, 302, 303]) {
      const stored = await User.collection.findOne({ _id: id(number) });
      assert.equal(stored.role, 'admin');
      assert.notEqual(stored.deactivated, true);
    }
  });
});
