import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createAngelOneScraper } from './script.js'

const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-client-20261218.json.gz', import.meta.url))))
const CLIENT = 'https://angelone.mynexthire.com/employer/ui/js/jobboard/careers.js'
const ENCODER = 'https://angelone.mynexthire.com/employer/ui/js/wowjsons/encoder.js'
const TENANT = 'https://angelone.mynexthire.com/employer/jobboard/details_by_shortname/get/angelone/'
function harness(mutate = () => {}) {
  const requests = []
  return { requests, requestIntervalMs: 0, fetchImpl: async (input, init = {}) => {
    const url = String(input)
    requests.push(url)
    if (url === TENANT) throw Object.assign(new Error('Reached native tenant after current client qualification'), { testTenantReached: true })
    const row = fixture.packets.find(row => row.requestedUrl === url)
    assert.ok(row, 'Uncaptured request: ' + url)
    assert.equal(init.method || 'GET', row.method)
    const state = { url, body: Buffer.from(row.bodyBase64, 'base64').toString(), headers: { ...row.headers }, status: row.status }
    mutate(state)
    return Object.defineProperty(new Response(state.body, { status: state.status, headers: state.headers }), 'url', { value: state.url })
  } }
}

test('the current declared MyNextHire client and list encoder qualify before reading the native tenant', async () => {
  const h = harness()
  await assert.rejects(createAngelOneScraper(h).collect(), error => error.testTenantReached === true)
  assert.equal(h.requests.filter(url => url === ENCODER).length, 1)
  assert.equal(h.requests.at(-1), TENANT)
})

test('a changed read-only native program remains rejected before its dependency or tenant', async () => {
  const h = harness(state => { if (state.url === CLIENT) state.body += '\n// unknown deployment' })
  await assert.rejects(createAngelOneScraper(h).collect(), /native read-only API and pagination program changed/)
  assert.ok(!h.requests.includes(ENCODER))
  assert.ok(!h.requests.includes(TENANT))
})

test('a changed current description encoder remains rejected before native records', async () => {
  const h = harness(state => { if (state.url === ENCODER) state.body = state.body.replace('return doc.body.innerHTML;', 'return "";') })
  await assert.rejects(createAngelOneScraper(h).collect(), /native description encoder program changed/)
  assert.ok(!h.requests.includes(TENANT))
})

test('the new description encoder must be actively and uniquely declared by the native board', async () => {
  for (const transform of [
    html => html.replace('src="/employer/ui/js/wowjsons/encoder.js"', 'src="/employer/ui/js/wowjsons/unreviewed.js"'),
    html => html.replace('</head>', '<script src="/employer/ui/js/wowjsons/encoder.js"></script></head>'),
  ]) {
    const h = harness(state => { if (state.url.endsWith('/employer/jobs/careers')) state.body = transform(state.body) })
    await assert.rejects(createAngelOneScraper(h).collect(), /declared native description encoder missing/)
    assert.ok(!h.requests.includes(TENANT))
  }
})
