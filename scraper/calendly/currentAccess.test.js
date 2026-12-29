import assert from 'node:assert/strict'
import test from 'node:test'
import { buildScrapers } from '../../scraper-support/providers/index.js'
import { CAREERS_URL } from './script.js'

test('registered Calendly stops at the original HTTP 200 access challenge before opening the body', async () => {
  const source = buildScrapers().find(item => item.name === 'calendly')
  const calls = []
  await assert.rejects(source.run({
    async fetchImpl(url, init) {
      calls.push([url, init.method, init.credentials, init.redirect])
      return {
        url, status: 200, headers: new Headers({ 'content-type': 'text/html', 'cf-mitigated': 'challenge' }),
        bodyUsed: false,
        body: {
          getReader() { assert.fail('Blocked body must stay unread') },
          async cancel() {},
        },
      }
    },
  }), error => error.httpStatus === 200 && error.responseUrl === CAREERS_URL
    && error.failureKind === 'blocked_or_access_denied' && error.accessChallenge === true
    && error.lifecycleCleanupAllowed === false)
  assert.deepEqual(calls, [[CAREERS_URL, 'GET', 'omit', 'manual']])
})

test('registered Calendly retains an original redirect instead of following it', async () => {
  const source = buildScrapers().find(item => item.name === 'calendly')
  const calls = []
  await assert.rejects(source.run({
    async fetchImpl(url) {
      calls.push(url)
      const response = new Response(null, { status: 302, headers: { location: 'https://other.example/careers' } })
      Object.defineProperty(response, 'url', { value: url })
      return response
    },
  }), error => error.httpStatus === 302 && error.responseUrl === CAREERS_URL)
  assert.deepEqual(calls, [CAREERS_URL])
})
