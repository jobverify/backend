import test from 'node:test'
import assert from 'node:assert/strict'
import { captureReviewedPublisherScope } from '../acciojob/currentKeka.js'

const publisher = 'https://skit.ai/careers/'
const markup = (ray, timestamp) => {
  const stamp = Buffer.from(timestamp).toString('base64')
  return `<html><body><script>window.__CF$cv$params={r:'${ray}',t:'${stamp}'};load('/program?ray=${ray}')</script>
    <section id="open-roles">Open roles</section></body></html>`
}
const initial = markup('0123456789abcdef', '1793309000')
const digest = html => captureReviewedPublisherScope(html, publisher).sha256

test('reviewed page fingerprints tolerate the known response program fields', () => {
  assert.equal(digest(initial), digest(markup('fedcba9876543210', '1793309010')))
})

test('raising a new public jobs channel or modifying the response program requires review', () => {
  assert.notEqual(digest(initial), digest(initial.replace('</body>', '<a href="https://jobs.ashbyhq.com/other">Jobs</a></body>')))
  assert.notEqual(digest(initial), digest(initial.replace('/program?ray=', '/modified-program?ray=')))
  assert.notEqual(digest(initial), digest(markup('0123456789abcdef', 'invalid timestamp')))
})
