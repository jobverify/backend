import assert from 'node:assert/strict';
import test from 'node:test';
import User from '../src/models/User.js';
import { issueAuthenticatedSession } from '../src/controllers/authController.js';
import { getUserProfile, updateUserProfile } from '../src/controllers/userController.js';

function captureResponse() {
  return {
    status(code) { assert.equal(code, 200); return this; },
    json(body) { this.body = body; return this; },
  };
}

test('saving branch and graduation year completes onboarding without job or location preferences', async t => {
  const user = new User({ email: 'academic-profile@example.test' });
  t.mock.method(User, 'findById', async () => user);
  t.mock.method(user, 'save', async () => user);
  const res = captureResponse();

  await updateUserProfile({ user: { _id: user._id }, body: { branch: ' CSE ', passingYear: 2027 } }, res);

  assert.equal(res.body.onboardingCompleted, true);
  assert.equal(user.onboardingCompleted, true);
  assert.equal(res.body.profile.branch, 'CSE');
  assert.deepEqual([...res.body.profile.preferredJobTypes], []);
  assert.deepEqual([...res.body.profile.locationPreference], []);

  await updateUserProfile({ user: { _id: user._id }, body: { profilePreferenceFilters: {} } }, res);
  assert.equal(res.body.onboardingCompleted, true);
  assert.equal(user.gettingStartedStatus, 'pending');
});

for (const profile of [
  {}, { branch: 'CSE' }, { passingYear: 2027 }, { branch: '', passingYear: 2027 },
]) {
  test(`onboarding requires both academic fields: ${JSON.stringify(profile)}`, async t => {
    const user = new User({ email: 'partial-profile@example.test', onboardingCompleted: true,
      profile: { ...profile, preferredJobTypes: ['Intern'], locationPreference: ['Bangalore'] } });
    t.mock.method(User, 'findById', async () => user);
    t.mock.method(user, 'save', async () => user);
    const res = captureResponse();

    await updateUserProfile({ user: { _id: user._id }, body: {} }, res);

    assert.equal(res.body.onboardingCompleted, false);
    assert.equal(user.onboardingCompleted, false);
  });
}

test('profile reads use academic details even when the stored completion flag is outdated', async t => {
  const user = User.hydrate({ email: 'existing-profile@example.test', onboardingCompleted: false,
    profile: { branch: 'CSE', passingYear: 2027 } });
  t.mock.method(User, 'findById', async () => user);
  const res = captureResponse();

  await getUserProfile({ user: { _id: user._id } }, res);

  assert.equal(res.body.onboardingCompleted, true);
  assert.equal(user.onboardingCompleted, false);
});

test('sign-in reports completed onboarding for an existing academic profile', async t => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'onboarding-session-test-secret-at-least-32-characters';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const user = User.hydrate({ email: 'returning-profile@example.test', isVerified: true,
    onboardingCompleted: false, profile: { branch: 'CSE', passingYear: 2027 } });
  t.mock.method(user, 'save', async () => user);
  const res = captureResponse();
  res.cookie = () => res;

  await issueAuthenticatedSession(user, res);

  assert.equal(res.body.user.onboardingCompleted, true);
});
