import User from '../models/User.js';
import Click from '../models/Click.js';
import PlanPurchase from '../models/PlanPurchase.js';
import { PREMIUM_PLAN_IDS, PREMIUM_ACCESS_ROLES } from '../constants/accessPlans.js';
import { onboardingCompleteExpression } from '../utils/onboarding.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const PLAN_LABELS = { free: 'Free', monthly: 'Monthly', semester: 'Semester', yearly: 'Yearly', expired: 'Expired' };

// A positive projection also protects these endpoints from future credential fields.
export const ADMIN_USER_FIELDS = [
  '_id', 'email', 'role', 'accessRole', 'isVerified', 'deactivated', 'createdAt', 'updatedAt', 'lastLoginAt',
  'onboardingCompleted', 'gettingStartedStatus', 'resumeFeaturesAllowed', 'telegramAlertsAllowed', 'applicationsAllowed',
  'profile.name', 'profile.graduateEducation', 'profile.branch', 'profile.passingYear',
  'profile.preferredJobTypes', 'profile.locationPreference', 'profile.profilePreferenceFilters',
  'profile.telegramAlertFilters', 'profile.telegramAlertTemplate', 'google.picture',
  'premium.planId', 'premium.status', 'premium.startedAt', 'premium.expiresAt', 'premium.telegramAlertsEnabled',
  'telegram.chatId', 'telegram.username', 'telegram.linkedAt', 'telegram.optedOutAt',
].join(' ');

export function getAdminUserPeriod(value, now = new Date()) {
  const days = [7, 30, 90].includes(Number(value)) ? Number(value) : 30;
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * DAY_MS);
  return { days, start, end: now, previousStart: new Date(start.getTime() - days * DAY_MS),
    previousEnd: new Date(now.getTime() - days * DAY_MS) };
}

export function parseAdminJoinedDate(value, endOfDay = false) {
  const parsed = new Date(value);
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) parsed.setUTCHours(23, 59, 59, 999);
  return parsed;
}

const isDate = field => ({ $eq: [{ $type: field }, 'date'] });
const isTrue = field => ({ $eq: [{ $ifNull: [field, false] }, true] });
// Hydrated users receive the schema's false default only when the field is absent.
// Explicit null is allowed by the existing resume access middleware.
const resumeEnabledExpression = { $and: [
  { $ne: [{ $type: '$resumeFeaturesAllowed' }, 'missing'] },
  { $ne: ['$resumeFeaturesAllowed', false] },
] };
const inPeriod = (field, start, end) => ({ $and: [isDate(field), { $gte: [field, start] }, { $lte: [field, end] }] });

const activePremiumExpression = now => ({ $and: [
  { $in: ['$premium.planId', PREMIUM_PLAN_IDS] },
  { $eq: ['$premium.status', 'active'] },
  isDate('$premium.expiresAt'), { $gt: ['$premium.expiresAt', now] },
] });

const expiredPremiumExpression = now => ({ $or: [
  { $eq: ['$premium.status', 'expired'] },
  { $and: [
    { $or: [{ $in: ['$premium.planId', PREMIUM_PLAN_IDS] }, { $in: ['$accessRole', PREMIUM_ACCESS_ROLES] }] },
    isDate('$premium.expiresAt'), { $lte: ['$premium.expiresAt', now] },
  ] },
] });

const linkedTelegramExpression = { $and: [
  { $eq: [{ $type: '$telegram.chatId' }, 'string'] },
  { $ne: ['$telegram.chatId', ''] }, isDate('$telegram.linkedAt'),
  { $or: [{ $eq: [{ $ifNull: ['$telegram.optedOutAt', null] }, null] },
    { $gt: ['$telegram.linkedAt', '$telegram.optedOutAt'] }] },
] };

const planExpression = now => ({ $switch: {
  branches: [
    { case: activePremiumExpression(now), then: '$premium.planId' },
    { case: expiredPremiumExpression(now), then: 'expired' },
  ], default: 'free',
} });

