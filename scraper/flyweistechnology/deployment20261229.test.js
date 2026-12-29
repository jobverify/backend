import assert from 'node:assert/strict'
import test from 'node:test'

import { run } from './script.js'

const HOME = 'https://www.flyweis.technology/'
const styles = ['/_next/static/css/0051c3ee837bcc49.css', '/_next/static/css/425bfa4e1d4486b4.css', '/_next/static/css/0f46dec6d723396c.css']
const homepage = (urls) => `<title>Flyweis Technology | Enterprise AI, ERP, Cloud &amp; Security Partner</title>
  ${urls.map(url => `<link rel="stylesheet" href="${url}" data-precedence="next">`).join('')}`
const response = (url, body, status = 200, type = 'text/html') =>
  Object.defineProperty(new Response(body, { status, headers: { 'content-type': type } }), 'url', { value: url })

test('Flyweis admits the exact current stylesheet tuple before its first declared dependency', async () => {
  const requests = []
  const stop = new Error('Current declared stylesheet reached')
  await assert.rejects(run({ fetchImpl: async (url, init) => {
    requests.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    if (url === HOME) return response(url, homepage(styles))
    throw stop
  } }), error => error === stop)
  assert.deepEqual(requests, [HOME, new URL(styles[0], HOME).href])
})

test('Flyweis rejects a mixture of separately reviewed old and current stylesheet paths', async () => {
  const requests = []
  const mixed = ['/_next/static/css/8ac2af147fdd4582.css', ...styles.slice(1)]
  await assert.rejects(run({ fetchImpl: async url => {
    requests.push(url)
    return response(url, homepage(mixed))
  } }), /native stylesheet declarations changed/)
  assert.deepEqual(requests, [HOME])
})

test('Flyweis stops a denied exact stylesheet before requesting any further native resource', async () => {
  const requests = []
  await assert.rejects(run({ fetchImpl: async url => {
    requests.push(url)
    if (url === HOME) return response(url, homepage(styles))
    return response(url, 'Forbidden', 403, 'text/css')
  } }), /public HTTP status\/final URL changed: 403/)
  assert.deepEqual(requests, [HOME, new URL(styles[0], HOME).href])
})
