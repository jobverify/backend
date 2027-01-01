import assert from 'node:assert/strict';
import test from 'node:test';
import { createNativeScraper, nativeProfile } from './native.js';

const terminal = (url, status) => ({ url, status, headers: {}, bodyBase64: '' });

test('Lupin repeats the same public read once after a socket reset', async () => {
  const urls = [];
  await assert.rejects(createNativeScraper().run({ fetchPage: async url => {
    urls.push(url);
    if (urls.length === 1) throw Object.assign(new Error('socket reset'), { code: 'ECONNRESET' });
    return terminal(url, 403);
  } }), /status\/security hold 403/);
  assert.deepEqual(urls, [nativeProfile.primaryURL, nativeProfile.primaryURL]);
});

test('Lupin stops immediately on a rate limit', async () => {
  const urls = [];
  await assert.rejects(createNativeScraper().run({ fetchPage: async url => {
    urls.push(url);
    return terminal(url, 429);
  } }), /status\/security hold 429/);
  assert.deepEqual(urls, [nativeProfile.primaryURL]);
});
