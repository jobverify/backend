import assert from 'node:assert/strict'
import test from 'node:test'

import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { runCurrentGitBook } from './currentNative.js'

const url = 'https://www.gitbook.com/careers'
const announcement = '<h2>New roles for 2027 coming soon</h2>'
const page = body => ({ status: 200, url, html: `<html><head><title>GitBook Careers</title>
  <link rel="canonical" href="${url}"></head><body>${body}</body></html>` })

function options(pages) {
  const seen = []
  return { seen, run: () => runCurrentGitBook({
    fetchPage: async target => {
      assert.equal(target, url)
      seen.push(target)
      return pages[seen.length - 1]
    },
    fetchProgram: async () => assert.fail('Unexpected program request'),
    fetchJson: async () => assert.fail('Unexpected native board request'),
    now: () => '2026-12-29T04:05:00.000Z',
  }) }
}

test('matching visible publisher announcements preserve unknown vacancy totals', async () => {
  const current = options([page(announcement), page(announcement)])
  const inventory = readInventoryEvidence(await current.run())
  assert.deepEqual(current.seen, [url, url])
  assert.equal(inventory.status, 'coverage-gap')
  assert.equal(inventory.reportedTotal, null)
  assert.equal(inventory.indiaFacetCount, null)
  assert.equal(inventory.listingComplete, false)
})

test('a hidden announcement or a new hiring link cannot establish the announcement hold', async () => {
  for (const html of [
    '<div hidden>' + announcement + '</div>',
    announcement + '<a href="https://jobs.ashbyhq.com/GitBook">View jobs</a>',
  ]) {
    const current = options([page(html)])
    await assert.rejects(current.run(), /active employer role handoff unavailable/)
    assert.deepEqual(current.seen, [url])
  }
})

test('a changed closing announcement holds the observation', async () => {
  const current = options([page(announcement), page('<h2>Careers</h2>')])
  await assert.rejects(current.run(), /current careers announcement changed during closing/)
  assert.deepEqual(current.seen, [url, url])
})
