import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { run } from './script.js'

const HOME = 'https://joinditto.in/'
const CAREERS = 'https://careers.joinditto.in/'
const CLIENT = CAREERS + 'static/careers/careers.js'
const CSS = CAREERS + 'static/careers/careers.css'
const FIRST_ROLE = CAREERS + 'jobs/social-media-growth-executive-wpxv5j'
const raw = name => readFileSync(new URL('./test-data/current-authority-20261221-' + name, import.meta.url))
const home = raw('home.html').toString('utf8')
const listing = raw('listing.html').toString('utf8')
const client = raw('client.js').toString('utf8')
const stylesheet = raw('stylesheet.css').toString('utf8')
const sha = value => createHash('sha256').update(value).digest('hex')

// Four genuine complete responses only. Reaching the explicitly uncaptured
// first-role boundary proves the asset gate, not role or inventory completeness.
function prefix({ careers = listing, script = client, css = stylesheet } = {}) {
  const calls = []
  const boundary = new Error('Uncaptured first native role; reviewed asset prefix only')
  const packets = new Map([
    [HOME, ['text/html', home]], [CAREERS, ['text/html', careers]],
    [CLIENT, ['text/javascript', script]], [CSS, ['text/css', css]],
  ])
  const options = { fetchPage: async url => {
    calls.push(url)
    if (packets.has(url)) {
      const [mime, html] = packets.get(url)
      return { status: 200, url, headers: { 'content-type': mime }, html }
    }
    assert.equal(url, FIRST_ROLE, 'Only the first literally listed native role may follow')
    throw boundary
  } }
  return { calls, boundary, options }
}

test('current asset fixtures preserve both original complete response bodies', () => {
  assert.equal(Buffer.byteLength(client), 1445)
  assert.equal(sha(client), '2f2d1887486c50b8b337481dd57a9c3a937fe6c941c599000d3cecefe0f1192b')
  assert.equal(Buffer.byteLength(stylesheet), 33338)
  assert.equal(sha(stylesheet), '309588a52597bf01172fb696636d60885b3ab2368a3593d8c19c30e0f2ef8b0f')
})

test('genuine current declared client and fully reviewed stylesheet reach the first native role boundary', async () => {
  const io = prefix()
  await assert.rejects(run(io.options), error => error === io.boundary)
  assert.deepEqual(io.calls, [HOME, CAREERS, CLIENT, CSS, FIRST_ROLE])
})

test('unreviewed stylesheet rules that hide or truncate native criteria remain rejected', async () => {
  for (const rule of ['.job-description { display: none }', '.rich-text { max-height: 10px; overflow: hidden }']) {
    const io = prefix({ css: stylesheet + '\n' + rule })
    await assert.rejects(run(io.options), /unreviewed current stylesheet/)
    assert.deepEqual(io.calls, [HOME, CAREERS, CLIENT, CSS])
  }
})

test('an added stylesheet import or incomplete stylesheet does not inherit current qualification', async () => {
  for (const css of ['@import "https://other.invalid/criteria.css";\n' + stylesheet, stylesheet.slice(0, 1000)]) {
    const io = prefix({ css })
    await assert.rejects(run(io.options), /unreviewed current stylesheet/)
    assert.deepEqual(io.calls, [HOME, CAREERS, CLIENT, CSS])
  }
})

test('an unreviewed executable client cannot use the accepted stylesheet to reach native roles', async () => {
  const io = prefix({ script: client + '\nfetch("/other-role-data");' })
  await assert.rejects(run(io.options), /unreviewed current executable client/)
  assert.deepEqual(io.calls, [HOME, CAREERS, CLIENT])
})

test('additional stylesheet declarations remain unresolved before any asset read', async () => {
  const io = prefix({ careers: listing.replace('</head>', '<link rel="stylesheet" href="/unreviewed.css"></head>') })
  await assert.rejects(run(io.options), /unreviewed stylesheet declaration/)
  assert.deepEqual(io.calls, [HOME, CAREERS])
})
