import assert from 'node:assert/strict';
import test from 'node:test';
import { extractCompanyWebsiteMetadata, fetchCompanyWebsiteMetadata } from '../src/services/companyWebsiteMetadata.js';

test('company evidence decodes title/meta text and ignores JobPosting industry metadata', () => {
  const metadata = extractCompanyWebsiteMetadata(`<title>Example &amp; Partners</title>
    <meta content='Our IT services &amp; custom software development company.' name='description'>
    <meta property="og:description" content="Our IT services &amp; custom software development company.">
    <script type="application/ld+json">{"@type":"JobPosting","industry":"Banking"}</script>
    <script type="application/ld+json">{"@graph":[{"@type":"Organization","industry":"Technology services"}]}</script>`);
  assert.equal(metadata.title, 'Example & Partners');
  assert.equal(metadata.description, 'Our IT services & custom software development company.');
  assert.deepEqual(metadata.industries, ['Technology services']);
});

test('homepage fetches are bounded and a shared recruiting host never becomes employer evidence', async () => {
  await fetchCompanyWebsiteMetadata('jobs.example.com', { timeoutMs: 1234, fetchPage: async (url, options) => {
    assert.equal(url, 'https://example.com/');
    assert.equal(options.timeoutMs, 1234);
    assert.equal(options.maxRedirects, 4);
    assert.equal(options.maxBytes, 2000000);
    return { url: 'https://www.example.com/', status: 200, headers: { 'content-type': 'text/html' }, body: '<title>Example</title>' };
  } });
  assert.equal(await fetchCompanyWebsiteMetadata('tenant.myworkdayjobs.com', { fetchPage: () => assert.fail('shared board must not be fetched') }), null);
});
