import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import express from 'express';
import { validateRequest } from '../src/middleware/validateRequest.js';
import {
  adminUserInsightsQueryValidation,
  adminUsersQueryValidation,
} from '../src/validation/requestValidators.js';

test('admin filters validate without replacing the Express query getter', async t => {
  const app = express();
  const queryGetter = Object.getOwnPropertyDescriptor(express.request, 'query').get;
  app.use((req, _res, next) => {
    // Express 5 reparses query on every read. Bundled ESM dependencies throw
    // when they try to replace that getter; enforce the same boundary in Node.
    Object.defineProperty(req, 'query', {
      get() { return queryGetter.call(this); },
      set() { throw new TypeError('Request query is read-only'); },
    });
    next();
  });
  app.get('/insights', adminUserInsightsQueryValidation, validateRequest,
    (_req, res) => res.json({ success: true }));
  app.get('/directory', adminUsersQueryValidation, validateRequest,
    (_req, res) => res.json({ success: true }));
  app.use((error, _req, res, _next) => res.status(500).json({ message: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = async path => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`);
    return { status: response.status, body: await response.json() };
  };
  for (const name of ['insights', 'directory']) {
    await t.test(`${name} accepts scalar filters and empty parameter names`, async () => {
      for (const search of ['', '?days=7', '?days=30', '?days=90', '?=x', '?=x&days=7',
        '?passingYear=2015', '?passingYear=2030',
        '?days=30&page=1&limit=20&branch=C%2B%2B%20%5BAI%5D&sort=newest']) {
        const result = await request(`/${name}${search}`);
        assert.equal(result.status, 200, `${search}: ${JSON.stringify(result.body)}`);
        assert.equal(result.body.success, true);
      }
    });
    await t.test(`${name} rejects invalid, duplicate and nested filters without a server error`, async () => {
      for (const search of ['?days=7&days=30', '?search=one&search=two',
        '?branch.name=CSE', '?branch%5Bname%5D=CSE', '?plan%5B%24ne%5D=free',
        '?%5C*=one&%5C*=two&*=three', '?=one&=two',
        ...(name === 'directory' ? ['?passingYear=2014', '?passingYear=2031'] : [])]) {
        const result = await request(`/${name}${search}`);
        assert.equal(result.status, 400, search);
        assert.equal(result.body.success, false);
      }
    });
  }
});
