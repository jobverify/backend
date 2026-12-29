import assert from 'node:assert/strict'
import test from 'node:test'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CURRENT_DARWINBOX_BOARD, CURRENT_DARWINBOX_CLIENT, hasCurrentSonataHandoff } from './currentDarwinbox.js'
import { CAREERS_URL, run } from './script.js'

const handoff = `<a href="${CURRENT_DARWINBOX_BOARD}">I’m Engineering the Next</a>`
const publisher = `<html><head><title>Careers — Sonata Software</title></head><body>${handoff}</body></html>`
const shell = `<html><head><base href="/ms/candidatev2/"><script type="module" src="main.2a0dc5d1712b3138.js"></script>
  </head><body><app-root></app-root></body></html>`

function transport(packets) {
  const seen = []
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    const visit = packets[seen.length]
    seen.push(url)
    assert.equal(url, visit?.[0])
    const response = new Response(visit[1], { status: visit[2] ?? 200, headers: { 'Content-Type': visit[3] ?? 'text/html' } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }
  return { seen, fetchImpl }
}

test('Sonata reads only the active trusted employer CTA before qualifying the board', async () => {
  assert.equal(hasCurrentSonataHandoff(publisher), true)
  const hidden = publisher.replace(handoff, `<div hidden>${handoff}</div>`)
  assert.equal(hasCurrentSonataHandoff(hidden), false)
  const supplied = transport([[CAREERS_URL, hidden]])
  await assert.rejects(run(supplied), /official careers handoff has changed/i)
  assert.deepEqual(supplied.seen, [CAREERS_URL])
})

test('Sonata records a typed access hold when the declared board returns a challenge', async () => {
  const supplied = transport([[CAREERS_URL, publisher], [CURRENT_DARWINBOX_BOARD, '<html><title>Attention Required</title></html>', 403]])
  const jobs = await run(supplied)
  const evidence = readInventoryEvidence(jobs)
  assert.equal(evidence.status, 'coverage-gap')
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.indiaFacetCount, null)
  assert.equal(evidence.lifecycleCleanupAllowed, false)
  assert.equal(evidence.reason, 'sonata-darwinbox-board-access-challenge-http-403')
  assert.equal(jobs.nativeCollectionEvidence.failureKind, 'blocked_or_access_denied')
  assert.deepEqual(supplied.seen, [CAREERS_URL, CURRENT_DARWINBOX_BOARD])
})

test('Sonata rejects an altered candidate client before its company configuration read', async () => {
  const supplied = transport([[CAREERS_URL, publisher], [CURRENT_DARWINBOX_BOARD, shell],
    [CURRENT_DARWINBOX_CLIENT, 'export {}', 200, 'application/javascript']])
  await assert.rejects(run(supplied), /configuration binding has changed/i)
  assert.deepEqual(supplied.seen, [CAREERS_URL, CURRENT_DARWINBOX_BOARD, CURRENT_DARWINBOX_CLIENT])
})
