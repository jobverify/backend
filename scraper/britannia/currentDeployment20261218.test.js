import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyBritanniaPublicClient } from './publicClient.js'
import { qualifyCurrentBritanniaService } from './currentService20261128.js'
import { BOARD_URL, NOAUTH_TOKEN_URL } from './script.js'
import { getScraperCatalog, createCatalogScraper } from '../../scraper-support/providers/index.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-deployment-20261218.json.gz', import.meta.url))))
const byURL = new Map(fixture.initial.map(row => [row.url, row]))
const main = fixture.initial.find(row => /\/main\./.test(row.url))
const boardHTML = byURL.get(BOARD_URL).body
const qualify = (change = body => body, html = boardHTML) => verifyBritanniaPublicClient({ boardHTML: html, fetchScript: async url => {
  assert.ok(byURL.has(url), 'Only current declared scripts may be read: ' + url)
  return change(byURL.get(url).body, url)
} })

test('December 18 Britannia service binds both API bases and six complete public methods', () => {
  const service = qualifyCurrentBritanniaService(main.body)
  assert.equal(service.apiBaseURL, 'https://thapi-stage2.azurewebsites.net')
  assert.ok(service.publicMethods.includes('getJobInfo'))
  assert.equal(service.publicMethods.length, 6)
})

test('December 18 Britannia admits only the original coherent deployment and role cohort', async () => {
  const result = await qualify()
  assert.equal(result.url, main.url)
  assert.equal(result.configuredInventory, true)
  assert.equal(Object.keys(result.programs).length, 4)
  assert.deepEqual(Object.keys(result.rolePrograms).sort(), fixture.rolePrograms.map(row => row.url).sort())
})

for (const row of fixture.initial.filter(row => row.url.endsWith('.js'))) test('December 18 Britannia rejects changed deployment entity ' + new URL(row.url).pathname, async () => {
  await assert.rejects(qualify((body, url) => url === row.url ? body + '\nchanged' : body), /current public (?:deployment|client) bytes changed/)
})

test('December 18 Britannia rejects an inert or mixed main declaration before reading scripts', async () => {
  for (const replacement of ['type="application/json" src="' + new URL(main.url).pathname + '"', 'src="/main.76897f3dd09029f5fb5e.chunk.js"']) {
    let calls = 0
    await assert.rejects(verifyBritanniaPublicClient({ boardHTML: boardHTML.replace('src="' + new URL(main.url).pathname + '"', replacement), fetchScript: async () => { calls++; return '' } }), /missing, ambiguous or inert|deployment declaration changed/)
    assert.equal(calls, 0)
  }
})

test('December 18 Britannia does not accept a changed copy API base or full-role method', () => {
  for (const [before, after] of [['this.API_SERVER_COPY_BASE_URL="https://thapi-stage2.azurewebsites.net"', 'this.API_SERVER_COPY_BASE_URL="https://example.com"'], ['getJobInfo(e){', 'getJobInfo(e){throw Error("changed");']]) {
    const body = main.body.replace(before, after)
    assert.notEqual(body, main.body)
    assert.throws(() => qualifyCurrentBritanniaService(body), /current native public/)
  }
})

test('December 18 Britannia registered reader reaches the anonymous session after current client proof', async () => {
  const marker = Object.freeze({ stopped: 'anonymous public session' }), calls = []
  const provider = getScraperCatalog().find(value => value.source === 'britannia')
  await assert.rejects(createCatalogScraper(provider).run({ requestIntervalMs: 0, fetchImpl: async (input, init) => {
    const url = String(input); calls.push(url)
    assert.equal(init.redirect, 'manual'); assert.equal(init.credentials, 'omit')
    if (url === NOAUTH_TOKEN_URL) throw marker
    const row = byURL.get(url); assert.ok(row, 'Uncaptured request: ' + url)
    return Object.defineProperty(new Response(row.body, { status: row.status, headers: row.headers }), 'url', { value: row.finalURL })
  } }), error => error === marker)
  assert.equal(calls.length, 7)
  assert.equal(calls.at(-1), NOAUTH_TOKEN_URL)
})
