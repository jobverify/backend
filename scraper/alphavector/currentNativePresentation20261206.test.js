import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'
const fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261206.json.gz', import.meta.url))))
const PAGE = 'https://www.outdoors91.com/career'
function transport(mutate) {
  return async url => {
    const packet = fixture.packets.find(row => row.url === url)
    assert.ok(packet, 'Unexpected network read: ' + url)
    const response = new Response(url === PAGE ? mutate(packet.body) : packet.body)
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
}

test('CSS-hidden qualification items cannot qualify otherwise published roles', async () => {
  const jobs = await run({ fetchImpl: transport(body => body.replace(/(<h3>\s*Job Qualifications:\s*<\/h3>)([\s\S]*?)(?=<h3>)/g, (_all, heading, section) => heading + section.replace(/<li(?:\s[^>]*)?>/g, '<li class="hide">'))) })
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.heldRecords.length, 3)
  assert.ok(jobs.nativeCollectionEvidence.heldRecords.every(row => /criteria/i.test(row.reason)))
})

test('an additional active srcdoc frame prevents an unsupported scope claim', async () => {
  await assert.rejects(run({ fetchImpl: transport(body => body.replace('</main>', '<iframe srcdoc="&lt;p&gt;More vacancies&lt;/p&gt;"></iframe></main>')) }), /frame|scope/i)
})
