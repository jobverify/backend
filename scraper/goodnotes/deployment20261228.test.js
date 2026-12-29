import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { readCurrentGoodnotesBoard, readCurrentGoodnotesDetail } from './currentNative.js'

function response(page, digest) {
  const bytes = gunzipSync(readFileSync(new URL(`./fixtures/current-${page}-20261228.html.gz`, import.meta.url)))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest)
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

// The retained public Greenhouse bodies have six client configuration values scrubbed.
const board = response('board', 'c8cfd7a1c399f84ef258a8d3d4dc07b50ca41bb6cb7d8c12f082232f49f19985')
const role = response('detail', 'e5fa7004502b011a11edf81e7e851d8f93dc01a905ac72ac66d9f0ad7204ecc3')
const payRole = response('pay-detail', '21bd1b0044673393ea80de2025ec15898f861b06b15f758cd6cc479472d174b1')

test('Goodnotes qualifies the current deployment and the original linked role criteria', () => {
  const observed = readCurrentGoodnotesBoard(board)
  assert.equal(observed.records.length, 5)
  const record = observed.records.find(row => row.id === 6229304004)
  assert(record)
  const detail = readCurrentGoodnotesDetail(role, record)
  assert.equal(detail.post.company_name, 'Goodnotes')
  assert.equal(detail.post.public_url, record.absolute_url)
  assert.equal(detail.criteria.sourceDetailComplete, true)
})

test('Goodnotes ignores only the reviewed renderer credential values in the current environment', () => {
  const rotated = board.replace('"LOCATION_CONTROL_API_KEY":"[client configuration redacted]"',
    '"LOCATION_CONTROL_API_KEY":"synthetic-client-configuration-rotation"')
  assert.notEqual(rotated, board)
  assert.deepEqual(readCurrentGoodnotesBoard(rotated).records, readCurrentGoodnotesBoard(board).records)
})

test('Goodnotes rejects changed deployment flags, duplicate keys, and an unreviewed renderer', () => {
  for (const changed of [
    board.replace(/"MAX_POSTS_PER_PAGE":\d+/, '"MAX_POSTS_PER_PAGE":4999'),
    board.replace('window.ENV = {', 'window.ENV = {"GOOGLE_PICKER_CLIENT_ID":"synthetic-duplicate",'),
    board.replaceAll('manifest-cd715820.js', 'manifest-unreviewed.js'),
  ]) {
    assert.notEqual(changed, board)
    assert.throws(() => readCurrentGoodnotesBoard(changed), /supporting program|renderer/)
  }
})

test('Goodnotes includes the authored salary range when the structured and visible values agree', () => {
  const record = readCurrentGoodnotesBoard(board).records.find(row => row.id === 6292519004)
  assert(record)
  const detail = readCurrentGoodnotesDetail(payRole, record)
  assert.equal(detail.criteria.sourceDetailComplete, true)
  assert.match(detail.criteria.sourceDescription, /California Base Salary Range/)
  assert.match(detail.criteria.sourceDescription, /\$80,000\s*-\s*\$110,000\s+USD/)
})

test('Goodnotes still rejects a conflicting rendered pay range or unrelated changed eligibility text', () => {
  const record = readCurrentGoodnotesBoard(board).records.find(row => row.id === 6292519004)
  for (const changed of [
    payRole.replace('<bdi>$110,000</bdi>', '<bdi>$111,000</bdi>'),
    payRole.replace('<div class="job__pay-ranges">', '<p>Applicants must hold a new qualification.</p><div class="job__pay-ranges">'),
  ]) {
    assert.notEqual(changed, payRole)
    assert.throws(() => readCurrentGoodnotesDetail(changed, record), /criteria differ|pay ranges differ/)
  }
})
