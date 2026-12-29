import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { run } from './script.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-prefix-20261220.json.gz', import.meta.url))))
for (const packet of fixture.packets) assert.equal(createHash('sha256').update(packet.body).digest('hex'), packet.sha256)
const originals = new Map(fixture.packets.map(packet => [packet.url, packet]))
const GOOD = '147575000039670411'
const BOARD = 'https://bceglobaltech.zohorecruit.in/jobs/Careers'
const DETAIL = 'https://bceglobaltech.zohorecruit.in/recruit/v2/public/Job_Openings/' + GOOD + '?source=CareerSite&pagename=Careers'
const extra = 'Additional professional certification is required for this role.'

test('embedded board-only mandatory criteria stay retained and hold their own role while the native API and details remain unchanged', async () => {
  const calls = [], mutatedBoards = []
  const load = (url, init) => {
    init.signal?.throwIfAborted(); calls.push(url)
    const original = originals.get(url)
    if (!original) throw Object.assign(Error('Uncaptured native detail remains unavailable'), { fixtureBoundary: true })
    const packet = structuredClone(original)
    if (url === DETAIL) {
      const payload = JSON.parse(packet.body)
      payload.data[0].Country = 'India'
      packet.body = JSON.stringify(payload)
    }
    if (url === BOARD) {
      const carriers = readNativeDocument(packet.body).nodes(node => node.tag === 'input' && node.attrs.type === 'hidden' && node.attrs.id === 'jobs')
      assert.equal(carriers.length, 1)
      const embedded = JSON.parse(carriers[0].attrs.value), row = embedded.find(value => value.id === GOOD)
      assert(row)
      row.Job_Description += ' ' + extra
      mutatedBoards.push(row)
      const encoded = JSON.stringify(embedded).replace(/&/g, '&amp;').replace(/"/g, '&#34;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const matches = [...packet.body.matchAll(/<input type="hidden" value="[^"]*" id="jobs">/g)]
      assert.equal(matches.length, 1, 'Preserve the exact genuine hidden carrier syntax')
      packet.body = packet.body.replace(matches[0][0], '<input type="hidden" value="' + encoded + '" id="jobs">')
    }
    return packet
  }
  // Two separately requested phases reuse the real saved bytes only as a
  // behavioral fixture. The fourteen unreached details remain missing.
  const jobs = await run({ detailConcurrency: 1, now: () => fixture.capturedAt,
    fetchPage: async (url, init) => { const packet = load(url, init); return { status: packet.status, url: packet.finalUrl, html: packet.body, contentType: packet.contentType } },
    fetchJson: async (url, init) => JSON.parse(load(url, init).body),
  })
  assert.equal(mutatedBoards.length, 2)
  assert.equal(calls.filter(url => url === DETAIL).length, 2)
  const audit = jobs.nativeCollectionEvidence, observation = audit.observations.find(row => row.id === GOOD)
  for (const snapshot of audit.nativeSnapshots) assert(snapshot.embeddedRecords.find(row => row.id === GOOD).Job_Description.includes(extra))
  assert(!observation.openingListing.Job_Description.includes(extra))
  assert(!observation.openingDetail.Job_Description.includes(extra))
  assert.equal(jobs.length, 0, 'Native detail cannot qualify a role while the first-party embedded board carries additional mandatory criteria')
  assert.match(observation.holds.join(' '), /embedded.*(criteria|description)|board.*(criteria|description)/i)
  assert(observation.openingEmbedded.Job_Description.includes(extra))
  assert(observation.closingEmbedded.Job_Description.includes(extra))
  assert.equal(audit.companyIndiaTotal, null)
  assert.equal(audit.lifecycleCleanupAllowed, false)
})
