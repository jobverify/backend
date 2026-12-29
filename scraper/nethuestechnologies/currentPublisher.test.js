import assert from 'node:assert/strict'
import test from 'node:test'

import { CAREER_PAGE_URL, run } from './script.js'

const response = (url, body, status = 200, headers = {}) => Object.defineProperty(new Response(body, {
  status, headers: { 'content-type': 'text/html', ...headers },
}), 'url', { value: url })

test('Nethues stops a public access challenge before reading the response body', async () => {
  const requests = []
  let pulled = false
  let canceled = false
  await assert.rejects(run({ fetchImpl: async url => {
    requests.push(url)
    const body = new ReadableStream({
      pull() { pulled = true },
      cancel() { canceled = true },
    }, { highWaterMark: 0 })
    return response(url, body, 429, { 'retry-after': '90' })
  } }), { status: 429, failureKind: 'blocked_or_access_denied', abortRetries: true })
  assert.deepEqual(requests, [CAREER_PAGE_URL])
  assert.equal(pulled, false)
  assert.equal(canceled, true)
})

test('Nethues retries a connection timeout only at the same careers URL and holds unreviewed tab controls', async () => {
  const requests = []
  const html = '<title>We Are Hiring, Latest IT Jobs in Delhi - Nethues Technologies</title>'
    + `<link rel="canonical" href="${CAREER_PAGE_URL}"><script>const changed = true</script>`
  await assert.rejects(run({ fetchImpl: async url => {
    requests.push(url)
    if (requests.length === 1) throw Object.assign(Error('Connection timed out'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
    return response(url, html)
  } }), /public inline role and shared intake controls changed/)
  assert.deepEqual(requests, [CAREER_PAGE_URL, CAREER_PAGE_URL])
})
