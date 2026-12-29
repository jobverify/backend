import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { run } from './script.js'

const home = 'https://simplifyhealthcare.com/'
const careers = home + 'careers/current-openings/'
const captured = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-careers-title-20261228.json.gz', import.meta.url))))
const packets = new Map(captured.map(row => {
  assert.equal(createHash('sha256').update(row.body).digest('hex'), row.sha256)
  return [row.url, row]
}))
const declared = new Set([...packets.get(careers).body.matchAll(/https:\/\/simplifyhealthcare\.com\/careers\/current-openings\/[a-z0-9-]+\/[a-z0-9-]+\//g)]
  .map(([url]) => url))

function replay(alter = body => body) {
  const calls = []
  const end = new Error('first own role held by the fixture')
  const fetchImpl = async (url, init) => {
    calls.push(url)
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    if (declared.has(url)) throw end
    const row = packets.get(url)
    assert.ok(row && calls.length <= 2, `Unapproved original fixture URL ${url}`)
    const response = new Response(url === careers ? alter(row.body) : row.body, {
      status: row.status, headers: { 'content-type': row.contentType },
    })
    Object.defineProperty(response, 'url', { value: row.responseUrl })
    return response
  }
  return { calls, end, fetchImpl }
}

for (const [label, change] of [
  ['the current trademark', body => body],
  ['the earlier exact title', body => body.replace('Current Openings | Simplify Healthcare®</title>', 'Current Openings | Simplify Healthcare</title>')],
]) {
  test(`Simplify's exact careers identity admits ${label}`, async () => {
    const { calls, end, fetchImpl } = replay(change)
    await assert.rejects(run({ fetchImpl }), error => error === end)
    assert.deepEqual(calls.slice(0, 2), [home, careers])
    assert.equal(calls.length, 3)
    assert.ok(declared.has(calls[2]))
  })
}

const { opening, closingFirst } = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-role-footer-20261228.json.gz', import.meta.url))))
const nativeRoles = new Map(opening.map(row => {
  assert.equal(createHash('sha256').update(row.body).digest('hex'), row.sha256)
  return [row.url, row]
}))
const canonicalFooter = 'https://wp-rocket.me -->'
assert.ok(opening[0].body.endsWith(canonicalFooter))
const closingBody = opening[0].body.slice(0, -canonicalFooter.length)
  + `https://wp-rocket.me${closingFirst.cacheDebug} -->`
assert.equal(createHash('sha256').update(closingBody).digest('hex'), closingFirst.sha256)

function closingReplay(alter = body => body) {
  const sequence = [home, careers, ...nativeRoles.keys(), home, careers, opening[0].url, opening[1].url]
  const calls = []
  const end = new Error('second closing role held by the fixture')
  const fetchImpl = async (url, init) => {
    assert.equal(init.method, 'GET')
    assert.equal(url, sequence[calls.length])
    calls.push(url)
    if (calls.length === sequence.length) throw end
    const row = packets.get(url) ?? nativeRoles.get(url)
    const currentClosingBody = calls.length === sequence.length - 1 ? alter(closingBody) : row.body
    const response = new Response(currentClosingBody, { status: row.status, headers: { 'content-type': row.contentType } })
    Object.defineProperty(response, 'url', { value: row.responseUrl })
    return response
  }
  return { calls, end, fetchImpl }
}

test('the observed cache footer difference preserves both original role bodies and permits closing', async () => {
  const { calls, end, fetchImpl } = closingReplay()
  await assert.rejects(run({ fetchImpl }), error => error === end)
  assert.equal(calls.length, 10)
  const first = end.recruitmentObservations.observations[0]
  assert.equal(first.ownOpeningModel.html, opening[0].body)
  assert.equal(first.ownClosingModel.html, closingBody)
})

test('unreviewed changes beyond the exact cache footer suffix still fail closing', async () => {
  const { calls, fetchImpl } = closingReplay(body => body.replace('Performance optimized by WP Rocket.', 'Different footer text.'))
  await assert.rejects(run({ fetchImpl }), /Opening\/closing full native own role\/criteria changed/)
  assert.equal(calls.length, 9)
})

for (const [label, change] of [
  ['a foreign title', body => body.replace('Current Openings | Simplify Healthcare®</title>', 'Current Openings | Other Employer</title>')],
  ['a foreign canonical', body => body.replace(`<link rel="canonical" href="${careers}" />`, '<link rel="canonical" href="https://other.example/" />')],
  ['a duplicate title', body => body.replace('</title>', '</title><title>Current Openings | Simplify Healthcare</title>')],
]) {
  test(`Simplify's careers identity rejects ${label}`, async () => {
    const { calls, fetchImpl } = replay(change)
    await assert.rejects(run({ fetchImpl }), /Current native careers identity changed/)
    assert.deepEqual(calls, [home, careers])
  })
}
