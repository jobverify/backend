import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { hasMatchingClosingDetail } from './currentNative20261119.js'
import { run } from './script.js'

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const prior = JSON.parse(read('./currentProfile20261119.json'))
const current = JSON.parse(read('./currentProfile20261229.json'))
const publisher = read('./fixtures/india-publisher-20261229.html')
const shell = read('./fixtures/india-oracle-shell-20261229.html')
const response = (url, html, headers = {}) => Object.defineProperty(new Response(html, { headers }), 'url', { value: url })

test('Ciklum binds the December publisher to the exact larger Oracle client', async () => {
  const requested = []
  await assert.rejects(run({ fetchImpl: async (url, init) => {
    requested.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    assert.equal(init.credentials, 'omit')
    if (url === prior.landingURL) return response(url, publisher)
    if (url === prior.shell.url) return response(url, shell)
    assert.equal(url, current.main.url)
    return response(url, 'unreviewed', { 'content-length': String(current.main.bytes) })
  } }), /whole reviewed native program changed/i)
  assert.deepEqual(requested, [prior.landingURL, prior.shell.url, current.main.url])
})

test('Ciklum rejects a client response exceeding the published build byte bound', async () => {
  const requested = []
  await assert.rejects(run({ fetchImpl: async url => {
    requested.push(url)
    if (url === prior.landingURL) return response(url, publisher)
    if (url === prior.shell.url) return response(url, shell)
    assert.equal(url, current.main.url)
    return response(url, 'unreviewed', { 'content-length': String(current.main.bytes + 1) })
  } }), /native body over bound/i)
  assert.deepEqual(requested, [prior.landingURL, prior.shell.url, current.main.url])
})

test('Ciklum keeps previously unreviewed publisher programs terminal before Oracle reads', async () => {
  const altered = publisher.replace('/gsap/3.15.1/gsap.min.js', '/gsap/3.16.0/gsap.min.js')
  assert.notEqual(altered, publisher)
  const requested = []
  await assert.rejects(run({ fetchImpl: async url => {
    requested.push(url)
    return response(url, altered)
  } }), /publisher activation declarations changed/i)
  assert.deepEqual(requested, [prior.landingURL])
})

test('Ciklum treats only reordering of the same unranked Oracle skill references as stable', () => {
  const reference = (SkillId, ContentItemId) => ({ SectionName: 'Skill', Skill: null, SkillType: null, SkillId,
    SectionId: '300000007581422', ContentItemId })
  const first = reference('300000120073481', '300000011036179')
  const second = reference('300000120073480', '300000011034279')
  const opening = { Id: '2900', ExternalQualificationsStr: '<p>Role criteria.</p>', skills: [first, second] }
  assert.equal(hasMatchingClosingDetail(opening, { ...opening, skills: [second, first] }), true)
  assert.equal(hasMatchingClosingDetail(opening, { ...opening, skills: [second, second] }), false)
  assert.equal(hasMatchingClosingDetail(opening, { ...opening, skills: [second, { ...first, ContentItemId: '2' }] }), false)
  assert.equal(hasMatchingClosingDetail(opening, { ...opening, skills: [second, { ...first, Rank: 1 }] }), false)
  assert.equal(hasMatchingClosingDetail(opening, {
    ...opening, ExternalQualificationsStr: '<p>Changed criteria.</p>', skills: [second, first],
  }), false)
})