export function buildAdminUserFilter(filters, now = new Date()) {
  const query = {};
  const expressions = [];
  const { start } = getAdminUserPeriod(filters.days, now);
  if (filters.role === 'user') query.role = { $in: ['user', null] };
  if (filters.role === 'admin') query.role = 'admin';
  if (filters.verified === 'true') query.isVerified = true;
  if (filters.verified === 'false') query.isVerified = { $ne: true };
  if (filters.status === 'active') query.deactivated = { $ne: true };
  if (filters.status === 'deactivated') query.deactivated = true;
  if (filters.onboarding === 'complete') expressions.push(onboardingCompleteExpression);
  if (filters.onboarding === 'incomplete') expressions.push({ $not: [onboardingCompleteExpression] });
  if (filters.resume === 'true') expressions.push(resumeEnabledExpression);
  if (filters.resume === 'false') expressions.push({ $not: [resumeEnabledExpression] });
  if (filters.activity === 'recent') query.lastLoginAt = { $gte: start, $lte: now };
  if (filters.activity === 'dormant') query.lastLoginAt = { $type: 'date', $lt: start };
  if (filters.activity === 'never') query.lastLoginAt = null;
  if (filters.telegram === 'restricted') query.telegramAlertsAllowed = false;
  if (filters.telegram === 'linked') expressions.push(linkedTelegramExpression);
  if (filters.telegram === 'unlinked') expressions.push({ $not: [linkedTelegramExpression] });
  if (filters.plan === 'premium' || filters.plan === 'expiring') {
    query['premium.status'] = 'active';
    query['premium.planId'] = { $in: PREMIUM_PLAN_IDS };
    query['premium.expiresAt'] = { $gt: now,
      ...(filters.plan === 'expiring' ? { $lte: new Date(now.getTime() + 7 * DAY_MS) } : {}) };
  } else if (PREMIUM_PLAN_IDS.includes(filters.plan)) {
    query['premium.status'] = 'active';
    query['premium.planId'] = filters.plan;
    query['premium.expiresAt'] = { $gt: now };
  } else if (['free', 'expired'].includes(filters.plan)) {
    expressions.push({ $eq: [planExpression(now), filters.plan] });
  }
  if (filters.branch) query['profile.branch'] = filters.branch;
  if (filters.passingYear !== undefined && filters.passingYear !== '') query['profile.passingYear'] = Number(filters.passingYear);
  if (filters.joinedFrom || filters.joinedTo) {
    query.createdAt = {
      ...(filters.joinedFrom ? { $gte: parseAdminJoinedDate(filters.joinedFrom) } : {}),
      ...(filters.joinedTo ? { $lte: parseAdminJoinedDate(filters.joinedTo, true) } : {}),
    };
  }
  const search = String(filters.search || '').trim().slice(0, 200);
  if (search) {
    const literal = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ email: literal }, { 'profile.name': literal }];
  }
  if (expressions.length) query.$expr = { $and: expressions };
  return query;
}

export const ADMIN_USER_SORTS = {
  newest: { createdAt: -1, _id: -1 }, oldest: { createdAt: 1, _id: 1 },
  last_login: { lastLoginAt: -1, _id: -1 }, name: { 'profile.name': 1, _id: 1 },
};

const countWhen = condition => ({ $sum: { $cond: [condition, 1, 0] } });
const dailyGroup = field => ({ $dateToString: { format: '%Y-%m-%d', date: field, timezone: 'UTC' } });
const countBy = key => [{ $group: { _id: key, count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } }, { $limit: 10 }, { $project: { _id: 0, key: '$_id', count: 1 } }];

function fillDays(rows, start, days) {
  const counts = new Map(rows.map(row => [row._id, row.count]));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * DAY_MS).toISOString().slice(0, 10);
    return { date, count: counts.get(date) || 0 };
  });
}

