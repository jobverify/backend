import assert from 'node:assert/strict';
import test from 'node:test';
import { findIndexedPages } from '../src/seo/indexedPages.js';
import { requestProviderJson } from '../src/seo/providerHttp.js';

const env = { SERPAPI_KEY: 'fixture-serp-key' };
const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });

test('keyword lookup uses a quoted Google site query, filters host boundaries, preserves rank and deduplicates URLs', async () => {
  let requested;
  const report = await findIndexedPages({ domain: 'example.com', keyword: '"remote developer"' }, {
    env, fetchImpl: async (url, options) => {
      requested = new URL(url);
      assert.equal(options.redirect, 'error');
      return json({ organic_results: [
        { position: 1, link: 'https://example.com.evil.org/jobs', title: 'Remote developer' },
        { position: 2, link: 'https://jobs.example.com/role#top', title: 'Remote developer jobs', snippet: 'Find roles.' },
        { position: 3, link: 'https://jobs.example.com/role', title: 'Remote developer jobs' },
        { position: 4, link: 'https://example.com/other', title: 'Remote developers' },
        { position: 5, link: 'javascript:alert(1)', title: 'Remote developer' },
      ] });
    },
  });
  assert.equal(requested.origin, 'https://serpapi.com');
  assert.equal(requested.searchParams.get('q'), 'site:example.com "remote developer"');
  assert.equal(requested.searchParams.get('engine'), 'google');
  assert.equal(report.results.length, 1);
  assert.equal(report.results[0].rank, 2);
  assert.equal(report.results[0].url, 'https://jobs.example.com/role');
  assert.deepEqual(report.results[0].matchedFields, ['title']);
  assert.equal(report.unverifiedCount, 1);
  assert.match(report.notes.join(' '), /not.*traffic/i);
});

test('lookup rejects malformed targets and reports missing credentials without fetching', async () => {
  for (const domain of ['localhost', '127.0.0.1', 'https://user:pass@example.com', 'https://example.com/path', 'example.com:443', 'example.com site:evil.com']) {
    await assert.rejects(findIndexedPages({ domain, keyword: 'jobs' }, { env }), error => error.status === 400);
  }
  await assert.rejects(findIndexedPages({ domain: 'example.com', keyword: 'jobs "OR" secret' }, { env }), error => error.status === 400);
  await assert.rejects(findIndexedPages({ domain: 'example.com', keyword: 'jobs' }, { env: {} }), error => error.status === 503);
});

test('empty Google results are an explicit empty report; provider errors never echo secrets', async () => {
  const report = await findIndexedPages({ domain: 'example.com', keyword: 'jobs' }, { env, fetchImpl: async () => json({ organic_results: [] }) });
  assert.deepEqual(report.results, []);
  assert.match(report.summary, /0/);
  await assert.rejects(findIndexedPages({ domain: 'example.com', keyword: 'jobs' }, {
    env, fetchImpl: async () => json({ error: 'fixture-serp-key is invalid' }),
  }), error => error.status === 502 && !error.message.includes(env.SERPAPI_KEY));
});

test('provider transport bounds response bytes and masks network and non-JSON failures', async () => {
  await assert.rejects(requestProviderJson('https://provider.example', {}, { maxBytes: 4, fetchImpl: async () => new Response('123456') }), /too large/i);
  await assert.rejects(requestProviderJson('https://provider.example', {}, { fetchImpl: async () => { throw new Error('secret-key'); } }), error => !error.message.includes('secret-key'));
  await assert.rejects(requestProviderJson('https://provider.example', {}, { fetchImpl: async () => new Response('not JSON') }), /invalid.*response/i);
});
