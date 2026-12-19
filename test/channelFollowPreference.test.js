import assert from 'node:assert/strict';
import test from 'node:test';
import { validationResult } from 'express-validator';
import User from '../src/models/User.js';
import { userProfileValidation } from '../src/validation/requestValidators.js';
import { updateUserProfile, getUserProfile } from '../src/controllers/userController.js';

test('channel following is a self-confirmed account preference, defaulting to false', () => {
  assert.equal(new User().channelFollowAcknowledged, false);
  const user = new User({ channelFollowAcknowledged: true });
  assert.equal(user.toObject().channelFollowAcknowledged, true);
});

test('profile partial update saves acknowledgement and returns it on subsequent reads', async t => {
  const user = new User({ email: 'follow@example.test', profile: { name: 'Student', branch: 'CSE', passingYear: 2027 } });
  t.mock.method(User, 'findById', async () => user);
  let saves = 0;
  t.mock.method(user, 'save', async () => { saves++; return user; });
  const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; } });
  const res = response();
  await updateUserProfile({ user, body: { channelFollowAcknowledged: true } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(saves, 1);
  assert.equal(res.body.channelFollowAcknowledged, true);
  assert.equal(user.profile.branch, 'CSE');
  const next = response();
  await getUserProfile({ user }, next);
  assert.equal(next.body.channelFollowAcknowledged, true);
});

test('profile accepts boolean acknowledgements and rejects non-booleans', async () => {
  for (const value of [true, false, 'true', 1, null, {}, []]) {
    const req = { body: { channelFollowAcknowledged: value } };
    for (const rule of userProfileValidation) await rule.run(req);
    const errors = validationResult(req).array().filter(error => error.path === 'channelFollowAcknowledged');
    assert.equal(errors.length === 0, typeof value === 'boolean', JSON.stringify(value));
  }
});
