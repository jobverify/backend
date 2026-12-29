import assert from 'node:assert/strict'
import test from 'node:test'
import { hasCurrentCareerShell } from './currentJobs.js'
import { HOMEPAGE_URL, JOBS_URL, run } from './script.js'

const title = 'Red Balloon Aerospace | Persistent Near-Space Infrastructure'
const client = '/assets/index-aHRM3aJt.js'
const shell = `<html lang="en"><head><title>${title}</title>
  <meta property="og:title" content="${title}"><meta property="og:url" content="${HOMEPAGE_URL}">
  <script type="module" src="${client}"></script></head><body><div id="root"></div></body></html>`

const response = (url, body, status = 200, headers = { 'Content-Type': 'text/html' }) => {
  const result = new Response(body, { status, headers })
  Object.defineProperty(result, 'url', { value: url })
  return result
}

test('Red Balloon binds the current employer shell to one exact active module', () => {
  assert.equal(hasCurrentCareerShell(shell), true)
  assert.equal(hasCurrentCareerShell(shell.replace(client, '/assets/index-elsewhere.js')), false)
  assert.equal(hasCurrentCareerShell(shell.replace(`src="${client}"`, `nomodule src="${client}"`)), false)
  assert.equal(hasCurrentCareerShell(shell.replace(HOMEPAGE_URL, 'https://unrelated.example/')), false)
})

test('Red Balloon stops on a denied public careers read before attempting the client or feed', async () => {
  const seen = []
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    seen.push(url)
    if (url === HOMEPAGE_URL) return response(url, shell)
    assert.equal(url, JOBS_URL)
    return response(url, 'Denied', 403)
  }
  await assert.rejects(run({ fetchImpl }), error => error.status === 403 && error.failureKind === 'blocked_or_access_denied')
  assert.deepEqual(seen, [HOMEPAGE_URL, JOBS_URL])
})

test('Red Balloon rejects an altered client before opening any declared public jobs service', async () => {
  const seen = []
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    seen.push(url)
    if (url === HOMEPAGE_URL || url === JOBS_URL) return response(url, shell)
    assert.equal(url, new URL(client, HOMEPAGE_URL).href)
    return response(url, 'export {}', 200, { 'Content-Type': 'text/javascript' })
  }
  await assert.rejects(run({ fetchImpl }), /careers program changed/i)
  assert.deepEqual(seen, [HOMEPAGE_URL, JOBS_URL, new URL(client, HOMEPAGE_URL).href])
})
