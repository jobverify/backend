import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../src/models/User.js';
import BlacklistedToken from '../src/models/BlacklistedToken.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'cloudflare-admin-route-test-secret-at-least-32-characters';
delete process.env.CLOUDFLARE_USAGE_API_TOKEN;
delete process.env.CLOUDFLARE_ACCOUNT_ID;
const { default: adminRoutes } = await import('../src/routes/adminRoutes.js');

test('Cloudflare usage is admin-only and reports unconfigured safely without provider calls', async t => {
  const admin = new User({ email: 'admin@example.test', role: 'admin', isVerified: true });
  const member = new User({ email: 'member@example.test', role: 'user', isVerified: true });
  t.mock.method(BlacklistedToken, 'findOne', async () => null);
  t.mock.method(User, 'findById', id => ({ select: async () => String(id) === String(admin._id) ? admin : member }));
  const realFetch = globalThis.fetch;
  let providerCalls = 0;
  t.mock.method(globalThis, 'fetch', async (...args) => {
    if (String(args[0]).startsWith('https://api.cloudflare.com/')) {
      providerCalls += 1;
      throw new Error('Provider must not be contacted');
    }
    return realFetch(...args);
  });
  const app = express();
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = user => fetch(`http://127.0.0.1:${server.address().port}/api/admin/cloudflare/usage`, {
    headers: user ? { authorization: `Bearer ${jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET)}` } : {},
  });
  assert.equal((await request(null)).status, 401);
  assert.equal((await request(member)).status, 403);
  const response = await request(admin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.data.status, 'unconfigured');
  assert.equal(body.data.metrics.length >= 12, true);
  assert.equal(providerCalls, 0);
  assert.equal(JSON.stringify(body).includes(process.env.JWT_SECRET), false);
});
