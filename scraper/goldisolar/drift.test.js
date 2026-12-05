import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as scraper from './script.js'

// The missing standalone HTML is replaced by the already retained genuine Nov21 whole response, with its original provenance.
const original = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-registered-unavailable-20261121.json.gz', import.meta.url)))).requests[0]
const html = Buffer.from(original.bodyBase64, 'base64').toString('utf8')

test('Goldi recorded November21 password gate reports unavailable inventory', async () => {
  await assert.rejects(scraper.createGoldiSolarScraper().run({ fetchText: async () => html }), /password.protected|password gate/i)
})