export async function loadAdminUserInsights(value, now = new Date()) {
  const { days, start, end, previousStart, previousEnd } = getAdminUserPeriod(value, now);
  const premium = activePremiumExpression(now);
  const summary = {
    total: { $sum: 1 }, enabled: countWhen({ $not: [isTrue('$deactivated')] }),
    deactivated: countWhen(isTrue('$deactivated')), verified: countWhen(isTrue('$isVerified')),
    onboarded: countWhen(onboardingCompleteExpression), telegramLinked: countWhen(linkedTelegramExpression),
    resumeEnabled: countWhen(resumeEnabledExpression), premium: countWhen(premium),
    expiringSoon: countWhen({ $and: [premium, { $lte: ['$premium.expiresAt', new Date(now.getTime() + 7 * DAY_MS)] }] }),
    newUsers: countWhen(inPeriod('$createdAt', start, end)), previousNewUsers: countWhen(inPeriod('$createdAt', previousStart, previousEnd)),
    signedIn: countWhen(inPeriod('$lastLoginAt', start, end)),
  };
  const [userResults, clickResults, purchaseResults] = await Promise.all([
    User.aggregate([{ $facet: {
      summary: [{ $group: { _id: null, ...summary } }, { $project: { _id: 0 } }],
      growth: [{ $match: { createdAt: { $gte: start, $lte: end } } },
        { $group: { _id: dailyGroup('$createdAt'), count: { $sum: 1 } } }],
      plans: [{ $group: { _id: planExpression(now), count: { $sum: 1 } } }],
      branches: [{ $match: { 'profile.branch': { $type: 'string' } } },
        { $match: { $expr: { $ne: [{ $trim: { input: '$profile.branch' } }, ''] } } },
        ...countBy('$profile.branch')],
      graduationYears: [{ $match: { 'profile.passingYear': { $type: 'number' } } },
        ...countBy({ $toString: '$profile.passingYear' })],
    } }]).exec(),
    Click.aggregate([
      { $match: { user: { $type: 'objectId' }, clickedAt: { $gte: previousStart, $lte: end } } },
      // Ignore anonymous clicks and orphaned historical references after account deletion.
      { $lookup: { from: User.collection.name, localField: 'user', foreignField: '_id',
        pipeline: [{ $project: { _id: 1 } }], as: 'registeredAccount' } },
      { $match: { 'registeredAccount.0': { $exists: true } } },
      { $facet: {
        current: [{ $match: { clickedAt: { $gte: start, $lte: end } } },
          { $group: { _id: '$user', clicks: { $sum: 1 } } },
          { $group: { _id: null, engagedUsers: { $sum: 1 }, applyClicks: { $sum: '$clicks' } } }],
        previous: [{ $match: { clickedAt: { $gte: previousStart, $lte: previousEnd } } },
          { $group: { _id: '$user' } }, { $count: 'count' }],
        engagement: [{ $match: { clickedAt: { $gte: start, $lte: end } } },
          { $group: { _id: { date: dailyGroup('$clickedAt'), user: '$user' } } },
          { $group: { _id: '$_id.date', count: { $sum: 1 } } }],
      } },
    ]).exec(),
    PlanPurchase.aggregate([
      // Creation time is the recorded order-placement date, not a payment or upgrade timestamp.
      { $match: { status: 'paid', provider: 'razorpay', createdAt: { $gte: previousStart, $lte: end } } },
      { $facet: {
        current: [{ $match: { createdAt: { $gte: start, $lte: end } } }, { $count: 'count' }],
        previous: [{ $match: { createdAt: { $gte: previousStart, $lte: previousEnd } } }, { $count: 'count' }],
        trend: [{ $match: { createdAt: { $gte: start, $lte: end } } },
          { $group: { _id: dailyGroup('$createdAt'), count: { $sum: 1 } } }],
      } },
    ]).exec(),
  ]);
  const users = userResults[0] || {};
  const clicks = clickResults[0] || {};
  const purchases = purchaseResults[0] || {};
  const plans = new Map((users.plans || []).map(row => [row._id, row.count]));
  return {
    days, generatedAt: now, period: { start, end, previousStart, previousEnd },
    summary: { ...Object.fromEntries(Object.keys(summary).map(key => [key, 0])), ...users.summary?.[0],
      engagedUsers: clicks.current?.[0]?.engagedUsers || 0, previousEngagedUsers: clicks.previous?.[0]?.count || 0,
      applyClicks: clicks.current?.[0]?.applyClicks || 0 },
    growth: fillDays(users.growth || [], start, days), engagement: fillDays(clicks.engagement || [], start, days),
    plans: Object.entries(PLAN_LABELS).map(([key, label]) => ({ key, label, count: plans.get(key) || 0 })),
    branches: users.branches || [], graduationYears: users.graduationYears || [],
    purchases: {
      paidOrders: purchases.current?.[0]?.count || 0,
      previousPaidOrders: purchases.previous?.[0]?.count || 0,
      trend: fillDays(purchases.trend || [], start, days),
    },
  };
}
