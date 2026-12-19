import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { run } from './script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-prefix-20261207.json.gz', import.meta.url))))
const responses = new Map(fixture.responses.map(row => {
  const bytes = Buffer.from(row.bodyBase64, 'base64')
  assert.equal(bytes.length, row.bytes); assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256)
  return [row.requestedUrl, bytes.toString('utf8')]
}))
async function prefix(location = 'Bangalore-Karnataka') {
  const calls = []
  let error
  try {
    await run({ now: () => fixture.sourceClock, fetchText: async url => {
      calls.push(url)
      const html = responses.get(url)
      if (!html) throw Error('UNOBSERVED_ROLE_INPUT ' + url)
      return html.replaceAll('Bangalore-Karnataka', location)
    } })
  } catch (caught) { error = caught }
  assert.ok(error, 'The genuine prefix cannot establish uncaptured roles')
  return { calls, error }
}

test('the original current Bangalore-Karnataka role passes geography before requesting the next real declared role', async () => {
  const { calls, error } = await prefix()
  assert.equal(error.message, 'UNOBSERVED_ROLE_INPUT https://www.panaceamedical.in/careers/jobs/vmc-cnc-edm-machine-technicians/')
  assert.equal(calls.length, 6)
})
for (const location of ['Bangalore-California', 'Bangalore-Karnataka / United States', 'Bangalore-Karnataka / Remote', 'Bangalore-Karnataka / Unknown']) {
  test('the complete native location remains unverified with another unknown or foreign place: ' + location, async () => {
    const { calls, error } = await prefix(location)
    assert.match(error.message, /unverified India job location scope/)
    assert.equal(calls.length, 5)
  })
}
